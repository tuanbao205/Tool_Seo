// Authenticated API client for Chrome Extension -> Next.js BFF (/api/extension/*) with bounded retries.

export type ExtensionConnection = {
  appUrl: string;
  token: string;
  userEmail?: string;
  label?: string;
};

export type SyncSourcePayload = {
  title: string;
  sourceType: "browser-extension" | "chatgpt";
  sourceUrl?: string | null;
  content: string;
  contentFormat: "markdown" | "plain-text";
  messages?: Array<{
    role: "user" | "assistant";
    content: string;
    order: number;
    contentFormat: "markdown" | "plain-text";
  }>;
  tags: string[];
  idempotencyKey: string;
  allowDuplicate?: boolean;
};

export type ExtensionMeResult = {
  connected: boolean;
  userId: string;
  userEmail: string;
  label: string;
  scopes: string[];
};

export type SyncSourceResult = {
  item: { id: string; title: string };
  duplicate: boolean;
  reason: string | null;
};

const MAX_RETRIES = 2;

export function normalizeAppOrigin(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Hãy nhập địa chỉ Tool SEO (VD: https://tool-seo-web.vercel.app hoặc http://localhost:3000).");
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error("Chỉ chấp nhận HTTPS cho môi trường production (hoặc HTTP với localhost).");
  }
  return parsed.origin;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithBoundedRetry(
  url: string,
  init: RequestInit,
  maxRetries = MAX_RETRIES,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetch(url, init);
      // Do not retry 4xx client/auth/conflict errors.
      if (res.status < 500 || attempt === maxRetries) {
        return res;
      }
    } catch (cause) {
      lastError = cause;
      if (attempt === maxRetries) {
        throw new Error("Không kết nối được tới Tool SEO. Kiểm tra mạng hoặc địa chỉ ứng dụng.");
      }
    }
    await sleep(600 * (attempt + 1));
  }
  throw lastError instanceof Error ? lastError : new Error("Lỗi kết nối không xác định.");
}

export async function verifyExtensionConnection(
  appUrl: string,
  token: string,
): Promise<ExtensionMeResult> {
  const origin = normalizeAppOrigin(appUrl);
  const res = await fetchWithBoundedRetry(`${origin}/api/extension/me`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token.trim()}` },
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.message || `Xác thực thất bại (HTTP ${res.status}).`));
  }
  return data as unknown as ExtensionMeResult;
}

export async function syncContentSource(
  conn: ExtensionConnection,
  payload: SyncSourcePayload,
): Promise<SyncSourceResult> {
  const origin = normalizeAppOrigin(conn.appUrl);
  const res = await fetchWithBoundedRetry(`${origin}/api/extension/content-sources/import`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${conn.token.trim()}`,
      "Content-Type": "application/json",
      "Idempotency-Key": payload.idempotencyKey,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.message || `Đồng bộ thất bại (HTTP ${res.status}).`));
  }
  return data as unknown as SyncSourceResult;
}
