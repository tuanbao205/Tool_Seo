import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_BYTES = 16;

function deriveScrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const derived = await deriveScrypt(password, salt);
    return `${salt.toString('hex')}:${derived.toString('hex')}`;
  }

  async verify(password: string, stored: string): Promise<boolean> {
    const parts = stored.split(':');
    if (parts.length !== 2) return false;
    const [saltHex, hashHex] = parts;
    if (!saltHex || !hashHex) return false;
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (salt.length === 0 || expected.length !== KEY_LENGTH) return false;
    const actual = await deriveScrypt(password, salt);
    return timingSafeEqual(actual, expected);
  }

  /** Parses legacy AUTH_USERS="email:saltHex:hashHex,..." safely for seamless migration. */
  parseLegacyUsers(raw: string | undefined): Map<string, string> {
    const result = new Map<string, string>();
    const entries = (raw ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
    for (const entry of entries) {
      const [email, salt, hash, extra] = entry.split(':');
      if (!email || !salt || !hash || extra !== undefined) continue;
      result.set(email.trim().toLowerCase(), `${salt}:${hash}`);
    }
    return result;
  }
}
