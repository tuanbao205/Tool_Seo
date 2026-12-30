import {
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import type {
  SyncAllSiteLinksResult,
  SyncSiteLinksResult,
} from '@seo/shared';
import type { Collection, Db } from 'mongodb';
import { ENV, type Env } from '../config/env';
import { MONGO } from '../db/mongo.module';
import { open } from '../llm/secret-box';
import { CatalogService } from './catalog.service';
import { toPlainText } from './html';
import { matchLinkTargets, type LinkTarget } from './match-link-targets';
import { allowedSiteHosts, normalizeTargets } from './sitemap-targets';

type WpSiteLinkItemDoc = {
  _id: string;
  siteId: string;
  siteOrigin: string;
  itemId: number;
  kind: 'post' | 'page' | 'product';
  title: string;
  url: string;
  summary?: string;
  syncedAt: string;
};

type WpSiteLiteDoc = {
  _id: string;
  name: string;
  siteUrl: string;
  role: 'main' | 'satellite';
  credUser?: string | null;
  credPasswordSealed?: string | null;
  linkCount?: number;
  linksSyncedAt?: string | null;
};

type RawWpEntry = {
  id?: unknown;
  link?: unknown;
  permalink?: unknown;
  name?: unknown;
  title?: { rendered?: unknown } | unknown;
  excerpt?: { rendered?: unknown } | unknown;
  description?: unknown;
};

const MAX_PAGES_PER_KIND = 10;
const PER_PAGE = 100;
const REQUEST_TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 10 * 60 * 1000;

export function normalizeOrigin(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

@Injectable()
export class SiteLinksService implements OnModuleInit {
  /** Seam for tests to inject a stub fetcher. */
  fetchImpl: typeof fetch = fetch;

  private readonly items: Collection<WpSiteLinkItemDoc>;
  private readonly sites: Collection<WpSiteLiteDoc>;
  private readonly cache = new Map<
    string,
    { loadedAt: number; items: WpSiteLinkItemDoc[] }
  >();
  private readonly inFlight = new Map<string, Promise<SyncSiteLinksResult>>();

  constructor(
    @Inject(MONGO) db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly catalog: CatalogService,
  ) {
    this.items = db.collection<WpSiteLinkItemDoc>('wp_site_link_items');
    this.sites = db.collection<WpSiteLiteDoc>('wp_sites');
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.items.createIndex({ siteId: 1 }),
      this.items.createIndex({ siteOrigin: 1 }),
    ]).catch(() => undefined);
  }

  isMainSiteUrl(siteUrl: string | null | undefined): boolean {
    const origin = normalizeOrigin(siteUrl);
    if (!origin) return true;
    const mainHosts = new Set(allowedSiteHosts(this.env.SITE_URL));
    return allowedSiteHosts(origin).some((h) => mainHosts.has(h));
  }

  mainCatalogStats(): { linkCount: number; linksSyncedAt: string | null } {
    const summary = this.catalog.summary();
    return {
      linkCount: summary.products + summary.posts + summary.pages,
      linksSyncedAt: summary.syncedAt,
    };
  }

  async syncSite(siteId: string): Promise<SyncSiteLinksResult> {
    const existing = this.inFlight.get(siteId);
    if (existing) return existing;

    const promise = this.runSyncSite(siteId).finally(() => {
      this.inFlight.delete(siteId);
    });
    this.inFlight.set(siteId, promise);
    return promise;
  }

  private async runSyncSite(siteId: string): Promise<SyncSiteLinksResult> {
    const site = await this.sites.findOne({ _id: siteId });
    if (!site) {
      throw new NotFoundException(`Không tìm thấy website ${siteId}`);
    }
    const siteOrigin = normalizeOrigin(site.siteUrl);
    if (!siteOrigin) {
      throw new Error(`Địa chỉ website không hợp lệ: ${site.siteUrl}`);
    }

    if (this.isMainSiteUrl(siteOrigin)) {
      const summary = this.catalog.summary();
      const syncedAt = summary.syncedAt ?? new Date().toISOString();
      const total = summary.posts + summary.pages + summary.products;
      await this.sites.updateOne(
        { _id: site._id },
        { $set: { linkCount: total, linksSyncedAt: syncedAt } },
      );
      return {
        siteId: site._id,
        siteName: site.name,
        siteUrl: siteOrigin,
        posts: summary.posts,
        pages: summary.pages,
        products: summary.products,
        total,
        syncedAt,
        usedMainCatalog: true,
      };
    }

    const authHeaders = this.buildAuthHeaders(site);
    const allowedHosts = allowedSiteHosts(siteOrigin);

    const [rawPosts, rawPages, rawProducts] = await Promise.all([
      this.fetchWpList(
        siteOrigin,
        '/wp-json/wp/v2/posts?_fields=id,link,title,excerpt',
        authHeaders,
        true,
      ),
      this.fetchWpList(
        siteOrigin,
        '/wp-json/wp/v2/pages?_fields=id,link,title,excerpt',
        authHeaders,
        false,
      ),
      this.fetchWpList(
        siteOrigin,
        '/wp-json/wc/store/v1/products',
        authHeaders,
        false,
      ),
    ]);

    const syncedAt = new Date().toISOString();
    const docs: WpSiteLinkItemDoc[] = [];
    const seenUrls = new Set<string>();

    const appendEntries = (
      entries: RawWpEntry[],
      kind: 'post' | 'page' | 'product',
    ): number => {
      let added = 0;
      for (const raw of entries) {
        const itemId = Number(raw.id);
        if (!Number.isInteger(itemId) || itemId <= 0) continue;
        const rawUrl =
          typeof raw.link === 'string'
            ? raw.link
            : typeof raw.permalink === 'string'
              ? raw.permalink
              : '';
        const [normalizedUrl] = normalizeTargets([rawUrl], allowedHosts);
        if (!normalizedUrl || seenUrls.has(normalizedUrl)) continue;

        const rawTitle =
          typeof raw.name === 'string'
            ? raw.name
            : typeof raw.title === 'object' &&
                raw.title !== null &&
                typeof (raw.title as { rendered?: unknown }).rendered ===
                  'string'
              ? (raw.title as { rendered: string }).rendered
              : '';
        const title = toPlainText(rawTitle).trim();
        if (!title) continue;

        const rawSummary =
          typeof raw.description === 'string'
            ? raw.description
            : typeof raw.excerpt === 'object' &&
                raw.excerpt !== null &&
                typeof (raw.excerpt as { rendered?: unknown }).rendered ===
                  'string'
              ? (raw.excerpt as { rendered: string }).rendered
              : '';
        const summary = toPlainText(rawSummary).trim().slice(0, 500);

        seenUrls.add(normalizedUrl);
        docs.push({
          _id: `${site._id}:${kind}:${itemId}`,
          siteId: site._id,
          siteOrigin,
          itemId,
          kind,
          title,
          url: normalizedUrl,
          ...(summary ? { summary } : {}),
          syncedAt,
        });
        added += 1;
      }
      return added;
    };

    const postsCount = appendEntries(rawPosts, 'post');
    const pagesCount = appendEntries(rawPages, 'page');
    const productsCount = appendEntries(rawProducts, 'product');

    await this.items.deleteMany({ siteId: site._id });
    if (docs.length > 0) {
      await this.items.insertMany(docs);
    }
    await this.sites.updateOne(
      { _id: site._id },
      { $set: { linkCount: docs.length, linksSyncedAt: syncedAt } },
    );
    this.cache.set(siteOrigin, { loadedAt: Date.now(), items: docs });

    return {
      siteId: site._id,
      siteName: site.name,
      siteUrl: siteOrigin,
      posts: postsCount,
      pages: pagesCount,
      products: productsCount,
      total: docs.length,
      syncedAt,
      usedMainCatalog: false,
    };
  }

  async syncAllSites(): Promise<SyncAllSiteLinksResult> {
    const allSites = await this.sites
      .find({})
      .sort({ role: 1, name: 1 })
      .toArray();
    const results: SyncSiteLinksResult[] = [];
    const errors: { siteId: string; siteName: string; message: string }[] = [];

    const concurrency = 3;
    let cursor = 0;
    const worker = async () => {
      while (cursor < allSites.length) {
        const site = allSites[cursor++];
        try {
          const res = await this.syncSite(site._id);
          results.push(res);
        } catch (err) {
          errors.push({
            siteId: site._id,
            siteName: site.name,
            message:
              err instanceof Error ? err.message : 'Không thể đồng bộ kho link',
          });
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, allSites.length) }, () =>
        worker(),
      ),
    );

    return {
      synced: results.length,
      failed: errors.length,
      results,
      errors,
    };
  }

  async removeSiteItems(siteId: string, siteUrl?: string): Promise<void> {
    await this.items.deleteMany({ siteId });
    const origin = normalizeOrigin(siteUrl);
    if (origin) this.cache.delete(origin);
    else this.cache.clear();
  }

  /**
   * Returns domain-isolated link targets for `siteUrl` (or `null` when `siteUrl`
   * is empty or refers to the main Hupuna site so the caller uses `CatalogService`).
   */
  async linkTargetsForSite(
    siteUrl: string | undefined,
    terms: string[],
  ): Promise<LinkTarget[] | null> {
    const origin = normalizeOrigin(siteUrl);
    if (!origin || this.isMainSiteUrl(origin)) {
      return null;
    }

    const docs = await this.loadItemsForOrigin(origin);
    if (docs.length === 0) return [];

    const allowedHosts = allowedSiteHosts(origin);
    const posts = docs
      .filter((d) => d.kind === 'post' || d.kind === 'page')
      .map((d) => ({
        id: d.itemId,
        title: d.title,
        url: d.url,
        type: d.kind,
        summary: d.summary,
      }));
    const products = docs
      .filter((d) => d.kind === 'product')
      .map((d) => ({
        id: d.itemId,
        name: d.title,
        url: d.url,
        description: d.summary,
      }));

    const seen = new Set<string>();
    return matchLinkTargets(posts, products, terms).flatMap((target) => {
      const [normalizedUrl] = normalizeTargets([target.url], allowedHosts);
      if (!normalizedUrl || seen.has(normalizedUrl)) return [];
      seen.add(normalizedUrl);
      return [{ ...target, url: normalizedUrl }];
    });
  }

  private async loadItemsForOrigin(
    origin: string,
  ): Promise<WpSiteLinkItemDoc[]> {
    const cached = this.cache.get(origin);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
      return cached.items;
    }

    const existing = await this.items.find({ siteOrigin: origin }).toArray();
    if (existing.length > 0) {
      this.cache.set(origin, { loadedAt: Date.now(), items: existing });
      return existing;
    }

    // Lazy first-time sync when site exists in wp_sites and hasn't been synced yet.
    const site = await this.sites.findOne({ siteUrl: origin });
    if (site && !site.linksSyncedAt) {
      try {
        await this.syncSite(site._id);
        return this.cache.get(origin)?.items ?? [];
      } catch {
        return [];
      }
    }
    return [];
  }

  private buildAuthHeaders(site: WpSiteLiteDoc): Record<string, string> | null {
    if (!site.credUser || !site.credPasswordSealed) return null;
    const plain = open(site.credPasswordSealed, this.env.API_KEY);
    if (!plain) return null;
    const token = Buffer.from(`${site.credUser}:${plain}`, 'utf8').toString(
      'base64',
    );
    return { Authorization: `Basic ${token}` };
  }

  private async fetchWpList(
    baseUrl: string,
    path: string,
    authHeaders: Record<string, string> | null,
    required: boolean,
  ): Promise<RawWpEntry[]> {
    const out: RawWpEntry[] = [];
    let totalPages = 1;
    let useAuth = false;

    for (let page = 1; page <= Math.min(totalPages, MAX_PAGES_PER_KIND); page++) {
      const url = new URL(path, baseUrl);
      url.searchParams.set('per_page', String(PER_PAGE));
      url.searchParams.set('page', String(page));

      let res: Response;
      try {
        res = await this.fetchImpl(url.toString(), {
          headers: useAuth && authHeaders ? authHeaders : {},
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (err) {
        if (required && page === 1) {
          throw new Error(
            `Không kết nối được ${baseUrl}: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
          );
        }
        break;
      }

      if (
        (res.status === 401 || res.status === 403) &&
        !useAuth &&
        authHeaders
      ) {
        useAuth = true;
        try {
          res = await this.fetchImpl(url.toString(), {
            headers: authHeaders,
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });
        } catch {
          if (required && page === 1) {
            throw new Error(`Không kết nối được ${baseUrl} sau khi xác thực.`);
          }
          break;
        }
      }

      if (!res.ok) {
        if (required && page === 1) {
          throw new Error(
            `Website ${baseUrl} trả HTTP ${res.status} khi đọc danh sách bài viết.`,
          );
        }
        break;
      }

      totalPages = Number(res.headers.get('x-wp-totalpages') ?? '1') || 1;
      let payload: unknown;
      try {
        payload = await res.json();
      } catch {
        break;
      }
      if (!Array.isArray(payload) || payload.length === 0) break;
      out.push(...(payload as RawWpEntry[]));
      if (payload.length < PER_PAGE) break;
    }

    return out;
  }
}
