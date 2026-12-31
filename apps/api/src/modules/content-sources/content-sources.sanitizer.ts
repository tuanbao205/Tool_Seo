// Sanitization, normalization, hashing, and payload-size checks for imported Content Sources.
import { BadRequestException } from '@nestjs/common';
import type { ContentSourceMessage } from '@seo/shared';
import { createHash } from 'node:crypto';

export const MAX_IMPORT_BYTES = 512 * 1024; // 512 KB cap per import

const SCRIPT_OR_STYLE_BLOCK =
  /<\s*(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_STANDALONE_TAG =
  /<\s*(script|style|iframe|object|embed|meta|link)\b[^>]*\/?>/gi;
const INLINE_EVENT_ATTR = /\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_PROTOCOL = /\b(?:javascript|vbscript|data:text\/html)\s*:/gi;
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Strips active HTML/script vectors while preserving clean Markdown (headings, tables, code blocks, links). */
export function sanitizeSourceText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS, '')
    .replace(SCRIPT_OR_STYLE_BLOCK, '')
    .replace(DANGEROUS_STANDALONE_TAG, '')
    .replace(INLINE_EVENT_ATTR, '')
    .replace(JS_PROTOCOL, '')
    .trim();
}

export function sanitizeMessages(
  messages: ContentSourceMessage[] | undefined,
): ContentSourceMessage[] | undefined {
  if (!messages || messages.length === 0) return undefined;
  const cleaned: ContentSourceMessage[] = [];
  const sorted = messages.slice().sort((a, b) => a.order - b.order);
  for (const msg of sorted) {
    const content = sanitizeSourceText(msg.content);
    if (!content) continue;
    cleaned.push({
      role: msg.role,
      content,
      order: cleaned.length,
      contentFormat: msg.contentFormat,
      createdAt: msg.createdAt,
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = raw
      .replace(CONTROL_CHARS, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean.slice(0, 40));
    if (out.length >= 15) break;
  }
  return out;
}

/** Computes a deterministic SHA-256 hash over whitespace-normalized content for duplicate detection. */
export function computeContentHash(content: string): string {
  const normalized = content
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function assertPayloadWithinLimit(payload: unknown): void {
  const bytes = Buffer.byteLength(JSON.stringify(payload ?? {}), 'utf8');
  if (bytes > MAX_IMPORT_BYTES) {
    throw new BadRequestException({
      code: 'PAYLOAD_TOO_LARGE',
      message: `Nội dung nhập vượt quá giới hạn ${Math.round(MAX_IMPORT_BYTES / 1024)} KB. Hãy chọn ít hội thoại hơn hoặc tách nhỏ nội dung.`,
    });
  }
}

export function buildExcerpt(content: string, maxLen = 220): string {
  const flat = content
    .replace(/```[\s\S]*?```/g, ' [code] ')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length <= maxLen ? flat : `${flat.slice(0, maxLen).trim()}…`;
}
