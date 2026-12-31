// MongoDB repository for per-user Content Sources with strict userId ownership filtering.
import { Inject, Injectable } from '@nestjs/common';
import type { ContentSource, ContentSourceType } from '@seo/shared';
import type { Collection, Db, Filter } from 'mongodb';
import { MONGO } from '../../core/db/mongo.module';

export type ContentSourceDoc = {
  _id: string;
  idempotencyKey: string | null;
} & Omit<ContentSource, 'id'>;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class ContentSourcesRepository {
  private readonly col: Collection<ContentSourceDoc>;

  constructor(@Inject(MONGO) db: Db) {
    this.col = db.collection<ContentSourceDoc>('content_sources');
  }

  async ensureIndexes(): Promise<void> {
    await Promise.all([
      this.col.createIndex({ userId: 1, updatedAt: -1 }),
      this.col.createIndex({ userId: 1, sourceType: 1, updatedAt: -1 }),
      this.col.createIndex({ userId: 1, tags: 1 }),
      this.col.createIndex({ userId: 1, contentHash: 1 }),
      this.col.createIndex(
        { userId: 1, idempotencyKey: 1 },
        { unique: true, sparse: true },
      ),
    ]).catch(() => undefined);
  }

  async insert(doc: ContentSourceDoc): Promise<void> {
    await this.col.insertOne(doc);
  }

  async findByIdForUser(
    id: string,
    userId: string,
  ): Promise<ContentSourceDoc | null> {
    return this.col.findOne({ _id: id, userId });
  }

  async findByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<ContentSourceDoc | null> {
    return this.col.findOne({ userId, idempotencyKey });
  }

  async findByContentHash(
    userId: string,
    contentHash: string,
  ): Promise<ContentSourceDoc | null> {
    return this.col.findOne({ userId, contentHash });
  }

  async listForUser(params: {
    userId: string;
    limit: number;
    offset: number;
    sourceType?: ContentSourceType;
    tag?: string;
    q?: string;
  }): Promise<{ docs: ContentSourceDoc[]; total: number; allTags: string[] }> {
    const filter: Filter<ContentSourceDoc> = { userId: params.userId };
    if (params.sourceType) filter.sourceType = params.sourceType;
    if (params.tag?.trim()) filter.tags = params.tag.trim().toLowerCase();
    const trimmed = params.q?.trim();
    if (trimmed) {
      const rx = { $regex: escapeRegex(trimmed), $options: 'i' };
      filter.$or = [{ title: rx }, { content: rx }, { tags: rx }];
    }

    const [docs, total, distinctTags] = await Promise.all([
      this.col
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip(params.offset)
        .limit(params.limit)
        .toArray(),
      this.col.countDocuments(filter),
      this.col.distinct('tags', { userId: params.userId }),
    ]);

    const allTags = distinctTags
      .filter((t): t is string => typeof t === 'string' && t.length > 0)
      .sort((a, b) => a.localeCompare(b, 'vi'));

    return { docs, total, allTags };
  }

  async updateForUser(
    id: string,
    userId: string,
    patch: Partial<ContentSourceDoc>,
  ): Promise<ContentSourceDoc | null> {
    const res = await this.col.updateOne({ _id: id, userId }, { $set: patch });
    if (res.matchedCount === 0) return null;
    return this.col.findOne({ _id: id, userId });
  }

  async deleteForUser(id: string, userId: string): Promise<boolean> {
    const res = await this.col.deleteOne({ _id: id, userId });
    return res.deletedCount > 0;
  }
}
