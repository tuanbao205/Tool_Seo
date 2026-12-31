// Endpoints for users to manage Chrome Extension tokens and for BFF to verify them.
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { CreateExtensionTokenSchema } from '@seo/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { PublicAuth } from '../../core/auth/public-auth.decorator';
import { ExtensionTokenService } from './extension-token.service';

type AuthedRequest = Request & {
  userId?: string | null;
  userEmail?: string | null;
};

const VerifyBodySchema = z.object({
  token: z.string().min(1),
});

function resolveActor(req: AuthedRequest) {
  const userEmail = (req.userEmail ?? '').trim();
  const userId = (req.userId ?? '').trim() || userEmail;
  if (!userId) {
    throw new UnauthorizedException('Bạn cần đăng nhập.');
  }
  return { userId, userEmail: userEmail || userId };
}

@Controller('auth/extension-tokens')
export class ExtensionTokenController {
  constructor(private readonly service: ExtensionTokenService) {}

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.service.listTokens(resolveActor(req).userId);
  }

  @Post()
  create(@Body() body: unknown, @Req() req: AuthedRequest) {
    const parsed = CreateExtensionTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join('; '),
      );
    }
    return this.service.createToken(resolveActor(req), parsed.data);
  }

  @Delete(':id')
  revoke(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.service.revokeToken(id, resolveActor(req).userId);
  }

  /** Internal BFF verification endpoint (still protected by ApiKeyGuard x-api-key). */
  @PublicAuth()
  @Post('verify')
  @HttpCode(200)
  verify(@Body() body: unknown) {
    const parsed = VerifyBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new UnauthorizedException('Thiếu Extension token.');
    }
    return this.service.verifyToken(parsed.data.token);
  }
}
