import {
  ConflictException,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { loadEnv, type Env } from '../../core/config/env';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { RateLimitService } from './rate-limit.service';
import type { AuthSessionDoc, SessionRepository } from './session.repository';
import { TokenService } from './token.service';
import type { AuthUserDoc, UserRepository } from './user.repository';

const API_KEY = 'k'.repeat(32);
const ACCESS_SECRET = 'a'.repeat(32);
const INTERNAL_SECRET = 'i'.repeat(32);
const META = { ip: '127.0.0.1', userAgent: 'jest-agent' };

class InMemoryUserRepo {
  readonly rows = new Map<string, AuthUserDoc>();

  async findByEmail(email: string): Promise<AuthUserDoc | null> {
    const clean = email.trim().toLowerCase();
    for (const u of this.rows.values()) {
      if (u.email === clean) return { ...u };
    }
    return null;
  }

  async findById(id: string): Promise<AuthUserDoc | null> {
    const u = this.rows.get(id);
    return u ? { ...u } : null;
  }

  async create(input: {
    fullName: string;
    email: string;
    passwordHash: string;
    status: AuthUserDoc['status'];
    authSource: AuthUserDoc['authSource'];
    lastLoginAt?: string | null;
  }): Promise<AuthUserDoc> {
    const clean = input.email.trim().toLowerCase();
    if (await this.findByEmail(clean)) {
      const err = new Error('duplicate') as Error & { code?: number };
      err.code = 11000;
      throw err;
    }
    const now = new Date().toISOString();
    const doc: AuthUserDoc = {
      _id: `usr_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      fullName: input.fullName.trim(),
      email: clean,
      passwordHash: input.passwordHash,
      status: input.status,
      authSource: input.authSource,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: input.lastLoginAt ?? null,
    };
    this.rows.set(doc._id, doc);
    return { ...doc };
  }

  async touchLastLogin(userId: string, at: string): Promise<void> {
    const u = this.rows.get(userId);
    if (u) {
      u.lastLoginAt = at;
      u.updatedAt = at;
    }
  }
}

class InMemorySessionRepo {
  readonly rows = new Map<string, AuthSessionDoc>();

  async create(input: {
    userId: string;
    refreshTokenHash: string;
    ttlSeconds: number;
    userAgent: string;
    ipHash: string;
    now?: Date;
  }): Promise<AuthSessionDoc> {
    const now = input.now ?? new Date();
    const doc: AuthSessionDoc = {
      _id: `ses_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      userId: input.userId,
      tokenFamily: `fam_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      refreshTokenHash: input.refreshTokenHash,
      previousTokenHash: null,
      previousTokenGraceUntil: null,
      rotatedAt: null,
      expiresAt: new Date(now.getTime() + input.ttlSeconds * 1000),
      revokedAt: null,
      revokeReason: null,
      userAgent: input.userAgent.slice(0, 256),
      ipHash: input.ipHash,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: now,
    };
    this.rows.set(doc._id, doc);
    return { ...doc };
  }

  async findById(sessionId: string): Promise<AuthSessionDoc | null> {
    const s = this.rows.get(sessionId);
    return s ? { ...s } : null;
  }

  async findActiveById(sessionId: string, now = new Date()): Promise<AuthSessionDoc | null> {
    const s = this.rows.get(sessionId);
    if (!s || s.revokedAt !== null || s.expiresAt <= now) return null;
    return { ...s };
  }

  async findByAnyRefreshHash(hash: string): Promise<AuthSessionDoc | null> {
    for (const s of this.rows.values()) {
      if (s.refreshTokenHash === hash || s.previousTokenHash === hash) {
        return { ...s };
      }
    }
    return null;
  }

  async rotateRefreshToken(input: {
    sessionId: string;
    expectedCurrentHash: string;
    nextHash: string;
    graceWindowMs: number;
    ttlSeconds: number;
    now?: Date;
  }): Promise<boolean> {
    const now = input.now ?? new Date();
    const s = this.rows.get(input.sessionId);
    if (
      !s ||
      s.refreshTokenHash !== input.expectedCurrentHash ||
      s.revokedAt !== null ||
      s.expiresAt <= now
    ) {
      return false;
    }
    s.previousTokenHash = input.expectedCurrentHash;
    s.previousTokenGraceUntil = new Date(now.getTime() + input.graceWindowMs);
    s.refreshTokenHash = input.nextHash;
    s.rotatedAt = now;
    s.expiresAt = new Date(now.getTime() + input.ttlSeconds * 1000);
    s.lastUsedAt = now;
    s.updatedAt = now;
    return true;
  }

  async revokeById(sessionId: string, reason: string, now = new Date()): Promise<void> {
    const s = this.rows.get(sessionId);
    if (s && s.revokedAt === null) {
      s.revokedAt = now;
      s.revokeReason = reason;
      s.updatedAt = now;
    }
  }

  async revokeFamily(tokenFamily: string, reason: string, now = new Date()): Promise<void> {
    for (const s of this.rows.values()) {
      if (s.tokenFamily === tokenFamily && s.revokedAt === null) {
        s.revokedAt = now;
        s.revokeReason = reason;
        s.updatedAt = now;
      }
    }
  }
}

describe('AuthService (Dual Token + Rotation + Reuse Detection + RateLimit)', () => {
  const passwords = new PasswordService();

  function createService(overrides: Record<string, string> = {}) {
    const env: Env = loadEnv({
      API_KEY,
      MONGODB_URI: 'mongodb://test',
      AUTH_ENABLED: 'true',
      AUTH_ACCESS_SECRET: ACCESS_SECRET,
      INTERNAL_JWT_SECRET: INTERNAL_SECRET,
      AUTH_ACCESS_TTL_SECONDS: '900',
      AUTH_REFRESH_TTL_SECONDS: '604800',
      AUTH_REGISTRATION_MODE: 'pending_approval',
      ...overrides,
    });
    const users = new InMemoryUserRepo();
    const sessions = new InMemorySessionRepo();
    const tokens = new TokenService(env);
    const rateLimit = new RateLimitService();
    const auth = new AuthService(
      env,
      users as unknown as UserRepository,
      sessions as unknown as SessionRepository,
      passwords,
      tokens,
      rateLimit,
    );
    return { auth, users, sessions, tokens, env };
  }

  it('registers user as pending_approval by default, blocks login until admin approves in DB', async () => {
    const { auth, users, sessions, tokens } = createService();

    const reg = await auth.register(
      {
        fullName: 'Nguyen Van A',
        email: '  Test.User@Hupuna.com ',
        password: 'Password123',
      },
      META,
    );

    expect(reg.pendingApproval).toBe(true);
    expect(reg.tokens).toBeNull();
    expect(reg.user.email).toBe('test.user@hupuna.com');
    expect(reg.user.status).toBe('pending');
    expect((reg.user as Record<string, unknown>).passwordHash).toBeUndefined();

    // Duplicate email (case-insensitive) rejected
    await expect(
      auth.register(
        {
          fullName: 'Duplicate',
          email: 'test.user@hupuna.com',
          password: 'Password123',
        },
        META,
      ),
    ).rejects.toThrow(ConflictException);

    // Pending account cannot log in yet
    await expect(
      auth.login(
        { email: 'test.user@hupuna.com', password: 'Password123' },
        META,
      ),
    ).rejects.toThrow(ForbiddenException);

    // Admin approves user in DB
    users.rows.get(reg.user.id)!.status = 'active';

    const logged = await auth.login(
      { email: 'test.user@hupuna.com', password: 'Password123' },
      META,
    );
    expect(logged.tokens).not.toBeNull();
    expect(logged.tokens!.refreshToken.startsWith('rt_')).toBe(true);

    const claims = await tokens.verifyAccessToken(logged.tokens!.accessToken);
    expect(claims?.userId).toBe(reg.user.id);
    expect(claims?.email).toBe('test.user@hupuna.com');

    // Stored session must NOT contain plaintext refresh token
    const rawSession = sessions.rows.get(claims!.sessionId);
    expect(rawSession).toBeDefined();
    expect(rawSession!.refreshTokenHash).toBe(
      tokens.hashRefreshToken(logged.tokens!.refreshToken),
    );
    expect(JSON.stringify(rawSession)).not.toContain(
      logged.tokens!.refreshToken,
    );
  });

  it('migrates legacy AUTH_USERS accounts seamlessly into MongoDB on login', async () => {
    const legacyHash = await passwords.hash('LegacyPass123');
    const { auth, users } = createService({
      AUTH_USERS: `old@hupuna.com:${legacyHash}`,
    });

    const logged = await auth.login(
      { email: 'old@hupuna.com', password: 'LegacyPass123' },
      META,
    );
    expect(logged.user.email).toBe('old@hupuna.com');
    expect(logged.user.status).toBe('active');
    expect(logged.tokens).not.toBeNull();

    const stored = await users.findByEmail('old@hupuna.com');
    expect(stored?.authSource).toBe('migrated_env');
    expect(stored?.status).toBe('active');
  });

  it('handles 10 concurrent refresh calls with single rotation and detects token reuse after grace window', async () => {
    const { auth, sessions, tokens } = createService({
      AUTH_REGISTRATION_MODE: 'open',
    });
    const reg = await auth.register(
      {
        fullName: 'Tran B',
        email: 'b@hupuna.com',
        password: 'Password123',
      },
      META,
    );
    const rt1 = reg.tokens!.refreshToken;

    // 10 parallel refreshes with the exact same rt1
    const results = await Promise.all(
      Array.from({ length: 10 }, () => auth.refresh(rt1, META)),
    );
    const rt2 = results[0].tokens!.refreshToken;
    expect(rt2).not.toBe(rt1);
    for (const r of results) {
      expect(r.tokens!.refreshToken).toBe(rt2);
    }

    // Expire grace window & local cache to simulate stolen rt1 replayed later
    const hash1 = tokens.hashRefreshToken(rt1);
    for (const s of sessions.rows.values()) {
      if (s.previousTokenHash === hash1) {
        s.previousTokenGraceUntil = new Date(Date.now() - 1000);
      }
    }
    (auth as unknown as { localRefreshCache: Map<string, unknown> }).localRefreshCache.clear();

    await expect(auth.refresh(rt1, META)).rejects.toThrow(
      UnauthorizedException,
    );

    // Token family is now revoked -> even rt2 is rejected!
    await expect(auth.refresh(rt2, META)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('revokes session immediately on logout and blocks subsequent me/refresh calls', async () => {
    const { auth, tokens } = createService({
      AUTH_REGISTRATION_MODE: 'open',
    });
    const reg = await auth.register(
      {
        fullName: 'Le C',
        email: 'c@hupuna.com',
        password: 'Password123',
      },
      META,
    );
    const claims = await tokens.verifyAccessToken(reg.tokens!.accessToken);
    expect(claims).not.toBeNull();

    const activeUser = await auth.getCurrentUser({
      userId: claims!.userId,
      email: claims!.email,
      sessionId: claims!.sessionId,
    });
    expect(activeUser.email).toBe('c@hupuna.com');

    await auth.logout({
      refreshToken: reg.tokens!.refreshToken,
      sessionId: claims!.sessionId,
    });

    await expect(
      auth.getCurrentUser({
        userId: claims!.userId,
        email: claims!.email,
        sessionId: claims!.sessionId,
      }),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      auth.refresh(reg.tokens!.refreshToken, META),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('enforces rate limiting on repeated failed login attempts', async () => {
    const { auth } = createService();
    for (let i = 0; i < 10; i++) {
      await expect(
        auth.login({ email: 'victim@hupuna.com', password: 'wrong' }, META),
      ).rejects.toThrow(UnauthorizedException);
    }
    try {
      await auth.login({ email: 'victim@hupuna.com', password: 'wrong' }, META);
      throw new Error('Expected 429');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(429);
    }
  });
});
