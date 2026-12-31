// Business logic for importing, listing, updating, and deleting private user Content Sources.
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import {
  ContentSourcePageSchema,
  ContentSourceSchema,
  ContentSourceSummarySchema,
  ImportContentSourceResponseSchema,
  countSourceWords,
  type ContentSource,
  type ContentSourcePage,
  type ContentSourceSummary,
  type ContentSourceType,
  type ImportContentSource,
  type ImportContentSourceResponse,
  type UpdateContentSource,
} from '@seo/shared';
import { randomUUID } from 'node:crypto';
import { RateLimitService } from '../auth/rate-limit.service';
import {
  ContentSourcesRepository,
  type ContentSourceDoc,
} from './content-sources.repository';
import {
  assertPayloadWithinLimit,
  buildExcerpt,
  computeContentHash,
  normalizeTags,
  sanitizeMessages,
  sanitizeSourceText,
} from './content-sources.sanitizer';

export type ContentActor = {
  userId: string;
  userEmail: string;
};

const IMPORT_RATE_MAX = 30;
const IMPORT_RATE_WINDOW_MS = 5 * 60 * 1000;

function toDto(doc: ContentSourceDoc): ContentSource {
  const { _id, idempotencyKey: _idem, ...rest } = doc;
  void _idem;
  return ContentSourceSchema.parse({ id: _id, ...rest });
}

function toSummary(doc: ContentSourceDoc): ContentSourceSummary {
  return ContentSourceSummarySchema.parse({
    id: doc._id,
    userId: doc.userId,
    userEmail: doc.userEmail,
    title: doc.title,
    sourceType: doc.sourceType,
    sourceUrl: doc.sourceUrl,
    contentFormat: doc.contentFormat,
    contentHash: doc.contentHash,
    tags: doc.tags,
    wordCount: doc.wordCount,
    excerpt: buildExcerpt(doc.content),
    messageCount: doc.messages?.length ?? 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  });
}

@Injectable()
export class ContentSourcesService implements OnModuleInit {
  constructor(
    private readonly repo: ContentSourcesRepository,
    private readonly rateLimit: RateLimitService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.repo.ensureIndexes();
  }

  async importSource(
    input: ImportContentSource,
    actor: ContentActor,
  ): Promise<ImportContentSourceResponse> {
    assertPayloadWithinLimit(input);
    await this.rateLimit.consume(
      'content-import',
      actor.userId,
      IMPORT_RATE_MAX,
      IMPORT_RATE_WINDOW_MS,
    );

    if (input.idempotencyKey) {
      const existingByKey = await this.repo.findByIdempotencyKey(
        actor.userId,
        input.idempotencyKey,
      );
      if (existingByKey) {
        return ImportContentSourceResponseSchema.parse({
          item: toDto(existingByKey),
          duplicate: true,
          reason: 'idempotency',
        });
      }
    }

    const cleanTitle = sanitizeSourceText(input.title).slice(0, 200);
    const cleanContent = sanitizeSourceText(input.content);
    if (!cleanTitle || !cleanContent) {
      throw new BadRequestException({
        code: 'EMPTY_AFTER_SANITIZE',
        message: 'Tiêu đề hoặc nội dung rỗng sau khi làm sạch.',
      });
    }

    const cleanMessages = sanitizeMessages(input.messages);
    const contentHash = computeContentHash(cleanContent);

    if (!input.allowDuplicate) {
      const existingByHash = await this.repo.findByContentHash(
        actor.userId,
        contentHash,
      );
      if (existingByHash) {
        throw new ConflictException({
          code: 'DUPLICATE_CONTENT_SOURCE',
          message: `Nội dung này đã tồn tại trong nguồn "${existingByHash.title}".`,
          existingId: existingByHash._id,
          existingTitle: existingByHash.title,
        });
      }
    }

    const now = new Date().toISOString();
    const doc: ContentSourceDoc = {
      _id: `cs_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      userId: actor.userId,
      userEmail: actor.userEmail,
      title: cleanTitle,
      sourceType: input.sourceType,
      sourceUrl: input.sourceUrl?.trim() || null,
      content: cleanContent,
      contentFormat: input.contentFormat,
      contentHash,
      idempotencyKey: input.idempotencyKey ?? null,
      ...(cleanMessages ? { messages: cleanMessages } : {}),
      tags: normalizeTags(input.tags),
      wordCount: countSourceWords(cleanContent),
      createdAt: now,
      updatedAt: now,
    };

    await this.repo.insert(doc);
    return ImportContentSourceResponseSchema.parse({
      item: toDto(doc),
      duplicate: false,
      reason: null,
    });
  }

  async listSources(
    actor: ContentActor,
    params: {
      limit: number;
      offset: number;
      sourceType?: ContentSourceType;
      tag?: string;
      q?: string;
    },
  ): Promise<ContentSourcePage> {
    const { docs, total, allTags } = await this.repo.listForUser({
      userId: actor.userId,
      ...params,
    });
    return ContentSourcePageSchema.parse({
      items: docs.map(toSummary),
      total,
      limit: params.limit,
      offset: params.offset,
      allTags,
    });
  }

  async getSource(id: string, actor: ContentActor): Promise<ContentSource> {
    const doc = await this.repo.findByIdForUser(id, actor.userId);
    if (!doc) {
      throw new NotFoundException('Không tìm thấy nguồn dữ liệu.');
    }
    return toDto(doc);
  }

  async updateSource(
    id: string,
    input: UpdateContentSource,
    actor: ContentActor,
  ): Promise<ContentSource> {
    assertPayloadWithinLimit(input);
    const patch: Partial<ContentSourceDoc> = {
      updatedAt: new Date().toISOString(),
    };

    if (input.title !== undefined) {
      const cleanTitle = sanitizeSourceText(input.title).slice(0, 200);
      if (!cleanTitle) {
        throw new BadRequestException('Tiêu đề không được để trống.');
      }
      patch.title = cleanTitle;
    }
    if (input.content !== undefined) {
      const cleanContent = sanitizeSourceText(input.content);
      if (!cleanContent) {
        throw new BadRequestException('Nội dung không được để trống.');
      }
      patch.content = cleanContent;
      patch.contentHash = computeContentHash(cleanContent);
      patch.wordCount = countSourceWords(cleanContent);
    }
    if (input.contentFormat !== undefined) {
      patch.contentFormat = input.contentFormat;
    }
    if (input.messages !== undefined) {
      patch.messages = sanitizeMessages(input.messages);
    }
    if (input.tags !== undefined) {
      patch.tags = normalizeTags(input.tags);
    }

    const updated = await this.repo.updateForUser(id, actor.userId, patch);
    if (!updated) {
      throw new NotFoundException('Không tìm thấy nguồn dữ liệu.');
    }
    return toDto(updated);
  }

  async deleteSource(
    id: string,
    actor: ContentActor,
  ): Promise<{ deleted: true; id: string }> {
    const removed = await this.repo.deleteForUser(id, actor.userId);
    if (!removed) {
      throw new NotFoundException('Không tìm thấy nguồn dữ liệu.');
    }
    return { deleted: true, id };
  }
}
