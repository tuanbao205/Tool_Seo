import { Inject, Injectable } from '@nestjs/common';
import { signJwt, verifyJwt } from '@seo/shared';
import { createHash, randomBytes } from 'node:crypto';
import { ENV, type Env } from '../../core/config/env';

export const ACCESS_TOKEN_AUD = 'seo-access';
export const ACCESS_TOKEN_TYP = 'access';
export const INTERNAL_TOKEN_AUD = 'seo-internal';
export const INTERNAL_TOKEN_TYP = 'internal';

export type AccessTokenClaims = {
  userId: string;
  email: string;
  sessionId: string;
};

@Injectable()
export class TokenService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  get accessSecret(): string {
    return this.env.AUTH_ACCESS_SECRET || this.env.AUTH_SECRET;
  }

  get internalSecret(): string {
    return this.env.INTERNAL_JWT_SECRET || this.env.AUTH_SECRET;
  }

  get accessTtlSeconds(): number {
    return this.env.AUTH_ACCESS_TTL_SECONDS;
  }

  get refreshTtlSeconds(): number {
    return this.env.AUTH_REFRESH_TTL_SECONDS;
  }

  async signAccessToken(
    claims: AccessTokenClaims,
    now = Date.now(),
  ): Promise<string> {
    const iat = Math.floor(now / 1000);
    return signJwt(
      {
        sub: claims.userId,
        email: claims.email,
        sid: claims.sessionId,
        iss: 'seo-tool',
        aud: ACCESS_TOKEN_AUD,
        typ: ACCESS_TOKEN_TYP,
        iat,
        exp: iat + this.accessTtlSeconds,
      },
      this.accessSecret,
    );
  }

  async verifyAccessToken(
    token: string | undefined,
    now = Date.now(),
  ): Promise<AccessTokenClaims | null> {
    if (!token || !this.accessSecret) return null;
    const payload = await verifyJwt(token, this.accessSecret, now, {
      aud: ACCESS_TOKEN_AUD,
      typ: ACCESS_TOKEN_TYP,
    });
    if (
      !payload ||
      typeof payload.email !== 'string' ||
      typeof payload.sid !== 'string'
    ) {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      sessionId: payload.sid,
    };
  }

  /** Generates a 256-bit cryptographically random opaque refresh token. */
  generateRefreshToken(): string {
    return `rt_${randomBytes(32).toString('base64url')}`;
  }

  /** Only the SHA-256 hash of a refresh token is stored in MongoDB / Redis keys. */
  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  /** One-way salted IP fingerprint for session audit without storing raw PII. */
  hashIp(ip: string): string {
    if (!ip.trim()) return '';
    return createHash('sha256')
      .update(`${ip.trim()}|${this.env.API_KEY}`, 'utf8')
      .digest('hex')
      .slice(0, 24);
  }
}
