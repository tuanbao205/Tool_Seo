import { lookup } from "node:dns/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteAuditCrawler } from "./site-audit.crawler";

vi.mock("node:dns/promises", () => ({ lookup: vi.fn() }));

const validHtml = `<!doctype html><html><head><title>Hộp carton chất lượng cho doanh nghiệp Hupuna</title><meta name="description" content="Giải pháp hộp carton theo quy cách cho doanh nghiệp."/><link rel="canonical" href="https://example.com/"/></head><body><h1>Hộp carton</h1><p>${"nội dung ".repeat(220)}</p><img src="a.jpg" alt="hộp carton"/><a href="/page-2">Trang 2</a></body></html>`;
const invalidHtml = "<html><head></head><body><img src='x.jpg'><p>ngắn</p></body></html>";

describe("SiteAuditCrawler", () => {
  beforeEach(() => {
    vi.mocked(lookup).mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("crawls same-origin pages and reports real on-page issues", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(validHtml, { status: 200, headers: { "content-type": "text/html" } }))
      .mockResolvedValueOnce(new Response(invalidHtml, { status: 200, headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new SiteAuditCrawler().crawl({ url: "https://example.com/", maxPages: 2 });

    expect(result.pages).toHaveLength(2);
    expect(result.pages[0]).toMatchObject({ statusCode: 200, h1Count: 1, imagesMissingAlt: 0, indexable: true });
    expect(result.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["missing-title", "missing-h1", "missing-image-alt"]));
  });

  it("blocks private addresses before making an HTTP request", async () => {
    vi.mocked(lookup).mockResolvedValue([{ address: "127.0.0.1", family: 4 }]);
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(new SiteAuditCrawler().crawl({ url: "http://localhost/", maxPages: 1 })).rejects.toThrow("private/local");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
