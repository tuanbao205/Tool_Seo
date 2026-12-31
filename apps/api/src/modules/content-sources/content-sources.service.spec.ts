import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { RateLimitService } from '../auth/rate-limit.service';
import { ContentSourcesRepository } from './content-sources.repository';
import { ContentSourcesService } from './content-sources.service';

describe('ContentSourcesService', () => {
  let mongod: MongoMemoryServer;
  let client: MongoClient;
  let service: ContentSourcesService;

  const alice = { userId: 'usr_alice', userEmail: 'alice@hupuna.com' };
  const bob = { userId: 'usr_bob', userEmail: 'bob@hupuna.com' };

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    client = await MongoClient.connect(mongod.getUri());
    const db = client.db('seo_test');
    const repo = new ContentSourcesRepository(db);
    const rateLimit = new RateLimitService();
    service = new ContentSourcesService(repo, rateLimit);
    await service.onModuleInit();
  });

  afterAll(async () => {
    await client.close();
    await mongod.stop();
  });

  it('imports, sanitizes XSS, enforces idempotency and detects duplicates', async () => {
    const first = await service.importSource(
      {
        title: 'Nghiên cứu hộp carton <script>alert(1)</script>',
        sourceType: 'chatgpt',
        sourceUrl: 'https://chatgpt.com/c/123',
        content: '## Sóng B và E\n<script>evil()</script>Hộp 3 lớp nhẹ và bền.',
        contentFormat: 'markdown',
        tags: ['Carton', 'carton', 'Sóng E'],
        idempotencyKey: 'idem-key-0001',
        allowDuplicate: false,
      },
      alice,
    );

    expect(first.duplicate).toBe(false);
    expect(first.item.title).not.toContain('<script>');
    expect(first.item.content).not.toContain('evil()');
    expect(first.item.tags).toEqual(['carton', 'sóng e']);

    // Same idempotencyKey returns existing document cleanly.
    const replay = await service.importSource(
      {
        title: 'Ignored title on replay',
        sourceType: 'chatgpt',
        content: 'Different text',
        contentFormat: 'markdown',
        tags: [],
        idempotencyKey: 'idem-key-0001',
        allowDuplicate: false,
      },
      alice,
    );
    expect(replay.duplicate).toBe(true);
    expect(replay.reason).toBe('idempotency');
    expect(replay.item.id).toBe(first.item.id);

    // Same content without allowDuplicate triggers 409 Conflict.
    await expect(
      service.importSource(
        {
          title: 'Bản trùng',
          sourceType: 'manual',
          content: '## Sóng B và E\nHộp 3 lớp nhẹ và bền.',
          contentFormat: 'markdown',
          tags: [],
          allowDuplicate: false,
        },
        alice,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('isolates data strictly per userId (prevents IDOR)', async () => {
    const created = await service.importSource(
      {
        title: 'Tài liệu riêng của Alice',
        sourceType: 'manual',
        content: 'Dữ liệu nội bộ chỉ dành cho Alice.',
        contentFormat: 'markdown',
        tags: ['rieng-tu'],
        allowDuplicate: true,
      },
      alice,
    );

    const bobList = await service.listSources(bob, { limit: 20, offset: 0 });
    expect(bobList.items.some((item) => item.id === created.item.id)).toBe(
      false,
    );

    await expect(service.getSource(created.item.id, bob)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.updateSource(created.item.id, { title: 'Hacked' }, bob),
    ).rejects.toThrow(NotFoundException);
    await expect(service.deleteSource(created.item.id, bob)).rejects.toThrow(
      NotFoundException,
    );

    const updated = await service.updateSource(
      created.item.id,
      { title: 'Alice đã cập nhật', tags: ['updated'] },
      alice,
    );
    expect(updated.title).toBe('Alice đã cập nhật');
    expect(updated.tags).toEqual(['updated']);

    const deleted = await service.deleteSource(created.item.id, alice);
    expect(deleted.deleted).toBe(true);
  });

  it('rejects oversized payload above 512 KB', async () => {
    await expect(
      service.importSource(
        {
          title: 'Too big',
          sourceType: 'manual',
          content: 'a'.repeat(550 * 1024),
          contentFormat: 'plain-text',
          tags: [],
          allowDuplicate: true,
        },
        bob,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
