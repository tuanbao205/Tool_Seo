import { HttpException, Inject, Injectable, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../core/redis/redis.module';

type Bucket = { count: number; resetAt: number };

@Injectable()
export class RateLimitService {
  private readonly memory = new Map<string, Bucket>();

  constructor(@Optional() @Inject(REDIS) private readonly redis?: Redis) {}

  /** Enforces a fixed-window rate limit using Redis when available, falling back cleanly to in-memory. */
  async consume(
    scope: 'login' | 'register' | 'refresh' | 'content-import' | 'ext-token',
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<void> {
    const cleanKey = `auth:rl:${scope}:${key || 'unknown'}`;

    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        const count = await this.redis.incr(cleanKey);
        if (count === 1) {
          await this.redis.pexpire(cleanKey, windowMs);
        }
        if (count > maxRequests) {
          throw new HttpException(
            {
              code: 'TOO_MANY_REQUESTS',
              message: 'Thao tác quá nhiều lần, vui lòng thử lại sau ít phút.',
            },
            429,
          );
        }
        return;
      } catch (error) {
        if (error instanceof HttpException) throw error;
        // Redis unavailable: fall through to local memory limiter instead of failing open.
      }
    }

    const now = Date.now();
    const existing = this.memory.get(cleanKey);
    if (!existing || existing.resetAt <= now) {
      this.memory.set(cleanKey, { count: 1, resetAt: now + windowMs });
      return;
    }
    existing.count += 1;
    if (existing.count > maxRequests) {
      throw new HttpException(
        {
          code: 'TOO_MANY_REQUESTS',
          message: 'Thao tác quá nhiều lần, vui lòng thử lại sau ít phút.',
        },
        429,
      );
    }
  }
}
