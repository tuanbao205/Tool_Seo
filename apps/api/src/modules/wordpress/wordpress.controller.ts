import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CheckWpKeywordsSchema,
  CreateWpCampaignSchema,
  CreateWpSiteSchema,
  RecordWpPublishSchema,
  SaveWpSiteCredentialsSchema,
  SyncWpPublishStatusSchema,
  UpdateWpCampaignSchema,
  UpdateWpSiteSchema,
  WpPostStatusSchema,
} from '@seo/shared';
import type { ZodType } from 'zod';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SiteLinksService } from '../../core/catalog/site-links.service';
import { WordpressService } from './wordpress.service';

function parseBody<T>(schema: ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new BadRequestException(
      result.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; '),
    );
  }
  return result.data;
}

@Controller('wordpress')
export class WordpressController {
  constructor(
    private readonly service: WordpressService,
    private readonly siteLinks: SiteLinksService,
  ) {}

  @Get('sites')
  listSites() {
    return this.service.listSites();
  }

  @Get('sites/:id')
  getSite(@Param('id') id: string) {
    return this.service.getSite(id);
  }

  @Post('sites')
  createSite(@Body() body: unknown) {
    return this.service.createSite(parseBody(CreateWpSiteSchema, body));
  }

  @Patch('sites/:id')
  updateSite(@Param('id') id: string, @Body() body: unknown) {
    return this.service.updateSite(id, parseBody(UpdateWpSiteSchema, body));
  }

  @Delete('sites/:id')
  removeSite(@Param('id') id: string) {
    return this.service.removeSite(id);
  }

  @Post('sites/sync-links')
  syncAllSiteLinks() {
    return this.siteLinks.syncAllSites();
  }

  @Post('sites/:id/sync-links')
  syncSiteLinks(@Param('id') id: string) {
    return this.siteLinks.syncSite(id);
  }

  @Get('credentials')
  listCredentials() {
    return this.service.listSiteCredentials();
  }

  @Post('credentials')
  saveCredentials(@Body() body: unknown) {
    return this.service.saveSiteCredentials(
      parseBody(SaveWpSiteCredentialsSchema, body),
    );
  }

  @Delete('credentials')
  removeCredential(@Query('siteUrl') siteUrl?: string) {
    if (!siteUrl?.trim()) {
      throw new BadRequestException('Thiếu tham số siteUrl');
    }
    return this.service.removeSiteCredential(siteUrl);
  }

  @Get('publishes')
  listPublishes(
    @Query('limit') limitText?: string,
    @Query('offset') offsetText?: string,
    @Query('siteId') siteId?: string,
    @Query('status') statusText?: string,
    @Query('q') q?: string,
    @Query('articleId') articleIdText?: string,
  ) {
    const limit = Number(limitText ?? '20');
    const offset = Number(offsetText ?? '0');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit phải là số nguyên từ 1 đến 100');
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new BadRequestException('offset phải là số nguyên không âm');
    }
    const status = statusText
      ? parseBody(WpPostStatusSchema, statusText)
      : undefined;
    const articleId = articleIdText ? Number(articleIdText) : undefined;
    if (
      articleId !== undefined &&
      (!Number.isInteger(articleId) || articleId <= 0)
    ) {
      throw new BadRequestException('articleId phải là số nguyên dương');
    }
    return this.service.listPublishes({
      limit,
      offset,
      siteId: siteId?.trim() || undefined,
      status,
      q,
      articleId,
    });
  }

  @Get('publishes/check')
  checkMatches(
    @Query('articleId') articleIdText?: string,
    @Query('keyword') keyword?: string,
  ) {
    const articleId = Number(articleIdText);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      throw new BadRequestException('articleId phải là số nguyên dương');
    }
    return this.service.checkArticleMatches(articleId, keyword);
  }

  @Post('publishes/check-keywords')
  checkKeywords(@Body() body: unknown) {
    return this.service.checkKeywords(parseBody(CheckWpKeywordsSchema, body));
  }

  @Post('publishes')
  recordPublish(@Body() body: unknown, @CurrentUser() user: string) {
    return this.service.recordPublish(
      parseBody(RecordWpPublishSchema, body),
      user,
    );
  }

  @Post('publishes/sync')
  syncPublishes(@Body() body: unknown) {
    return this.service.syncPublishStatuses(
      parseBody(SyncWpPublishStatusSchema, body),
    );
  }

  @Delete('publishes/:id')
  removePublish(@Param('id') id: string) {
    return this.service.removePublish(id);
  }

  @Get('campaigns')
  listCampaigns(
    @Query('limit') limitText?: string,
    @Query('offset') offsetText?: string,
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
    return this.service.listCampaigns({ limit, offset, q });
  }

  @Get('campaigns/:id')
  getCampaign(@Param('id') id: string) {
    return this.service.getCampaign(id);
  }

  @Post('campaigns')
  createCampaign(@Body() body: unknown, @CurrentUser() user: string) {
    return this.service.createCampaign(
      parseBody(CreateWpCampaignSchema, body),
      user,
    );
  }

  @Patch('campaigns/:id')
  updateCampaign(@Param('id') id: string, @Body() body: unknown) {
    return this.service.updateCampaign(
      id,
      parseBody(UpdateWpCampaignSchema, body),
    );
  }

  @Delete('campaigns/:id')
  removeCampaign(@Param('id') id: string) {
    return this.service.removeCampaign(id);
  }
}
