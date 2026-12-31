// Issues, verifies, lists, and revokes scoped Chrome Extension tokens without touching Web HttpOnly cookies.
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type OnModuleInit,
} from '@nestjs/common';
import {
  CreateExtensionTokenResponseSchema,
  ExtensionTokenInfoSchema,
  type CreateExtensionToken,
  type CreateExtensionTokenResponse,
  type ExtensionTokenInfo,
  type ExtensionTokenScope,
} from '@seo/shared';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  ExtensionTokenRepository,
  type ExtensionTokenDoc,
} from './extension-token.repository';
import { RateLimitService } from './rate-limit.service';

const MAX_ACTIVE_TOKENS_PER_USER = 10;
const DEFAULT_SCOPES: ExtensionTokenScope[] = [
  'content_sources:read',
  'content_sources:write',
];

function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function toInfo(doc: ExtensionTokenDoc): ExtensionTokenInfo {
  return ExtensionTokenInfoSchema.parse({
    id: doc._id,
    label: doc.label,
    tokenPrefix: doc.tokenPrefix,
    scopes: doc.scopes,
    lastUsedAt: doc.lastUsedAt,
    expiresAt: doc.expiresAt,
    createdAt: doc.createdAt,
  });
}

export type VerifiedExtensionToken = {
  tokenId: string;
  userId: string;
  userEmail: string;
  scopes: ExtensionTokenScope[];
  label: string;
};

@Injectable()
export class ExtensionTokenService implements OnModuleInit {
  constructor(
    private readonly repo: ExtensionTokenRepository,
    private readonly rateLimit: RateLimitService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.repo.ensureIndexes();
  }

  async createToken(
    actor: { userId: string; userEmail: string },
    input: CreateExtensionToken,
  ): Promise<CreateExtensionTokenResponse> {
    await this.rateLimit.consume('ext-token', actor.userId, 10, 15 * 60 * 1000);
    const now = new Date();
    const nowIso = now.toISOString();
    const activeCount = await this.repo.countActiveForUser(
      actor.userId,
      nowIso,
    );
    if (activeCount >= MAX_ACTIVE_TOKENS_PER_USER) {
      throw new BadRequestException(
        `Mỗi tài khoản chỉ được giữ tối đa ${MAX_ACTIVE_TOKENS_PER_USER} Extension Token đang hoạt động. Hãy thu hồi bớt token cũ.`,
      );
    }

    const rawToken = `ext_${randomBytes(32).toString('base64url')}`;
    const expiresAt = new Date(
      now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    const doc: ExtensionTokenDoc = {
      _id: `extk_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      userId: actor.userId,
      userEmail: actor.userEmail,
      label: input.label.trim(),
      tokenPrefix: rawToken.slice(0, 12),
      tokenHash: hashToken(rawToken),
      scopes: [...DEFAULT_SCOPES],
      lastUsedAt: null,
      expiresAt,
      revokedAt: null,
      createdAt: nowIso,
    };

    await this.repo.insert(doc);
    return CreateExtensionTokenResponseSchema.parse({
      token: rawToken,
      info: toInfo(doc),
    });
  }

  async listTokens(userId: string): Promise<ExtensionTokenInfo[]> {
    const docs = await this.repo.listActiveForUser(
      userId,
      new Date().toISOString(),
    );
    return docs.map(toInfo);
  }

  async revokeToken(
    id: string,
    userId: string,
  ): Promise<{ revoked: true; id: string }> {
    const ok = await this.repo.revokeForUser(
      id,
      userId,
      new Date().toISOString(),
    );
    if (!ok) {
      throw new NotFoundException('Không tìm thấy token cần thu hồi.');
    }
    return { revoked: true, id };
  }

  async verifyToken(rawToken: string): Promise<VerifiedExtensionToken> {
    const clean = rawToken.trim();
    if (!clean.startsWith('ext_') || clean.length < 32) {
      throw new UnauthorizedException('Extension token không hợp lệ.');
    }
    const nowIso = new Date().toISOString();
    const doc = await this.repo.findActiveByHash(hashToken(clean), nowIso);
    if (!doc) {
      throw new UnauthorizedException(
        'Extension token đã hết hạn hoặc bị thu hồi.',
      );
    }
    await this.repo.touchLastUsed(doc._id, nowIso);
    return {
      tokenId: doc._id,
      userId: doc.userId,
      userEmail: doc.userEmail,
      scopes: doc.scopes,
      label: doc.label,
    };
  }
}
