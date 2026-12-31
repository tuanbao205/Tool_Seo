import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import {
  CheckWpKeywordsResponseSchema,
  WpCampaignPageSchema,
  WpCampaignSchema,
  WpPublishMatchesSchema,
  WpPublishPageSchema,
  WpPublishRecordSchema,
  WpSiteCredentialsResponseSchema,
  WpSiteSchema,
  type CheckWpKeywords,
  type CheckWpKeywordsResponse,
  type CreateWpCampaign,
  type CreateWpSite,
  type RecordWpPublish,
  type SaveWpSiteCredentials,
  type SyncWpPublishStatus,
  type UpdateWpCampaign,
  type UpdateWpSite,
  type WpCampaign,
  type WpCampaignPage,
  type WpPostStatus,
  type WpPublishMatches,
  type WpPublishPage,
  type WpPublishRecord,
  type WpSite,
  type WpSiteCredentialsResponse,
} from '@seo/shared';
import { randomUUID } from 'node:crypto';
import type { Collection, Db, Filter } from 'mongodb';
import { ENV, type Env } from '../../core/config/env';
import { SiteLinksService } from '../../core/catalog/site-links.service';
import { MONGO } from '../../core/db/mongo.module';
import { open, seal } from '../../core/llm/secret-box';

type WpSiteDoc = {
  _id: string;
  credUser?: string | null;
  credPasswordSealed?: string | null;
  linkCount?: number;
  linksSyncedAt?: string | null;
} & Omit<
  WpSite,
  'id' | 'publishedCount' | 'hasSharedCred' | 'sharedUser' | 'linkCount' | 'linksSyncedAt'
>;
type WpPublishDoc = {
  _id: string;
  focusKeywordNorm: string;
} & Omit<WpPublishRecord, 'id'>;
type WpCampaignDoc = { _id: string } & Omit<WpCampaign, 'id'>;

/** Strips paths, `/wp-admin`, and trailing slashes into a clean HTTPS origin. */
export function normalizeWpOrigin(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new BadRequestException('Hãy nhập địa chỉ website WordPress.');
  }
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new BadRequestException('Địa chỉ website WordPress không hợp lệ.');
  }
  if (url.protocol !== 'https:') {
    throw new BadRequestException(
      'Website WordPress phải dùng HTTPS để kết nối bằng Mật khẩu ứng dụng.',
    );
  }
  return url.origin.toLowerCase();
}

export function normalizeKeywordKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toSiteDto(
  doc: WpSiteDoc,
  publishedCount = 0,
  overrideLinks?: { linkCount: number; linksSyncedAt: string | null },
): WpSite {
  const { _id, credUser, credPasswordSealed, linkCount, linksSyncedAt, ...rest } = doc;
  return WpSiteSchema.parse({
    id: _id,
    ...rest,
    hasSharedCred: Boolean(credUser && credPasswordSealed),
    sharedUser: credUser ?? null,
    publishedCount,
    linkCount: overrideLinks ? overrideLinks.linkCount : (linkCount ?? 0),
    linksSyncedAt: overrideLinks ? overrideLinks.linksSyncedAt : (linksSyncedAt ?? null),
  });
}

function toPublishDto(doc: WpPublishDoc): WpPublishRecord {
  const { _id, focusKeywordNorm: _norm, ...rest } = doc;
  void _norm;
  return WpPublishRecordSchema.parse({ id: _id, ...rest });
}

function toCampaignDto(doc: WpCampaignDoc): WpCampaign {
  const { _id, ...rest } = doc;
  return WpCampaignSchema.parse({ id: _id, ...rest });
}

@Injectable()
export class WordpressService implements OnModuleInit {
  private readonly sites: Collection<WpSiteDoc>;
  private readonly publishes: Collection<WpPublishDoc>;
  private readonly campaigns: Collection<WpCampaignDoc>;
  private readonly writerArticles: Collection<{ _id: number; campaign_only?: boolean }>;

  constructor(
    @Inject(MONGO) db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly siteLinks: SiteLinksService,
  ) {
    this.sites = db.collection<WpSiteDoc>('wp_sites');
    this.publishes = db.collection<WpPublishDoc>('wp_publishes');
    this.campaigns = db.collection<WpCampaignDoc>('wp_campaigns');
    this.writerArticles = db.collection<{ _id: number; campaign_only?: boolean }>(
      'writer_articles',
    );
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.sites.createIndex({ siteUrl: 1 }, { unique: true }),
      this.sites.createIndex({ role: 1, name: 1 }),
      this.publishes.createIndex({ updatedAt: -1 }),
      this.publishes.createIndex({ siteId: 1, updatedAt: -1 }),
      this.publishes.createIndex({ articleId: 1, updatedAt: -1 }),
      this.publishes.createIndex({ focusKeywordNorm: 1 }),
      this.publishes.createIndex({ siteId: 1, wpPostId: 1 }, { unique: true }),
      this.campaigns.createIndex({ updatedAt: -1 }),
      this.campaigns.createIndex({ 'items.articleId': 1 }),
    ]).catch(() => undefined);
  }

  async listSites(): Promise<WpSite[]> {
    const [docs, counts] = await Promise.all([
      this.sites.find({}).sort({ role: 1, name: 1 }).toArray(),
      this.publishes
        .aggregate<{ _id: string; count: number }>([
          { $group: { _id: '$siteId', count: { $sum: 1 } } },
        ])
        .toArray(),
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    const mainStats = this.siteLinks.mainCatalogStats();
    return docs.map((doc) =>
      toSiteDto(
        doc,
        countMap.get(doc._id) ?? 0,
        this.siteLinks.isMainSiteUrl(doc.siteUrl) ? mainStats : undefined,
      ),
    );
  }

  async getSite(id: string): Promise<WpSite> {
    const [doc, count] = await Promise.all([
      this.sites.findOne({ _id: id }),
      this.publishes.countDocuments({ siteId: id }),
    ]);
    if (!doc) {
      throw new NotFoundException(`Không tìm thấy website ${id}`);
    }
    const mainStats = this.siteLinks.isMainSiteUrl(doc.siteUrl)
      ? this.siteLinks.mainCatalogStats()
      : undefined;
    return toSiteDto(doc, count, mainStats);
  }

  async createSite(body: CreateWpSite): Promise<WpSite> {
    const siteUrl = normalizeWpOrigin(body.siteUrl);
    const existing = await this.sites.findOne({ siteUrl });
    if (existing) {
      throw new ConflictException(
        `Website ${siteUrl} đã có trong danh sách (${existing.name}).`,
      );
    }
    const now = new Date().toISOString();
    const doc: WpSiteDoc = {
      _id: `wps_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      name: body.name,
      siteUrl,
      role: body.role,
      topic: body.topic,
      note: body.note,
      pluginVersion: null,
      rankMath: null,
      forceDraft: null,
      defaultCategory: null,
      lastCheckedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.sites.insertOne(doc);
    return toSiteDto(doc, 0);
  }

  async updateSite(id: string, body: UpdateWpSite): Promise<WpSite> {
    const existing = await this.sites.findOne({ _id: id });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy website ${id}`);
    }
    const nextUrl =
      body.siteUrl !== undefined
        ? normalizeWpOrigin(body.siteUrl)
        : existing.siteUrl;
    if (nextUrl !== existing.siteUrl) {
      const clash = await this.sites.findOne({
        siteUrl: nextUrl,
        _id: { $ne: id },
      });
      if (clash) {
        throw new ConflictException(
          `Địa chỉ ${nextUrl} đã được dùng cho website "${clash.name}".`,
        );
      }
    }

    const now = new Date().toISOString();
    const patch: Partial<WpSiteDoc> = { updatedAt: now };
    if (body.name !== undefined) patch.name = body.name;
    if (body.siteUrl !== undefined) patch.siteUrl = nextUrl;
    if (body.role !== undefined) patch.role = body.role;
    if (body.topic !== undefined) patch.topic = body.topic;
    if (body.note !== undefined) patch.note = body.note;
    if (body.pluginVersion !== undefined)
      patch.pluginVersion = body.pluginVersion;
    if (body.rankMath !== undefined) patch.rankMath = body.rankMath;
    if (body.forceDraft !== undefined) patch.forceDraft = body.forceDraft;
    if (body.defaultCategory !== undefined)
      patch.defaultCategory = body.defaultCategory;
    if (body.lastCheckedAt !== undefined)
      patch.lastCheckedAt = body.lastCheckedAt;

    await this.sites.updateOne({ _id: id }, { $set: patch });

    if (
      body.name !== undefined ||
      body.siteUrl !== undefined ||
      body.role !== undefined
    ) {
      await this.publishes.updateMany(
        { siteId: id },
        {
          $set: {
            siteName: patch.name ?? existing.name,
            siteUrl: patch.siteUrl ?? existing.siteUrl,
            siteRole: patch.role ?? existing.role,
          },
        },
      );
    }

    const [updated, count] = await Promise.all([
      this.sites.findOne({ _id: id }),
      this.publishes.countDocuments({ siteId: id }),
    ]);
    if (!updated) throw new NotFoundException(`Không tìm thấy website ${id}`);
    return toSiteDto(updated, count);
  }

  async removeSite(id: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.sites.findOne({ _id: id });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy website ${id}`);
    }
    await this.sites.deleteOne({ _id: id });
    await this.siteLinks.removeSiteItems(id, existing.siteUrl);
    return { deleted: true, id };
  }

  async listSiteCredentials(): Promise<WpSiteCredentialsResponse> {
    const docs = await this.sites
      .find({
        credUser: { $type: 'string', $ne: '' },
        credPasswordSealed: { $type: 'string', $ne: '' },
      })
      .toArray();
    const items = [];
    for (const doc of docs) {
      if (!doc.credUser || !doc.credPasswordSealed) continue;
      const password = open(doc.credPasswordSealed, this.env.API_KEY);
      if (!password) continue;
      items.push({
        siteUrl: doc.siteUrl,
        user: doc.credUser,
        password,
      });
    }
    return WpSiteCredentialsResponseSchema.parse({ items });
  }

  async saveSiteCredentials(
    body: SaveWpSiteCredentials,
  ): Promise<{ saved: number }> {
    const now = new Date().toISOString();
    let saved = 0;
    for (const item of body.items) {
      const origin = normalizeWpOrigin(item.siteUrl);
      const sealed = seal(item.password.trim(), this.env.API_KEY);
      const res = await this.sites.updateOne(
        { siteUrl: origin },
        {
          $set: {
            credUser: item.user.trim(),
            credPasswordSealed: sealed,
            updatedAt: now,
          },
        },
      );
      if (res.matchedCount > 0) saved += 1;
    }
    return { saved };
  }

  async removeSiteCredential(siteUrl: string): Promise<{ removed: boolean }> {
    const origin = normalizeWpOrigin(siteUrl);
    const res = await this.sites.updateOne(
      { siteUrl: origin },
      {
        $set: {
          credUser: null,
          credPasswordSealed: null,
          updatedAt: new Date().toISOString(),
        },
      },
    );
    return { removed: res.matchedCount > 0 };
  }

  async listPublishes(params: {
    limit: number;
    offset: number;
    siteId?: string;
    status?: WpPostStatus;
    q?: string;
    articleId?: number;
  }): Promise<WpPublishPage> {
    const baseFilter: Filter<WpPublishDoc> = {};
    if (params.siteId) baseFilter.siteId = params.siteId;
    if (params.articleId) baseFilter.articleId = params.articleId;
    const trimmed = params.q?.trim();
    if (trimmed) {
      const rx = { $regex: escapeRegex(trimmed), $options: 'i' };
      baseFilter.$or = [
        { articleTitle: rx },
        { focusKeyword: rx },
        { slug: rx },
        { siteName: rx },
        { siteUrl: rx },
      ];
    }

    const filter: Filter<WpPublishDoc> = { ...baseFilter };
    if (params.status) filter.wpStatus = params.status;

    const [docs, total, grouped] = await Promise.all([
      this.publishes
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip(params.offset)
        .limit(params.limit)
        .toArray(),
      this.publishes.countDocuments(filter),
      this.publishes
        .aggregate<{ _id: string; count: number }>([
          { $match: baseFilter },
          { $group: { _id: '$wpStatus', count: { $sum: 1 } } },
        ])
        .toArray(),
    ]);

    let allTotal = 0;
    let draft = 0;
    let publish = 0;
    let other = 0;
    for (const row of grouped) {
      allTotal += row.count;
      if (row._id === 'draft') draft += row.count;
      else if (row._id === 'publish') publish += row.count;
      else other += row.count;
    }

    return WpPublishPageSchema.parse({
      items: docs.map(toPublishDto),
      total,
      limit: params.limit,
      offset: params.offset,
      counts: { total: allTotal, draft, publish, other },
    });
  }

  async checkArticleMatches(
    articleId: number,
    keyword?: string,
  ): Promise<WpPublishMatches> {
    const norm = keyword ? normalizeKeywordKey(keyword) : '';
    const [byArticleDocs, byKeywordDocs, campaignDoc] = await Promise.all([
      this.publishes.find({ articleId }).sort({ updatedAt: -1 }).toArray(),
      norm
        ? this.publishes
            .find({
              focusKeywordNorm: norm,
              articleId: { $ne: articleId },
              wpStatus: { $nin: ['trash', 'deleted'] },
            })
            .sort({ updatedAt: -1 })
            .limit(20)
            .toArray()
        : Promise.resolve([] as WpPublishDoc[]),
      this.campaigns
        .find({ 'items.articleId': articleId })
        .sort({ updatedAt: -1 })
        .limit(1)
        .next(),
    ]);
    const matchedItem = campaignDoc?.items.find(
      (item) => item.articleId === articleId,
    );
    return WpPublishMatchesSchema.parse({
      byArticle: byArticleDocs.map(toPublishDto),
      byKeyword: byKeywordDocs.map(toPublishDto),
      assignedSiteId: matchedItem?.targetSiteId ?? null,
      campaignId: campaignDoc?._id ?? null,
    });
  }

  async checkKeywords(body: CheckWpKeywords): Promise<CheckWpKeywordsResponse> {
    const pairs = body.keywords.map((kw) => ({
      raw: kw,
      norm: normalizeKeywordKey(kw),
    }));
    const norms = [...new Set(pairs.map((p) => p.norm).filter(Boolean))];
    const docs = norms.length
      ? await this.publishes
          .find({
            focusKeywordNorm: { $in: norms },
            wpStatus: { $nin: ['trash', 'deleted'] },
          })
          .sort({ updatedAt: -1 })
          .toArray()
      : [];
    const byNorm = new Map<string, WpPublishRecord[]>();
    for (const doc of docs) {
      const list = byNorm.get(doc.focusKeywordNorm) ?? [];
      list.push(toPublishDto(doc));
      byNorm.set(doc.focusKeywordNorm, list);
    }
    const matches: Record<string, WpPublishRecord[]> = {};
    for (const { raw, norm } of pairs) {
      matches[raw] = byNorm.get(norm) ?? [];
    }
    return CheckWpKeywordsResponseSchema.parse({ matches });
  }

  async recordPublish(
    body: RecordWpPublish,
    user: string,
  ): Promise<WpPublishRecord> {
    const site = await this.sites.findOne({ _id: body.siteId });
    if (!site) {
      throw new NotFoundException(`Không tìm thấy website ${body.siteId}`);
    }
    const now = new Date().toISOString();
    const norm = normalizeKeywordKey(body.focusKeyword);
    const existing = await this.publishes.findOne({
      siteId: site._id,
      wpPostId: body.wpPostId,
    });

    if (existing) {
      const nextPublishedAt =
        body.wpPublishedAt !== undefined
          ? body.wpPublishedAt
          : body.wpStatus === 'publish'
            ? existing.wpPublishedAt ?? now
            : existing.wpPublishedAt;
      await this.publishes.updateOne(
        { _id: existing._id },
        {
          $set: {
            siteName: site.name,
            siteUrl: site.siteUrl,
            siteRole: site.role,
            articleId: body.articleId,
            articleTitle: body.articleTitle,
            focusKeyword: body.focusKeyword,
            focusKeywordNorm: norm,
            slug: body.slug,
            wpStatus: body.wpStatus,
            categoryId: body.categoryId,
            categoryName: body.categoryName,
            editUrl: body.editUrl,
            liveUrl: body.liveUrl || existing.liveUrl,
            pushedBy: user || existing.pushedBy,
            updatedAt: now,
            wpPublishedAt: nextPublishedAt,
            lastSyncedAt: now,
            ...(body.rankMathScore !== undefined
              ? { rankMathScore: body.rankMathScore }
              : {}),
          },
        },
      );
      const updated = await this.publishes.findOne({ _id: existing._id });
      if (!updated) throw new NotFoundException('Không cập nhật được bản ghi');
      return toPublishDto(updated);
    }

    const doc: WpPublishDoc = {
      _id: `wpp_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      siteId: site._id,
      siteName: site.name,
      siteUrl: site.siteUrl,
      siteRole: site.role,
      articleId: body.articleId,
      articleTitle: body.articleTitle,
      focusKeyword: body.focusKeyword,
      focusKeywordNorm: norm,
      slug: body.slug,
      wpPostId: body.wpPostId,
      wpStatus: body.wpStatus,
      categoryId: body.categoryId,
      categoryName: body.categoryName,
      editUrl: body.editUrl,
      liveUrl: body.liveUrl,
      pushedBy: user,
      pushedAt: now,
      updatedAt: now,
      wpPublishedAt:
        body.wpPublishedAt ?? (body.wpStatus === 'publish' ? now : null),
      lastSyncedAt: now,
      rankMathScore: body.rankMathScore ?? null,
    };
    await this.publishes.insertOne(doc);
    return toPublishDto(doc);
  }

  async syncPublishStatuses(
    body: SyncWpPublishStatus,
  ): Promise<{ updated: number; items: WpPublishRecord[] }> {
    const now = new Date().toISOString();
    const ids: string[] = [];
    for (const item of body.updates) {
      const setFields: Partial<WpPublishDoc> = {
        wpStatus: item.wpStatus,
        lastSyncedAt: now,
      };
      if (item.liveUrl !== undefined) setFields.liveUrl = item.liveUrl;
      if (item.wpPublishedAt !== undefined)
        setFields.wpPublishedAt = item.wpPublishedAt;
      if (item.articleTitle) setFields.articleTitle = item.articleTitle;
      if (item.slug !== undefined) setFields.slug = item.slug;
      if (item.focusKeyword !== undefined) {
        setFields.focusKeyword = item.focusKeyword;
        setFields.focusKeywordNorm = normalizeKeywordKey(item.focusKeyword);
      }
      if (item.rankMathScore !== undefined)
        setFields.rankMathScore = item.rankMathScore;

      const res = await this.publishes.updateOne(
        { _id: item.id },
        { $set: setFields },
      );
      if (res.matchedCount > 0) ids.push(item.id);
    }
    const refreshed = ids.length
      ? await this.publishes.find({ _id: { $in: ids } }).toArray()
      : [];
    return { updated: ids.length, items: refreshed.map(toPublishDto) };
  }

  async removePublish(id: string): Promise<{ deleted: true; id: string }> {
    const res = await this.publishes.deleteOne({ _id: id });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Không tìm thấy bản ghi đẩy bài ${id}`);
    }
    return { deleted: true, id };
  }

  async listCampaigns(params: {
    limit: number;
    offset: number;
    q?: string;
  }): Promise<WpCampaignPage> {
    const filter: Filter<WpCampaignDoc> = {};
    const trimmed = params.q?.trim();
    if (trimmed) {
      const rx = { $regex: escapeRegex(trimmed), $options: 'i' };
      filter.$or = [
        { name: rx },
        { mainKeyword: rx },
        { 'items.keyword': rx },
      ];
    }
    const [docs, total] = await Promise.all([
      this.campaigns
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip(params.offset)
        .limit(params.limit)
        .toArray(),
      this.campaigns.countDocuments(filter),
    ]);
    return WpCampaignPageSchema.parse({
      items: docs.map(toCampaignDto),
      total,
      limit: params.limit,
      offset: params.offset,
    });
  }

  async getCampaign(id: string): Promise<WpCampaign> {
    const doc = await this.campaigns.findOne({ _id: id });
    if (!doc) {
      throw new NotFoundException(`Không tìm thấy chiến dịch ${id}`);
    }
    return toCampaignDto(doc);
  }

  async createCampaign(
    body: CreateWpCampaign,
    user: string,
  ): Promise<WpCampaign> {
    const now = new Date().toISOString();
    const doc: WpCampaignDoc = {
      _id: `wpc_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      name: body.name,
      mainKeyword: body.mainKeyword,
      groupId: body.groupId,
      targetWords: body.targetWords,
      tone: body.tone,
      facts: body.facts,
      items: body.items,
      createdBy: user,
      createdAt: now,
      updatedAt: now,
    };
    await this.campaigns.insertOne(doc);
    const articleIds = body.items
      .map((i) => i.articleId)
      .filter((id): id is number => typeof id === 'number' && id > 0);
    if (articleIds.length > 0) {
      await this.writerArticles
        .updateMany(
          { _id: { $in: articleIds } },
          { $set: { campaign_only: true } },
        )
        .catch(() => undefined);
    }
    return toCampaignDto(doc);
  }

  async updateCampaign(id: string, body: UpdateWpCampaign): Promise<WpCampaign> {
    const existing = await this.campaigns.findOne({ _id: id });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy chiến dịch ${id}`);
    }
    const patch: Partial<WpCampaignDoc> = {
      updatedAt: new Date().toISOString(),
    };
    if (body.name !== undefined) patch.name = body.name;
    if (body.items !== undefined) patch.items = body.items;
    await this.campaigns.updateOne({ _id: id }, { $set: patch });
    const updated = await this.campaigns.findOne({ _id: id });
    if (!updated) throw new NotFoundException(`Không tìm thấy chiến dịch ${id}`);
    return toCampaignDto(updated);
  }

  async removeCampaign(id: string): Promise<{ deleted: true; id: string }> {
    const res = await this.campaigns.deleteOne({ _id: id });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Không tìm thấy chiến dịch ${id}`);
    }
    return { deleted: true, id };
  }
}
