// Shared Zod schemas for Content Sources (ChatGPT / Manual / File / Extension) and Extension Tokens.
import { z } from "zod";

export const CONTENT_SOURCE_MAX_CHARS = 100_000;
export const CONTENT_SOURCE_MAX_MESSAGES = 200;
export const CONTENT_SOURCE_MAX_TAGS = 15;

export const ContentSourceTypeSchema = z.enum([
  "chatgpt",
  "manual",
  "file-import",
  "browser-extension",
  "automation",
]);
export type ContentSourceType = z.infer<typeof ContentSourceTypeSchema>;

export const ContentFormatSchema = z.enum(["markdown", "plain-text"]);
export type ContentFormat = z.infer<typeof ContentFormatSchema>;

export const ContentSourceMessageRoleSchema = z.enum(["user", "assistant", "system"]);
export type ContentSourceMessageRole = z.infer<typeof ContentSourceMessageRoleSchema>;

export const ContentSourceMessageSchema = z.object({
  role: ContentSourceMessageRoleSchema,
  content: z.string().trim().min(1).max(30_000),
  order: z.number().int().min(0),
  contentFormat: ContentFormatSchema.default("markdown"),
  createdAt: z.string().optional(),
});
export type ContentSourceMessage = z.infer<typeof ContentSourceMessageSchema>;

export const ContentSourceSchema = z.object({
  id: z.string(),
  userId: z.string(),
  userEmail: z.string().default(""),
  title: z.string(),
  sourceType: ContentSourceTypeSchema,
  sourceUrl: z.string().nullable().default(null),
  content: z.string(),
  contentFormat: ContentFormatSchema.default("markdown"),
  contentHash: z.string().default(""),
  messages: z.array(ContentSourceMessageSchema).optional(),
  tags: z.array(z.string()).default([]),
  wordCount: z.number().int().min(0).default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ContentSource = z.infer<typeof ContentSourceSchema>;

export const ContentSourceSummarySchema = ContentSourceSchema.omit({
  content: true,
  messages: true,
}).extend({
  excerpt: z.string().default(""),
  messageCount: z.number().int().min(0).default(0),
});
export type ContentSourceSummary = z.infer<typeof ContentSourceSummarySchema>;

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "URL nguồn chỉ chấp nhận định dạng http:// hoặc https://" },
  );

export const ImportContentSourceSchema = z.object({
  title: z.string().trim().min(1, "Hãy nhập tiêu đề nguồn").max(200),
  sourceType: ContentSourceTypeSchema.default("manual"),
  sourceUrl: safeHttpUrlSchema.nullable().optional(),
  content: z.string().trim().min(1, "Nội dung không được để trống").max(CONTENT_SOURCE_MAX_CHARS),
  contentFormat: ContentFormatSchema.default("markdown"),
  messages: z.array(ContentSourceMessageSchema).max(CONTENT_SOURCE_MAX_MESSAGES).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(CONTENT_SOURCE_MAX_TAGS).default([]),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
  allowDuplicate: z.boolean().default(false),
});
export type ImportContentSource = z.infer<typeof ImportContentSourceSchema>;

export const UpdateContentSourceSchema = z.object({
  title: z.string().trim().min(1, "Tiêu đề không được để trống").max(200).optional(),
  content: z.string().trim().min(1, "Nội dung không được để trống").max(CONTENT_SOURCE_MAX_CHARS).optional(),
  contentFormat: ContentFormatSchema.optional(),
  messages: z.array(ContentSourceMessageSchema).max(CONTENT_SOURCE_MAX_MESSAGES).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(CONTENT_SOURCE_MAX_TAGS).optional(),
});
export type UpdateContentSource = z.infer<typeof UpdateContentSourceSchema>;

export const ContentSourcePageSchema = z.object({
  items: z.array(ContentSourceSummarySchema),
  total: z.number().int().min(0),
  limit: z.number().int().positive(),
  offset: z.number().int().min(0),
  allTags: z.array(z.string()).default([]),
});
export type ContentSourcePage = z.infer<typeof ContentSourcePageSchema>;

export const ImportContentSourceResponseSchema = z.object({
  item: ContentSourceSchema,
  duplicate: z.boolean().default(false),
  reason: z.enum(["idempotency", "content_hash"]).nullable().default(null),
});
export type ImportContentSourceResponse = z.infer<typeof ImportContentSourceResponseSchema>;

export const ExtensionTokenScopeSchema = z.enum([
  "content_sources:read",
  "content_sources:write",
]);
export type ExtensionTokenScope = z.infer<typeof ExtensionTokenScopeSchema>;

export const ExtensionTokenInfoSchema = z.object({
  id: z.string(),
  label: z.string(),
  tokenPrefix: z.string(),
  scopes: z.array(ExtensionTokenScopeSchema),
  lastUsedAt: z.string().nullable().default(null),
  expiresAt: z.string(),
  createdAt: z.string(),
});
export type ExtensionTokenInfo = z.infer<typeof ExtensionTokenInfoSchema>;

export const CreateExtensionTokenSchema = z.object({
  label: z.string().trim().min(1, "Hãy nhập tên thiết bị").max(80),
  expiresInDays: z.number().int().min(1).max(90).default(30),
});
export type CreateExtensionToken = z.infer<typeof CreateExtensionTokenSchema>;

export const CreateExtensionTokenResponseSchema = z.object({
  token: z.string(),
  info: ExtensionTokenInfoSchema,
});
export type CreateExtensionTokenResponse = z.infer<typeof CreateExtensionTokenResponseSchema>;
