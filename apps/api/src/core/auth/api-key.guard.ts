import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import { verifyJwt } from '@seo/shared';
import { ENV, Env } from '../config/env';
import { SessionRepository } from '../../modules/auth/session.repository';
import { PUBLIC_AUTH_KEY } from './public-auth.decorator';

type RequestWithUser = {
  headers: Record<string, string | string[] | undefined>;
  userId?: string | null;
  userEmail?: string | null;
  sessionId?: string | null;
};

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Optional() private readonly reflector?: Reflector,
    @Optional() private readonly sessions?: SessionRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const provided = req.headers['x-api-key'];

    if (
      typeof provided !== 'string' ||
      !this.matches(provided, this.env.API_KEY)
    ) {
      throw new UnauthorizedException('Invalid API key');
    }

    const isPublicAuth =
      this.reflector &&
      typeof context.getHandler === 'function' &&
      typeof context.getClass === 'function'
        ? this.reflector.getAllAndOverride<boolean>(PUBLIC_AUTH_KEY, [
            context.getHandler(),
            context.getClass(),
          ])
        : false;

    if (isPublicAuth) {
      req.userId = null;
      req.userEmail = null;
      req.sessionId = null;
      return true;
    }

    if (this.env.AUTH_ENABLED) {
      const authorization = req.headers.authorization;
      const token =
        typeof authorization === 'string' && authorization.startsWith('Bearer ')
          ? authorization.slice(7)
          : undefined;
      const internalSecret =
        this.env.INTERNAL_JWT_SECRET || this.env.AUTH_SECRET;
      const claims = await verifyJwt(token, internalSecret);
      if (!claims) throw new UnauthorizedException('Invalid JWT');
      // Reject user access tokens replayed directly as internal tokens if aud is explicitly seo-access.
      if (claims.aud && claims.aud !== 'seo-internal') {
        throw new UnauthorizedException('Invalid JWT audience');
      }
      const sessionId = typeof claims.sid === 'string' ? claims.sid : null;
      if (sessionId && this.sessions) {
        const active = await this.sessions.findActiveById(sessionId);
        if (!active) {
          throw new UnauthorizedException({
            code: 'SESSION_EXPIRED',
            message: 'Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi',
          });
        }
      }
      req.userId = claims.sub;
      req.userEmail =
        typeof claims.email === 'string' ? claims.email : claims.sub;
      req.sessionId = sessionId;
      return true;
    }

    const email = req.headers['x-user-email'];
    req.userEmail = typeof email === 'string' ? email : null;
    req.userId = null;
    req.sessionId = null;
    return true;
  }

  private matches(provided: string, expected: string): boolean {
    const providedBuffer = Buffer.from(provided, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');
    if (providedBuffer.length !== expectedBuffer.length) return false;
    return timingSafeEqual(providedBuffer, expectedBuffer);
  }
}
