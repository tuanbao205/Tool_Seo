// Direct WordPress REST API helpers for listing, reading, quick-editing, and trashing posts per site.
import type { WpPostStatus } from "@seo/shared";
import { z } from "zod";
import type { WebsiteLogin } from "@/app/writing/[id]/_utils/publish/website-login";
import { parseRankMathScore } from "./wp-sites";

const WpRawPostSchema = z.object({
  id: z.number().int().positive(),
  status: z.string(),
  slug: z.string().default(""),
  link: z.string().default(""),
  date_gmt: z.string().optional(),
  modified_gmt: z.string().optional(),
  title: z.union([
    z.object({ rendered: z.string().optional(), raw: z.string().optional() }),
    z.string(),
  ]).optional(),
  categories: z.array(z.number().int()).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

const WpCategorySchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  count: z.number().int().min(0).optional(),
});

export type WpLivePost = {
  id: number;
  title: string;
  slug: string;
  status: WpPostStatus;
  link: string;
  editUrl: string;
  modifiedAt: string | null;
  publishedAt: string | null;
  categories: number[];
  rankMathTitle: string;
  rankMathDescription: string;
  rankMathFocusKeyword: string;
  rankMathScore: number | null;
  /** True when WP REST response included the rank_math_seo_score meta key (Bridge >= 1.2.0). */
  hasScoreMetaField: boolean;
};

export type WpSitePostsPage = {
  items: WpLivePost[];
  total: number;
  totalPages: number;
};

export type WpCategoryOption = {
  id: number;
  name: string;
  count: number;
};

export type WpQuickEditInput = {
  title: string;
  slug: string;
  status: Exclude<WpPostStatus, "deleted">;
  categories?: number[];
  rankMathTitle?: string;
  rankMathDescription?: string;
  rankMathFocusKeyword?: string;
};

const POST_FIELDS = "id,status,slug,link,date_gmt,modified_gmt,title,categories,meta";

function basicAuth(login: WebsiteLogin): string {
  const bytes = new TextEncoder().encode(`${login.user}:${login.password}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

function normalizeStatus(raw: string): WpPostStatus {
  if (
    raw === "draft" ||
    raw === "publish" ||
    raw === "pending" ||
    raw === "private" ||
    raw === "future" ||
    raw === "trash"
  ) {
    return raw;
  }
  return "draft";
}

function decodeEntities(text: string): string {
  if (typeof document === "undefined") return text;
  const el = document.createElement("textarea");
  el.innerHTML = text;
  return el.value;
}

function metaString(meta: Record<string, unknown> | undefined, key: string): string {
  const value = meta?.[key];
  return typeof value === "string" ? value : "";
}

function toWpLivePost(siteUrl: string, raw: z.infer<typeof WpRawPostSchema>): WpLivePost {
  const status = normalizeStatus(raw.status);
  const titleText =
    typeof raw.title === "string"
      ? raw.title
      : raw.title?.raw || (raw.title?.rendered ? decodeEntities(raw.title.rendered) : "");
  const editUrl = new URL(`/wp-admin/post.php?post=${raw.id}&action=edit`, siteUrl).toString();
  const hasScoreMetaField = Boolean(raw.meta && "rank_math_seo_score" in raw.meta);

  return {
    id: raw.id,
    title: titleText.trim() || `(Bài #${raw.id})`,
    slug: raw.slug.trim(),
    status,
    link: raw.link,
    editUrl,
    modifiedAt: raw.modified_gmt ? `${raw.modified_gmt}Z` : null,
    publishedAt: status === "publish" && raw.date_gmt ? `${raw.date_gmt}Z` : null,
    categories: raw.categories ?? [],
    rankMathTitle: metaString(raw.meta, "rank_math_title"),
    rankMathDescription: metaString(raw.meta, "rank_math_description"),
    rankMathFocusKeyword: metaString(raw.meta, "rank_math_focus_keyword"),
    rankMathScore: parseRankMathScore(raw.meta),
    hasScoreMetaField,
  };
}

function mapWpHttpError(status: number, hostname: string): Error {
  if (status === 401) {
    return new Error(`Tài khoản ${hostname} không hợp lệ hoặc mật khẩu ứng dụng đã bị thu hồi.`);
  }
  if (status === 403) {
    return new Error(`Tài khoản ${hostname} không có quyền thực hiện thao tác này.`);
  }
  if (status === 404) {
    return new Error(`Không tìm thấy bài viết trên ${hostname} (có thể đã bị xóa).`);
  }
  return new Error(`${hostname} báo lỗi HTTP ${status}.`);
}

/** Lists posts directly from WordPress REST API with pagination, status filter, and search. */
export async function listWpSitePosts(
  login: WebsiteLogin,
  params: { page?: number; perPage?: number; status?: string; search?: string } = {},
): Promise<WpSitePostsPage> {
  const page = Math.max(1, params.page ?? 1);
  const perPage = Math.min(50, Math.max(1, params.perPage ?? 20));
  const status = params.status?.trim() || "publish,draft,pending,future,private";

  const url = new URL("/wp-json/wp/v2/posts", login.siteUrl);
  url.searchParams.set("context", "edit");
  url.searchParams.set("status", status);
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(perPage));
  url.searchParams.set("orderby", "modified");
  url.searchParams.set("order", "desc");
  url.searchParams.set("_fields", POST_FIELDS);
  if (params.search?.trim()) {
    url.searchParams.set("search", params.search.trim());
  }

  const res = await fetch(url, {
    method: "GET",
    credentials: "omit",
    cache: "no-store",
    headers: { authorization: basicAuth(login) },
    signal: AbortSignal.timeout(25_000),
  }).catch(() => {
    throw new Error(`Không kết nối được tới ${url.hostname}. Kiểm tra plugin Bridge và CORS.`);
  });

  if (res.status === 400 && page > 1) {
    // WordPress returns 400 rest_post_invalid_page_number when page exceeds total pages.
    return { items: [], total: 0, totalPages: 0 };
  }
  if (!res.ok) throw mapWpHttpError(res.status, url.hostname);

  const rows = z.array(WpRawPostSchema).parse(await res.json());
  const total = Number(res.headers.get("X-WP-Total") ?? rows.length) || rows.length;
  const totalPages = Number(res.headers.get("X-WP-TotalPages") ?? 1) || 1;
  return {
    items: rows.map((row) => toWpLivePost(login.siteUrl, row)),
    total,
    totalPages,
  };
}

/** Fetches a single WordPress post with editable Rank Math fields and SEO score. */
export async function fetchWpPostDetail(login: WebsiteLogin, wpPostId: number): Promise<WpLivePost> {
  const url = new URL(`/wp-json/wp/v2/posts/${wpPostId}?context=edit&_fields=${POST_FIELDS}`, login.siteUrl);
  const res = await fetch(url, {
    method: "GET",
    credentials: "omit",
    cache: "no-store",
    headers: { authorization: basicAuth(login) },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new Error(`Không kết nối được tới ${url.hostname}.`);
  });

  if (!res.ok) throw mapWpHttpError(res.status, url.hostname);
  const row = WpRawPostSchema.parse(await res.json());
  return toWpLivePost(login.siteUrl, row);
}

/** Loads WordPress post categories for the quick-edit modal. */
export async function listWpSiteCategories(login: WebsiteLogin): Promise<WpCategoryOption[]> {
  const url = new URL("/wp-json/wp/v2/categories?per_page=100&orderby=name&order=asc&_fields=id,name,count", login.siteUrl);
  const res = await fetch(url, {
    method: "GET",
    credentials: "omit",
    cache: "no-store",
    headers: { authorization: basicAuth(login) },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {
    throw new Error(`Không tải được danh sách chuyên mục từ ${url.hostname}.`);
  });

  if (!res.ok) throw mapWpHttpError(res.status, url.hostname);
  const rows = z.array(WpCategorySchema).parse(await res.json());
  return rows.map((row) => ({
    id: row.id,
    name: decodeEntities(row.name),
    count: row.count ?? 0,
  }));
}

/** Updates title, slug, status, categories, and Rank Math SEO meta on WordPress. */
export async function updateWpPostQuick(
  login: WebsiteLogin,
  wpPostId: number,
  input: WpQuickEditInput,
): Promise<WpLivePost> {
  const url = new URL(`/wp-json/wp/v2/posts/${wpPostId}?context=edit&_fields=${POST_FIELDS}`, login.siteUrl);
  const payload: Record<string, unknown> = {
    title: input.title.trim(),
    status: input.status,
  };
  if (input.slug.trim()) payload.slug = input.slug.trim();
  if (input.categories && input.categories.length > 0) payload.categories = input.categories;

  const meta: Record<string, string> = {};
  if (input.rankMathTitle !== undefined) meta.rank_math_title = input.rankMathTitle.trim();
  if (input.rankMathDescription !== undefined) meta.rank_math_description = input.rankMathDescription.trim();
  if (input.rankMathFocusKeyword !== undefined) meta.rank_math_focus_keyword = input.rankMathFocusKeyword.trim();
  if (Object.keys(meta).length > 0) payload.meta = meta;

  const res = await fetch(url, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    headers: {
      authorization: basicAuth(login),
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25_000),
  }).catch(() => {
    throw new Error(`Không cập nhật được bài #${wpPostId} trên ${url.hostname}.`);
  });

  if (!res.ok) throw mapWpHttpError(res.status, url.hostname);
  const row = WpRawPostSchema.parse(await res.json());
  return toWpLivePost(login.siteUrl, row);
}

/** Moves a WordPress post to Trash (soft delete). */
export async function trashWpPost(login: WebsiteLogin, wpPostId: number): Promise<void> {
  const url = new URL(`/wp-json/wp/v2/posts/${wpPostId}`, login.siteUrl);
  const res = await fetch(url, {
    method: "DELETE",
    credentials: "omit",
    cache: "no-store",
    headers: { authorization: basicAuth(login) },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new Error(`Không chuyển được bài #${wpPostId} vào thùng rác. Kiểm tra plugin Bridge v1.2.0 đã bật CORS DELETE chưa.`);
  });

  if (!res.ok && res.status !== 410) throw mapWpHttpError(res.status, url.hostname);
}
