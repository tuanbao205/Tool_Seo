// MongoDB repository for scoped Chrome Extension tokens (stores SHA-256 hashes only).
import { Inject, Injectable } from '@nestjs/common';
import type { ExtensionTokenScope } from '@seo/shared';
import type { Collection, Db } from 'mongodb';
import { MONGO } from '../../core/db/mongo.module';

export type ExtensionTokenDoc = {
  _id: string;
  userId: string;
  userEmail: string;
  label: string;
  tokenPrefix: string;
  tokenHash: string;
  scopes: ExtensionTokenScope[];
  lastUsedAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
};

@Injectable()
export class ExtensionTokenRepository {
  private readonly col: Collection<ExtensionTokenDoc>;

  constructor(@Inject(MONGO) db: Db) {
    this.col = db.collection<ExtensionTokenDoc>('extension_tokens');
  }

  async ensureIndexes(): Promise<void> {
    await Promise.all([
      this.col.createIndex({ tokenHash: 1 }, { unique: true }),
      this.col.createIndex({ userId: 1, revokedAt: 1, createdAt: -1 }),
    ]).catch(() => undefined);
  }

  async insert(doc: ExtensionTokenDoc): Promise<void> {
    await this.col.insertOne(doc);
  }

  async countActiveForUser(userId: string, nowIso: string): Promise<number> {
    return this.col.countDocuments({
      userId,
      revokedAt: null,
      expiresAt: { $gt: nowIso },
    });
  }

  async listActiveForUser(
    userId: string,
    nowIso: string,
  ): Promise<ExtensionTokenDoc[]> {
    return this.col
      .find({ userId, revokedAt: null, expiresAt: { $gt: nowIso } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findActiveByHash(
    tokenHash: string,
    nowIso: string,
  ): Promise<ExtensionTokenDoc | null> {
    return this.col.findOne({
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: nowIso },
    });
  }

  async touchLastUsed(id: string, nowIso: string): Promise<void> {
    await this.col.updateOne({ _id: id }, { $set: { lastUsedAt: nowIso } });
  }

  async revokeForUser(
    id: string,
    userId: string,
    nowIso: string,
  ): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: id, userId, revokedAt: null },
      { $set: { revokedAt: nowIso } },
    );
    return res.matchedCount > 0;
  }
}
