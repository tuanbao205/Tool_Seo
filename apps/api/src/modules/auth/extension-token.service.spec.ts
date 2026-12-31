import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ExtensionTokenRepository } from './extension-token.repository';
import { ExtensionTokenService } from './extension-token.service';
import { RateLimitService } from './rate-limit.service';

describe('ExtensionTokenService', () => {
  let mongod: MongoMemoryServer;
  let client: MongoClient;
  let service: ExtensionTokenService;

  const alice = { userId: 'usr_alice', userEmail: 'alice@hupuna.com' };
  const bob = { userId: 'usr_bob', userEmail: 'bob@hupuna.com' };

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    client = await MongoClient.connect(mongod.getUri());
    const db = client.db('seo_ext_test');
    service = new ExtensionTokenService(
      new ExtensionTokenRepository(db),
      new RateLimitService(),
    );
    await service.onModuleInit();
  });

  afterAll(async () => {
    await client.close();
    await mongod.stop();
  });

  it('creates, verifies, lists, and revokes scoped tokens with ownership isolation', async () => {
    const issued = await service.createToken(alice, {
      label: 'Chrome Công ty',
      expiresInDays: 30,
    });
    expect(issued.token.startsWith('ext_')).toBe(true);
    expect(issued.info.scopes).toEqual([
      'content_sources:read',
      'content_sources:write',
    ]);

    const verified = await service.verifyToken(issued.token);
    expect(verified.userId).toBe(alice.userId);
    expect(verified.userEmail).toBe(alice.userEmail);

    const aliceTokens = await service.listTokens(alice.userId);
    expect(aliceTokens.some((t) => t.id === issued.info.id)).toBe(true);

    // Bob cannot revoke Alice's token.
    await expect(
      service.revokeToken(issued.info.id, bob.userId),
    ).rejects.toThrow(NotFoundException);

    // Alice revokes -> immediate rejection on verify.
    await service.revokeToken(issued.info.id, alice.userId);
    await expect(service.verifyToken(issued.token)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
