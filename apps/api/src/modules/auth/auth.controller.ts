import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import { LoginRequestSchema, RegisterRequestSchema } from '@seo/shared';
import type { Request } from 'express';
import { z, type ZodType } from 'zod';
import { PublicAuth } from '../../core/auth/public-auth.decorator';
import { ENV, type Env } from '../../core/config/env';
import { AuthService, type ClientMeta } from './auth.service';

const RefreshBodySchema = z.object({
  refreshToken: z.string().min(1),
});

const LogoutBodySchema = z.object({
  refreshToken: z.string().optional(),
  sessionId: z.string().optional(),
});

function parseBody<T>(schema: ZodType<T>, raw: unknown): T {
  const res = schema.safeParse(raw);
  if (!res.success) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: res.error.issues.map((i) => i.message).join('; '),
    });
  }
  return res.data;
}

function clientMeta(req: Request): ClientMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim() ?? ''
      : req.ip ?? '';
  const ua = req.headers['x-client-user-agent'] ?? req.headers['user-agent'];
  return {
    ip: rawIp,
    userAgent: typeof ua === 'string' ? ua : '',
  };
}

type AuthedRequest = Request & {
  userId?: string | null;
  userEmail?: string | null;
  sessionId?: string | null;
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @PublicAuth()
  @Post('register')
  register(@Body() body: unknown, @Req() req: Request) {
    return this.auth.register(
      parseBody(RegisterRequestSchema, body),
      clientMeta(req),
    );
  }

  @PublicAuth()
  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown, @Req() req: Request) {
    return this.auth.login(
      parseBody(LoginRequestSchema, body),
      clientMeta(req),
    );
  }

  @PublicAuth()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: unknown, @Req() req: Request) {
    const parsed = parseBody(RefreshBodySchema, body);
    return this.auth.refresh(parsed.refreshToken, clientMeta(req));
  }

  @PublicAuth()
  @Post('logout')
  @HttpCode(200)
  logout(@Body() body: unknown) {
    return this.auth.logout(parseBody(LogoutBodySchema, body ?? {}));
  }

  @Get('me')
  async me(@Req() req: AuthedRequest) {
    const user = await this.auth.getCurrentUser({
      userId: req.userId,
      email: req.userEmail,
      sessionId: req.sessionId,
    });
    return {
      authEnabled: this.env.AUTH_ENABLED,
      registrationMode: this.env.AUTH_REGISTRATION_MODE,
      user,
    };
  }
}
