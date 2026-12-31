// HTTP controller for per-user Content Sources (CRUD + Import with Zod validation).
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ContentSourceTypeSchema,
  ImportContentSourceSchema,
  UpdateContentSourceSchema,
} from '@seo/shared';
import type { Request } from 'express';
import type { ZodType } from 'zod';
import {
  ContentSourcesService,
  type ContentActor,
} from './content-sources.service';

type AuthedRequest = Request & {
  userId?: string | null;
  userEmail?: string | null;
};

function parseBody<T>(schema: ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: result.error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; '),
    });
  }
  return result.data;
}

function resolveActor(req: AuthedRequest): ContentActor {
  const userEmail = (req.userEmail ?? '').trim();
  const userId = (req.userId ?? '').trim() || userEmail;
  if (!userId) {
    throw new UnauthorizedException('Thiếu thông tin người dùng xác thực.');
  }
  return { userId, userEmail: userEmail || userId };
}

@Controller('content-sources')
export class ContentSourcesController {
  constructor(private readonly service: ContentSourcesService) {}

  @Post('import')
  @HttpCode(201)
  async importSource(@Body() body: unknown, @Req() req: AuthedRequest) {
    const actor = resolveActor(req);
    const parsed = parseBody(ImportContentSourceSchema, body);
    const headerIdem = req.headers['idempotency-key'];
    if (
      !parsed.idempotencyKey &&
      typeof headerIdem === 'string' &&
      headerIdem.trim().length >= 8
    ) {
      parsed.idempotencyKey = headerIdem.trim().slice(0, 120);
    }
    return this.service.importSource(parsed, actor);
  }

  @Get()
  listSources(
    @Req() req: AuthedRequest,
    @Query('limit') limitText?: string,
    @Query('offset') offsetText?: string,
    @Query('sourceType') sourceTypeText?: string,
    @Query('tag') tag?: string,
    @Query('q') q?: string,
  ) {
    const limit = Number(limitText ?? '20');
    const offset = Number(offsetText ?? '0');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit phải là số nguyên từ 1 đến 100');
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new BadRequestException('offset phải là số nguyên không âm');
    }
    const sourceType = sourceTypeText
      ? parseBody(ContentSourceTypeSchema, sourceTypeText)
      : undefined;
    return this.service.listSources(resolveActor(req), {
      limit,
      offset,
      sourceType,
      tag,
      q,
    });
  }

  @Get(':id')
  getSource(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.service.getSource(id, resolveActor(req));
  }

  @Patch(':id')
  updateSource(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: AuthedRequest,
  ) {
    return this.service.updateSource(
      id,
      parseBody(UpdateContentSourceSchema, body),
      resolveActor(req),
    );
  }

  @Delete(':id')
  deleteSource(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.service.deleteSource(id, resolveActor(req));
  }
}
