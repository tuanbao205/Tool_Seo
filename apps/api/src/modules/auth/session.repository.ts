import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Collection, Db } from 'mongodb';
import { MONGO } from '../../core/db/mongo.module';

export type AuthSessionDoc = {
  _id: string;
  userId: string;
  tokenFamily: string;
  refreshTokenHash: string;
  previousTokenHash: string | null;
  previousTokenGraceUntil: Date | null;
  rotatedAt: Date | null;
  expiresAt: Date;
  revokedAt: Date | null;
  revokeReason: string | null;
  userAgent: string;
  ipHash: string;
  createdAt: Date;
  updatedAt: Date;
  lastUsedAt: Date;
};

@Injectable()
export class SessionRepository implements OnModuleInit {
  private readonly sessions: Collection<AuthSessionDoc>;

  constructor(@Inject(MONGO) db: Db) {
    this.sessions = db.collection<AuthSessionDoc>('auth_sessions');
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.sessions.createIndex({ refreshTokenHash: 1 }, { unique: true }),
      this.sessions.createIndex({ previousTokenHash: 1 }, { sparse: true }),
      this.sessions.createIndex({ tokenFamily: 1 }),
      this.sessions.createIndex({ userId: 1, revokedAt: 1 }),
      this.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]).catch(() => undefined);
  }

  async create(input: {
    userId: string;
    refreshTokenHash: string;
    ttlSeconds: number;
    userAgent: string;
    ipHash: string;
    now?: Date;
  }): Promise<AuthSessionDoc> {
    const now = input.now ?? new Date();
    const doc: AuthSessionDoc = {
      _id: `ses_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      userId: input.userId,
      tokenFamily: `fam_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      refreshTokenHash: input.refreshTokenHash,
      previousTokenHash: null,
      previousTokenGraceUntil: null,
      rotatedAt: null,
      expiresAt: new Date(now.getTime() + input.ttlSeconds * 1000),
      revokedAt: null,
      revokeReason: null,
      userAgent: input.userAgent.slice(0, 256),
      ipHash: input.ipHash,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: now,
    };
    await this.sessions.insertOne(doc);
    return doc;
  }

  async findById(sessionId: string): Promise<AuthSessionDoc | null> {
    return this.sessions.findOne({ _id: sessionId });
  }

  async findActiveById(sessionId: string, now = new Date()): Promise<AuthSessionDoc | null> {
    return this.sessions.findOne({
      _id: sessionId,
      revokedAt: null,
      expiresAt: { $gt: now },
    });
  }

  /** Looks up by current refresh hash OR recently rotated previous hash (for grace window & reuse detection). */
  async findByAnyRefreshHash(hash: string): Promise<AuthSessionDoc | null> {
    return this.sessions.findOne({
      $or: [{ refreshTokenHash: hash }, { previousTokenHash: hash }],
    });
  }

  /** Atomically rotates the current refresh token only if it has not been rotated or revoked yet. */
  async rotateRefreshToken(input: {
    sessionId: string;
    expectedCurrentHash: string;
    nextHash: string;
    graceWindowMs: number;
    ttlSeconds: number;
    now?: Date;
  }): Promise<boolean> {
    const now = input.now ?? new Date();
    const res = await this.sessions.updateOne(
      {
        _id: input.sessionId,
        refreshTokenHash: input.expectedCurrentHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          previousTokenHash: input.expectedCurrentHash,
          previousTokenGraceUntil: new Date(now.getTime() + input.graceWindowMs),
          refreshTokenHash: input.nextHash,
          rotatedAt: now,
          expiresAt: new Date(now.getTime() + input.ttlSeconds * 1000),
          lastUsedAt: now,
          updatedAt: now,
        },
      },
    );
    return res.matchedCount === 1;
  }

  async revokeById(sessionId: string, reason: string, now = new Date()): Promise<void> {
    await this.sessions.updateOne(
      { _id: sessionId, revokedAt: null },
      { $set: { revokedAt: now, revokeReason: reason, updatedAt: now } },
    );
  }

  async revokeFamily(tokenFamily: string, reason: string, now = new Date()): Promise<void> {
    await this.sessions.updateMany(
      { tokenFamily, revokedAt: null },
      { $set: { revokedAt: now, revokeReason: reason, updatedAt: now } },
    );
  }

  async revokeAllForUser(userId: string, reason: string, now = new Date()): Promise<void> {
    await this.sessions.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now, revokeReason: reason, updatedAt: now } },
    );
  }
}
