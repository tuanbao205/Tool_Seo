import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  AuthUserSchema,
  type AccountStatus,
  type AuthUser,
} from '@seo/shared';
import { randomUUID } from 'node:crypto';
import type { Collection, Db } from 'mongodb';
import { MONGO } from '../../core/db/mongo.module';

export type AuthUserDoc = {
  _id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  status: AccountStatus;
  authSource: 'local' | 'migrated_env';
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
};

export function toAuthUserDto(doc: AuthUserDoc): AuthUser {
  return AuthUserSchema.parse({
    id: doc._id,
    fullName: doc.fullName,
    email: doc.email,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastLoginAt: doc.lastLoginAt ?? null,
  });
}

@Injectable()
export class UserRepository implements OnModuleInit {
  private readonly users: Collection<AuthUserDoc>;

  constructor(@Inject(MONGO) db: Db) {
    this.users = db.collection<AuthUserDoc>('auth_users');
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.users.createIndex({ email: 1 }, { unique: true }),
      this.users.createIndex({ status: 1, createdAt: -1 }),
    ]).catch(() => undefined);
  }

  async findByEmail(email: string): Promise<AuthUserDoc | null> {
    return this.users.findOne({ email: email.trim().toLowerCase() });
  }

  async findById(id: string): Promise<AuthUserDoc | null> {
    return this.users.findOne({ _id: id });
  }

  async create(input: {
    fullName: string;
    email: string;
    passwordHash: string;
    status: AccountStatus;
    authSource: 'local' | 'migrated_env';
    lastLoginAt?: string | null;
  }): Promise<AuthUserDoc> {
    const now = new Date().toISOString();
    const doc: AuthUserDoc = {
      _id: `usr_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      fullName: input.fullName.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      status: input.status,
      authSource: input.authSource,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: input.lastLoginAt ?? null,
    };
    await this.users.insertOne(doc);
    return doc;
  }

  async touchLastLogin(userId: string, at = new Date().toISOString()): Promise<void> {
    await this.users.updateOne(
      { _id: userId },
      { $set: { lastLoginAt: at, updatedAt: at } },
    );
  }
}
