import { z } from "zod";

export const WpSiteRoleSchema = z.enum(["main", "satellite"]);
export type WpSiteRole = z.infer<typeof WpSiteRoleSchema>;

export const WpPostStatusSchema = z.enum([
  "draft",
  "publish",
  "pending",
  "private",
  "future",
  "trash",
  "deleted",
]);
export type WpPostStatus = z.infer<typeof WpPostStatusSchema>;

export const WpSiteSchema = z.object({
  id: z.string(),
  name: z.string(),
  siteUrl: z.string(),
  role: WpSiteRoleSchema,
  topic: z.string().default(""),
  note: z.string().default(""),
  pluginVersion: z.string().nullable().default(null),
  rankMath: z.boolean().nullable().default(null),
  forceDraft: z.boolean().nullable().default(null),
  defaultCategory: z.number().int().min(0).nullable().default(null),
  lastCheckedAt: z.string().nullable().default(null),
  hasSharedCred: z.boolean().default(false),
  sharedUser: z.string().nullable().default(null),
  publishedCount: z.number().int().min(0).default(0),
  linkCount: z.number().int().min(0).default(0),
  linksSyncedAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type WpSite = z.infer<typeof WpSiteSchema>;

export const CreateWpSiteSchema = z.object({
  name: z.string().trim().min(1, "Hãy nhập tên website").max(120),
  siteUrl: z.string().trim().min(4, "Hãy nhập địa chỉ website").max(300),
  role: WpSiteRoleSchema.default("satellite"),
  topic: z.string().trim().max(200).default(""),
  note: z.string().trim().max(500).default(""),
});
export type CreateWpSite = z.infer<typeof CreateWpSiteSchema>;

export const UpdateWpSiteSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  siteUrl: z.string().trim().min(4).max(300).optional(),
  role: WpSiteRoleSchema.optional(),
  topic: z.string().trim().max(200).optional(),
  note: z.string().trim().max(500).optional(),
  pluginVersion: z.string().max(40).nullable().optional(),
  rankMath: z.boolean().nullable().optional(),
  forceDraft: z.boolean().nullable().optional(),
  defaultCategory: z.number().int().min(0).nullable().optional(),
  lastCheckedAt: z.string().nullable().optional(),
});
export type UpdateWpSite = z.infer<typeof UpdateWpSiteSchema>;

export const WpPublishRecordSchema = z.object({
  id: z.string(),
  siteId: z.string(),
  siteName: z.string(),
  siteUrl: z.string(),
  siteRole: WpSiteRoleSchema,
  articleId: z.number().int().positive(),
  articleTitle: z.string(),
  focusKeyword: z.string().default(""),
  slug: z.string().default(""),
  wpPostId: z.number().int().positive(),
  wpStatus: WpPostStatusSchema,
  categoryId: z.number().int().min(0).nullable().default(null),
  categoryName: z.string().default(""),
  editUrl: z.string(),
  liveUrl: z.string().default(""),
  pushedBy: z.string().default(""),
  pushedAt: z.string(),
  updatedAt: z.string(),
  wpPublishedAt: z.string().nullable().default(null),
  lastSyncedAt: z.string().nullable().default(null),
  rankMathScore: z.number().int().min(0).max(100).nullable().default(null),
});
export type WpPublishRecord = z.infer<typeof WpPublishRecordSchema>;

export const RecordWpPublishSchema = z.object({
  siteId: z.string().min(1),
  articleId: z.number().int().positive(),
  articleTitle: z.string().trim().min(1).max(300),
  focusKeyword: z.string().trim().max(200).default(""),
  slug: z.string().trim().max(200).default(""),
  wpPostId: z.number().int().positive(),
  wpStatus: WpPostStatusSchema.default("draft"),
  categoryId: z.number().int().min(0).nullable().default(null),
  categoryName: z.string().trim().max(120).default(""),
  editUrl: z.string().trim().min(1).max(500),
  liveUrl: z.string().trim().max(500).default(""),
  wpPublishedAt: z.string().nullable().optional(),
  rankMathScore: z.number().int().min(0).max(100).nullable().optional(),
});
export type RecordWpPublish = z.infer<typeof RecordWpPublishSchema>;

export const SyncWpPublishStatusSchema = z.object({
  updates: z
    .array(
      z.object({
        id: z.string().min(1),
        wpStatus: WpPostStatusSchema,
        liveUrl: z.string().max(500).optional(),
        wpPublishedAt: z.string().nullable().optional(),
        articleTitle: z.string().trim().max(300).optional(),
        slug: z.string().trim().max(200).optional(),
        focusKeyword: z.string().trim().max(200).optional(),
        rankMathScore: z.number().int().min(0).max(100).nullable().optional(),
      }),
    )
    .min(1)
    .max(100),
});
export type SyncWpPublishStatus = z.infer<typeof SyncWpPublishStatusSchema>;

export const WpPublishPageSchema = z.object({
  items: z.array(WpPublishRecordSchema),
  total: z.number().int().min(0),
  limit: z.number().int().positive(),
  offset: z.number().int().min(0),
  counts: z.object({
    total: z.number().int().min(0),
    draft: z.number().int().min(0),
    publish: z.number().int().min(0),
    other: z.number().int().min(0),
  }),
});
export type WpPublishPage = z.infer<typeof WpPublishPageSchema>;

export const WpPublishMatchesSchema = z.object({
  byArticle: z.array(WpPublishRecordSchema),
  byKeyword: z.array(WpPublishRecordSchema),
  assignedSiteId: z.string().nullable().default(null),
  campaignId: z.string().nullable().default(null),
});
export type WpPublishMatches = z.infer<typeof WpPublishMatchesSchema>;

export const CheckWpKeywordsSchema = z.object({
  keywords: z.array(z.string().trim().min(1).max(200)).min(1).max(30),
});
export type CheckWpKeywords = z.infer<typeof CheckWpKeywordsSchema>;

export const CheckWpKeywordsResponseSchema = z.object({
  matches: z.record(z.string(), z.array(WpPublishRecordSchema)),
});
export type CheckWpKeywordsResponse = z.infer<typeof CheckWpKeywordsResponseSchema>;

export const WpCampaignPageTypeSchema = z.enum(["blog", "product"]);
export type WpCampaignPageType = z.infer<typeof WpCampaignPageTypeSchema>;

export const WpCampaignIntentSchema = z.enum([
  "informational",
  "commercial",
  "transactional",
  "navigational",
]);
export type WpCampaignIntent = z.infer<typeof WpCampaignIntentSchema>;

export const WpCampaignToneSchema = z.enum([
  "tu_van",
  "chuyen_gia",
  "than_thien",
  "thuyet_phuc",
]);
export type WpCampaignTone = z.infer<typeof WpCampaignToneSchema>;

export const WpCampaignSourceSchema = z.enum(["google", "ai", "manual"]);
export type WpCampaignSource = z.infer<typeof WpCampaignSourceSchema>;

export const WpCampaignItemSchema = z.object({
  id: z.string().min(1).max(60),
  keyword: z.string().trim().min(1).max(200),
  angle: z.string().trim().max(300).default(""),
  pageType: WpCampaignPageTypeSchema.default("blog"),
  intent: WpCampaignIntentSchema.default("informational"),
  source: WpCampaignSourceSchema.default("manual"),
  targetSiteId: z.string().nullable().default(null),
  articleId: z.number().int().positive().nullable().default(null),
  wpPublishId: z.string().nullable().default(null),
});
export type WpCampaignItem = z.infer<typeof WpCampaignItemSchema>;

export const WpCampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  mainKeyword: z.string(),
  groupId: z.number().int().min(0).default(0),
  targetWords: z.number().int().min(500).max(4000).default(1200),
  tone: WpCampaignToneSchema.default("tu_van"),
  facts: z.string().default(""),
  items: z.array(WpCampaignItemSchema),
  createdBy: z.string().default(""),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type WpCampaign = z.infer<typeof WpCampaignSchema>;

export const CreateWpCampaignSchema = z.object({
  name: z.string().trim().min(1, "Hãy nhập tên chiến dịch").max(160),
  mainKeyword: z.string().trim().min(1, "Hãy nhập từ khóa chính").max(200),
  groupId: z.number().int().min(0).default(0),
  targetWords: z.number().int().min(500).max(4000).default(1200),
  tone: WpCampaignToneSchema.default("tu_van"),
  facts: z.string().trim().max(2000).default(""),
  items: z.array(WpCampaignItemSchema).min(1, "Chiến dịch cần ít nhất 1 từ khóa phụ").max(15),
});
export type CreateWpCampaign = z.infer<typeof CreateWpCampaignSchema>;

export const UpdateWpCampaignSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  items: z.array(WpCampaignItemSchema).min(1).max(15).optional(),
});
export type UpdateWpCampaign = z.infer<typeof UpdateWpCampaignSchema>;

export const WpCampaignPageSchema = z.object({
  items: z.array(WpCampaignSchema),
  total: z.number().int().min(0),
  limit: z.number().int().positive(),
  offset: z.number().int().min(0),
});
export type WpCampaignPage = z.infer<typeof WpCampaignPageSchema>;

export const SubKeywordSuggestionSchema = z.object({
  keyword: z.string().min(1),
  angle: z.string().default(""),
  pageType: WpCampaignPageTypeSchema.default("blog"),
  intent: WpCampaignIntentSchema.default("informational"),
  source: z.enum(["google", "ai"]).default("google"),
});
export type SubKeywordSuggestion = z.infer<typeof SubKeywordSuggestionSchema>;

export const SuggestSubKeywordsResponseSchema = z.object({
  mainKeyword: z.string(),
  googleCount: z.number().int().min(0),
  aiUsed: z.boolean().default(true),
  aiWarning: z.string().nullable().default(null),
  items: z.array(SubKeywordSuggestionSchema),
});
export type SuggestSubKeywordsResponse = z.infer<typeof SuggestSubKeywordsResponseSchema>;

export const WpSiteCredentialSchema = z.object({
  siteUrl: z.string().trim().min(4).max(300),
  user: z.string().trim().min(1).max(160),
  password: z.string().trim().min(1).max(160),
});
export type WpSiteCredential = z.infer<typeof WpSiteCredentialSchema>;

export const SaveWpSiteCredentialsSchema = z.object({
  items: z.array(WpSiteCredentialSchema).min(1).max(50),
});

export const SyncSiteLinksResultSchema = z.object({
  siteId: z.string(),
  siteName: z.string(),
  siteUrl: z.string(),
  posts: z.number().int().min(0),
  pages: z.number().int().min(0),
  products: z.number().int().min(0),
  total: z.number().int().min(0),
  syncedAt: z.string(),
  usedMainCatalog: z.boolean().default(false),
});
export type SyncSiteLinksResult = z.infer<typeof SyncSiteLinksResultSchema>;

export const SyncAllSiteLinksResultSchema = z.object({
  synced: z.number().int().min(0),
  failed: z.number().int().min(0),
  results: z.array(SyncSiteLinksResultSchema),
  errors: z.array(z.object({ siteId: z.string(), siteName: z.string(), message: z.string() })),
});
export type SyncAllSiteLinksResult = z.infer<typeof SyncAllSiteLinksResultSchema>;
export type SaveWpSiteCredentials = z.infer<typeof SaveWpSiteCredentialsSchema>;

export const WpSiteCredentialsResponseSchema = z.object({
  items: z.array(WpSiteCredentialSchema),
});
export type WpSiteCredentialsResponse = z.infer<typeof WpSiteCredentialsResponseSchema>;
