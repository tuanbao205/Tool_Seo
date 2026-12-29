import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  InternalAuthResultSchema,
  type AuthUser,
  type InternalAuthResult,
  type LoginRequest,
  type RegisterRequest,
} from '@seo/shared';
import { createHash, timingSafeEqual } from 'node:crypto';
import type Redis from 'ioredis';
import { ENV, type Env } from '../../core/config/env';
import { open, seal } from '../../core/llm/secret-box';
import { REDIS } from '../../core/redis/redis.module';
import { PasswordService } from './password.service';
import { RateLimitService } from './rate-limit.service';
import { SessionRepository, type AuthSessionDoc } from './session.repository';
import { TokenService } from './token.service';
import {
  toAuthUserDto,
  UserRepository,
  type AuthUserDoc,
} from './user.repository';

const GRACE_WINDOW_MS = 10_000;
const REFRESH_LOCK_MS = 10_000;
const REFRESH_WAIT_POLL_MS = 60;
const REFRESH_WAIT_MAX_MS = 6_000;

export type ClientMeta = {
  ip: string;
  userAgent: string;
};

type CachedRefreshEntry = {
  result: InternalAuthResult;
  expiresAt: number;
};

function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a, 'utf8').digest();
  const hb = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(ha, hb);
}

@Injectable()
export class AuthService {
  private readonly inFlightRefresh = new Map<
    string,
    Promise<InternalAuthResult>
  >();
  private readonly localRefreshCache = new Map<string, CachedRefreshEntry>();

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly rateLimit: RateLimitService,
    @Optional() @Inject(REDIS) private readonly redis?: Redis,
  ) {}

  async register(
    body: RegisterRequest,
    meta: ClientMeta,
  ): Promise<InternalAuthResult> {
    const ipHash = this.tokens.hashIp(meta.ip);
    await this.rateLimit.consume('register', ipHash || 'local', 10, 15 * 60_000);

    const mode = this.env.AUTH_REGISTRATION_MODE;
    if (mode === 'closed') {
      throw new ForbiddenException({
        code: 'REGISTRATION_CLOSED',
        message: 'Hệ thống hiện đang đóng đăng ký tài khoản mới.',
      });
    }

    const email = body.email.trim().toLowerCase();
    this.assertAllowedDomain(email);

    if (mode === 'invite_code') {
      const expected = this.env.AUTH_INVITE_CODE.trim();
      const given = (body.inviteCode ?? '').trim();
      if (!expected || !given || !safeEqual(given, expected)) {
        throw new ForbiddenException({
          code: 'INVALID_INVITE_CODE',
          message: 'Mã mời nội bộ không hợp lệ.',
        });
      }
    }

    const existing = await this.users.findByEmail(email);
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_EXISTS',
        message: 'Email này đã được đăng ký trong hệ thống.',
      });
    }

    const passwordHash = await this.passwords.hash(body.password);
    const status = mode === 'pending_approval' ? 'pending' : 'active';
    let created: AuthUserDoc;
    try {
      created = await this.users.create({
        fullName: body.fullName,
        email,
        passwordHash,
        status,
        authSource: 'local',
        lastLoginAt: status === 'active' ? new Date().toISOString() : null,
      });
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        throw new ConflictException({
          code: 'EMAIL_EXISTS',
          message: 'Email này đã được đăng ký trong hệ thống.',
        });
      }
      throw error;
    }

    if (status === 'pending') {
      return InternalAuthResultSchema.parse({
        user: toAuthUserDto(created),
        pendingApproval: true,
        message:
          'Đăng ký thành công. Tài khoản của bạn đang chờ quản trị viên phê duyệt trước khi đăng nhập.',
        tokens: null,
      });
    }

    const tokens = await this.issueSessionTokens(created, meta);
    return InternalAuthResultSchema.parse({
      user: toAuthUserDto(created),
      pendingApproval: false,
      tokens,
    });
  }

  async login(
    body: LoginRequest,
    meta: ClientMeta,
  ): Promise<InternalAuthResult> {
    const email = body.email.trim().toLowerCase();
    const ipHash = this.tokens.hashIp(meta.ip);
    await this.rateLimit.consume(
      'login',
      `${ipHash || 'local'}:${email}`,
      10,
      5 * 60_000,
    );

    let user = await this.users.findByEmail(email);
    if (!user) {
      // Seamless migration for legacy AUTH_USERS accounts without losing access.
      const legacyHash = this.passwords
        .parseLegacyUsers(this.env.AUTH_USERS)
        .get(email);
      if (legacyHash && (await this.passwords.verify(body.password, legacyHash))) {
        const defaultName = email.split('@')[0] || 'Thành viên';
        user = await this.users.create({
          fullName: defaultName,
          email,
          passwordHash: legacyHash,
          status: 'active',
          authSource: 'migrated_env',
          lastLoginAt: new Date().toISOString(),
        });
      }
    } else {
      const valid = await this.passwords.verify(body.password, user.passwordHash);
      if (!valid) user = null;
    }

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không đúng.',
      });
    }

    this.assertUserActive(user);

    const nowIso = new Date().toISOString();
    await this.users.touchLastLogin(user._id, nowIso);
    const updatedUser: AuthUserDoc = {
      ...user,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    const tokens = await this.issueSessionTokens(updatedUser, meta);

    return InternalAuthResultSchema.parse({
      user: toAuthUserDto(updatedUser),
      pendingApproval: false,
      tokens,
    });
  }

  async refresh(
    refreshToken: string,
    meta: ClientMeta,
  ): Promise<InternalAuthResult> {
    const trimmed = refreshToken.trim();
    if (!trimmed) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
      });
    }

    const ipHash = this.tokens.hashIp(meta.ip);
    await this.rateLimit.consume('refresh', ipHash || 'local', 60, 5 * 60_000);

    const hash = this.tokens.hashRefreshToken(trimmed);
    const existingFlight = this.inFlightRefresh.get(hash);
    if (existingFlight) {
      return existingFlight;
    }

    const run = this.executeRefreshWithLock(hash, meta).finally(() => {
      this.inFlightRefresh.delete(hash);
    });
    this.inFlightRefresh.set(hash, run);
    return run;
  }

  async logout(input: {
    refreshToken?: string;
    sessionId?: string;
  }): Promise<{ ok: true }> {
    const now = new Date();
    let targetSessionId = input.sessionId?.trim() || '';

    if (input.refreshToken?.trim()) {
      const hash = this.tokens.hashRefreshToken(input.refreshToken.trim());
      this.localRefreshCache.delete(hash);
      await this.deleteRedisKey(`auth:refresh:result:${hash}`);
      const session = await this.sessions.findByAnyRefreshHash(hash);
      if (session) {
        targetSessionId = session._id;
      }
    }

    if (targetSessionId) {
      await this.sessions.revokeById(targetSessionId, 'logout', now);
    }
    return { ok: true };
  }

  async getCurrentUser(input: {
    userId?: string | null;
    email?: string | null;
    sessionId?: string | null;
  }): Promise<AuthUser> {
    if (input.sessionId) {
      const activeSession = await this.sessions.findActiveById(input.sessionId);
      if (!activeSession) {
        throw new UnauthorizedException({
          code: 'SESSION_EXPIRED',
          message: 'Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi.',
        });
      }
    }

    const user = input.userId
      ? await this.users.findById(input.userId)
      : input.email
        ? await this.users.findByEmail(input.email)
        : null;

    if (!user) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Không tìm thấy tài khoản cho phiên hiện tại.',
      });
    }
    this.assertUserActive(user);
    return toAuthUserDto(user);
  }

  private assertAllowedDomain(email: string): void {
    const domains = this.env.AUTH_ALLOWED_EMAIL_DOMAINS.split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    if (domains.length === 0) return;
    const domain = email.split('@')[1] ?? '';
    if (!domains.includes(domain)) {
      throw new BadRequestException({
        code: 'EMAIL_DOMAIN_NOT_ALLOWED',
        message: `Chỉ chấp nhận email thuộc tên miền nội bộ (${domains.join(', ')}).`,
      });
    }
  }

  private assertUserActive(user: AuthUserDoc): void {
    if (user.status === 'pending') {
      throw new ForbiddenException({
        code: 'ACCOUNT_PENDING',
        message: 'Tài khoản của bạn đang chờ quản trị viên phê duyệt.',
      });
    }
    if (user.status === 'disabled') {
      throw new ForbiddenException({
        code: 'ACCOUNT_DISABLED',
        message: 'Tài khoản này đã bị vô hiệu hóa.',
      });
    }
  }

  private async issueSessionTokens(user: AuthUserDoc, meta: ClientMeta) {
    const refreshToken = this.tokens.generateRefreshToken();
    const refreshHash = this.tokens.hashRefreshToken(refreshToken);
    const session = await this.sessions.create({
      userId: user._id,
      refreshTokenHash: refreshHash,
      ttlSeconds: this.tokens.refreshTtlSeconds,
      userAgent: meta.userAgent,
      ipHash: this.tokens.hashIp(meta.ip),
    });
    const accessToken = await this.tokens.signAccessToken({
      userId: user._id,
      email: user.email,
      sessionId: session._id,
    });
    return {
      accessToken,
      refreshToken,
      accessTtlSeconds: this.tokens.accessTtlSeconds,
      refreshTtlSeconds: this.tokens.refreshTtlSeconds,
    };
  }

  private async executeRefreshWithLock(
    hash: string,
    meta: ClientMeta,
  ): Promise<InternalAuthResult> {
    // 1. Check short encrypted cache first (handles concurrent requests & multi-tab race within 10s grace).
    const cached = await this.readCachedRefresh(hash);
    if (cached) return cached;

    // 2. Try to acquire distributed Redis lock so only one worker rotates a given refresh token.
    const lockKey = `auth:refresh:lock:${hash}`;
    const lockAcquired = await this.tryAcquireRedisLock(lockKey);

    if (!lockAcquired) {
      // Another instance is rotating this token right now: wait briefly for its cached result.
      const deadline = Date.now() + REFRESH_WAIT_MAX_MS;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, REFRESH_WAIT_POLL_MS));
        const shared = await this.readCachedRefresh(hash);
        if (shared) return shared;
      }
    }

    try {
      const again = await this.readCachedRefresh(hash);
      if (again) return again;

      const result = await this.rotateSessionFromHash(hash, meta);
      await this.writeCachedRefresh(hash, result);
      return result;
    } finally {
      if (lockAcquired) {
        await this.deleteRedisKey(lockKey);
      }
    }
  }

  private async rotateSessionFromHash(
    hash: string,
    _meta: ClientMeta,
  ): Promise<InternalAuthResult> {
    void _meta;
    const now = new Date();
    const session = await this.sessions.findByAnyRefreshHash(hash);
    if (!session) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      });
    }

    if (session.revokedAt !== null || session.expiresAt <= now) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi.',
      });
    }

    // Reuse detection: token matches an already-rotated previousTokenHash.
    if (session.refreshTokenHash !== hash) {
      const withinGrace =
        session.previousTokenHash === hash &&
        session.previousTokenGraceUntil !== null &&
        session.previousTokenGraceUntil > now;

      if (!withinGrace) {
        // Possible token replay/theft -> revoke the entire token family immediately.
        await this.sessions.revokeFamily(
          session.tokenFamily,
          'reuse_detected',
          now,
        );
        throw new UnauthorizedException({
          code: 'SESSION_REVOKED',
          message:
            'Phát hiện phiên đăng nhập bất thường. Vui lòng đăng nhập lại.',
        });
      }

      // Within grace window without Redis cache hit: re-issue a fresh access token without breaking the family.
      return this.issueFreshAccessOnly(session);
    }

    const user = await this.users.findById(session.userId);
    if (!user || user.status !== 'active') {
      await this.sessions.revokeById(session._id, 'user_disabled', now);
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Tài khoản không còn hoạt động.',
      });
    }

    const nextRefreshToken = this.tokens.generateRefreshToken();
    const nextRefreshHash = this.tokens.hashRefreshToken(nextRefreshToken);

    const rotated = await this.sessions.rotateRefreshToken({
      sessionId: session._id,
      expectedCurrentHash: hash,
      nextHash: nextRefreshHash,
      graceWindowMs: GRACE_WINDOW_MS,
      ttlSeconds: this.tokens.refreshTtlSeconds,
      now,
    });

    if (!rotated) {
      const raced = await this.readCachedRefresh(hash);
      if (raced) return raced;
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Phiên đăng nhập đã thay đổi, vui lòng đăng nhập lại.',
      });
    }

    const nextAccessToken = await this.tokens.signAccessToken({
      userId: user._id,
      email: user.email,
      sessionId: session._id,
    });

    return InternalAuthResultSchema.parse({
      user: toAuthUserDto(user),
      pendingApproval: false,
      tokens: {
        accessToken: nextAccessToken,
        refreshToken: nextRefreshToken,
        accessTtlSeconds: this.tokens.accessTtlSeconds,
        refreshTtlSeconds: this.tokens.refreshTtlSeconds,
      },
    });
  }

  private async issueFreshAccessOnly(
    session: AuthSessionDoc,
  ): Promise<InternalAuthResult> {
    const user = await this.users.findById(session.userId);
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Tài khoản không còn hoạt động.',
      });
    }
    const accessToken = await this.tokens.signAccessToken({
      userId: user._id,
      email: user.email,
      sessionId: session._id,
    });
    // Return empty refreshToken sentinel handled safely only when cache missed inside grace window;
    // keep existing refresh cookie intact by rotating cleanly on next cycle.
    return InternalAuthResultSchema.parse({
      user: toAuthUserDto(user),
      pendingApproval: false,
      tokens: {
        accessToken,
        refreshToken: '__KEEP_EXISTING__',
        accessTtlSeconds: this.tokens.accessTtlSeconds,
        refreshTtlSeconds: this.tokens.refreshTtlSeconds,
      },
    });
  }

  private async tryAcquireRedisLock(key: string): Promise<boolean> {
    if (!this.redis) return true;
    try {
      if (this.redis.status === 'wait') await this.redis.connect();
      const res = await this.redis.set(key, '1', 'PX', REFRESH_LOCK_MS, 'NX');
      return res === 'OK';
    } catch {
      return true;
    }
  }

  private async deleteRedisKey(key: string): Promise<void> {
    if (!this.redis) return;
    try {
      if (this.redis.status === 'ready') {
        await this.redis.del(key);
      }
    } catch {
      // ignore
    }
  }

  private async readCachedRefresh(
    hash: string,
  ): Promise<InternalAuthResult | null> {
    const now = Date.now();
    const local = this.localRefreshCache.get(hash);
    if (local) {
      if (local.expiresAt > now) return local.result;
      this.localRefreshCache.delete(hash);
    }
    if (!this.redis) return null;
    try {
      if (this.redis.status === 'wait') await this.redis.connect();
      const sealed = await this.redis.get(`auth:refresh:result:${hash}`);
      if (!sealed) return null;
      const plain = open(sealed, this.env.API_KEY);
      if (!plain) return null;
      return InternalAuthResultSchema.parse(JSON.parse(plain));
    } catch {
      return null;
    }
  }

  private async writeCachedRefresh(
    hash: string,
    result: InternalAuthResult,
  ): Promise<void> {
    this.localRefreshCache.set(hash, {
      result,
      expiresAt: Date.now() + GRACE_WINDOW_MS,
    });
    if (!this.redis) return;
    try {
      if (this.redis.status === 'wait') await this.redis.connect();
      const sealed = seal(JSON.stringify(result), this.env.API_KEY);
      await this.redis.set(
        `auth:refresh:result:${hash}`,
        sealed,
        'PX',
        GRACE_WINDOW_MS,
      );
    } catch {
      // local cache already populated
    }
  }
}
