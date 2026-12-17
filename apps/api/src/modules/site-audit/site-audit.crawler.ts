import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Injectable } from "@nestjs/common";
import type { AuditIssue, AuditPage, SiteAuditInput } from "@hupuna/contracts";
import * as cheerio from "cheerio";
import { env } from "../../config/env";

interface CrawlResult { readonly pages: readonly AuditPage[]; readonly issues: readonly AuditIssue[] }

function privateAddress(address: string): boolean {
  if (address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80:")) return true;
  if (!isIP(address) || address.includes(":")) return false;
  const [a = 0, b = 0] = address.split(".").map(Number);
  return a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

async function assertPublicUrl(url: URL): Promise<void> {
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error("Chỉ hỗ trợ URL http/https");
  if (url.username || url.password) throw new Error("URL không được chứa credential");
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some((entry) => privateAddress(entry.address))) throw new Error("Không được crawl địa chỉ private/local");
}

async function safeFetch(initialUrl: URL): Promise<{ response: Response; finalUrl: URL; responseMs: number }> {
  let current = initialUrl;
  const startedAt = Date.now();
  for (let redirect = 0; redirect < 4; redirect += 1) {
    await assertPublicUrl(current);
    const response = await fetch(current, { redirect: "manual", headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "HupunaSEOAudit/0.1" }, signal: AbortSignal.timeout(env.providerHttpTimeoutMs * 2) });
    if (response.status < 300 || response.status >= 400) return { response, finalUrl: current, responseMs: Date.now() - startedAt };
    const location = response.headers.get("location");
    if (!location) return { response, finalUrl: current, responseMs: Date.now() - startedAt };
    current = new URL(location, current);
  }
  throw new Error("Quá nhiều redirect");
}

function addIssue(issues: AuditIssue[], code: string, severity: AuditIssue["severity"], message: string, url: string): void {
  issues.push({ code, severity, message, url });
}

function inspectHtml(url: string, statusCode: number, html: string, responseMs: number): { page: AuditPage; issues: readonly AuditIssue[]; links: readonly string[] } {
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim() || null;
  const description = $('meta[name="description"]').attr("content")?.trim() || null;
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || null;
  const robots = $('meta[name="robots"]').attr("content")?.toLowerCase() ?? "";
  const h1Count = $("h1").length;
  const images = $("img").length;
  const imagesMissingAlt = $("img").filter((_, element) => !$(element).attr("alt")?.trim()).length;
  $("script,style,noscript,svg").remove();
  const wordCount = $("body").text().trim().split(/\s+/).filter(Boolean).length;
  const indexable = !robots.includes("noindex") && statusCode < 400;
  const page: AuditPage = { url, statusCode, title, description, canonical, h1Count, wordCount, images, imagesMissingAlt, indexable, responseMs };
  const issues: AuditIssue[] = [];
  if (statusCode >= 400) addIssue(issues, "http-error", "critical", `HTTP ${statusCode}`, url);
  if (!title) addIssue(issues, "missing-title", "high", "Thiếu title", url);
  else if (title.length < 30 || title.length > 60) addIssue(issues, "title-length", "medium", `Title dài ${title.length} ký tự`, url);
  if (!description) addIssue(issues, "missing-description", "medium", "Thiếu meta description", url);
  else if (description.length > 160) addIssue(issues, "description-length", "low", `Description dài ${description.length} ký tự`, url);
  if (h1Count === 0) addIssue(issues, "missing-h1", "high", "Trang không có H1", url);
  else if (h1Count > 1) addIssue(issues, "multiple-h1", "medium", `Trang có ${h1Count} H1`, url);
  if (!canonical) addIssue(issues, "missing-canonical", "low", "Thiếu canonical", url);
  if (!indexable) addIssue(issues, "not-indexable", "high", "Trang bị noindex hoặc lỗi HTTP", url);
  if (imagesMissingAlt > 0) addIssue(issues, "missing-image-alt", "low", `${imagesMissingAlt}/${images} ảnh thiếu alt`, url);
  if (wordCount < 200) addIssue(issues, "thin-content", "low", `Chỉ có ${wordCount} từ`, url);
  if (responseMs > 2_000) addIssue(issues, "slow-response", "medium", `Phản hồi ${responseMs}ms`, url);
  const links = $("a[href]").map((_, element) => $(element).attr("href") ?? "").get();
  return { page, issues, links };
}

@Injectable()
export class SiteAuditCrawler {
  async crawl(input: SiteAuditInput): Promise<CrawlResult> {
    const seed = new URL(input.url);
    await assertPublicUrl(seed);
    const queue = [seed.href];
    const visited = new Set<string>();
    const pages: AuditPage[] = [];
    const issues: AuditIssue[] = [];
    while (queue.length > 0 && pages.length < input.maxPages) {
      const next = queue.shift();
      if (!next || visited.has(next)) continue;
      visited.add(next);
      try {
        const { response, finalUrl, responseMs } = await safeFetch(new URL(next));
        const contentType = response.headers.get("content-type") ?? "";
        const html = contentType.includes("text/html") ? await response.text() : "";
        const inspected = inspectHtml(finalUrl.href, response.status, html, responseMs);
        pages.push(inspected.page);
        issues.push(...inspected.issues);
        for (const href of inspected.links) {
          try {
            const target = new URL(href, finalUrl);
            target.hash = "";
            if (target.origin === seed.origin && !visited.has(target.href) && !queue.includes(target.href)) queue.push(target.href);
          } catch { /* Bỏ qua href không hợp lệ. */ }
        }
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Crawl failed";
        addIssue(issues, "crawl-failed", "critical", message, next);
      }
    }
    return { pages, issues };
  }
}
