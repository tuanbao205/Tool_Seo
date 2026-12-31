// End-to-end Playwright test verifying the MV3 Chrome Extension on a local mock ChatGPT fixture and mock BFF.
// Never touches live chatgpt.com and never reads personal user browser profiles.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { launchWithExtension, resolveExtensionId } from "../src/browser-manager";

const HERE = dirname(fileURLToPath(import.meta.url));
const EXTENSION_DIR = resolve(HERE, "../../chatgpt-extension");
const MOCK_HTML = readFileSync(resolve(HERE, "../fixtures/mock-chatgpt.html"), "utf8");
const TEST_TOKEN = "ext_playwright_mock_token_1234567890abcdef";

type SyncedRecord = {
  authorization: string;
  idempotencyKey: string;
  body: Record<string, unknown>;
};

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

function startMockServer() {
  const synced: SyncedRecord[] = [];
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin ?? "";
    if (origin.startsWith("chrome-extension://") || origin.startsWith("http://127.0.0.1")) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
      res.setHeader("access-control-allow-headers", "Authorization, Content-Type, Idempotency-Key");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url === "/mock-chatgpt") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(MOCK_HTML);
      return;
    }

    if (req.url === "/api/extension/me" && req.method === "GET") {
      if (req.headers.authorization !== `Bearer ${TEST_TOKEN}`) {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: "Invalid token" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          connected: true,
          userId: "usr_e2e",
          userEmail: "qa@hupuna.com",
          label: "Playwright QA",
          scopes: ["content_sources:read", "content_sources:write"],
        }),
      );
      return;
    }

    if (req.url === "/api/extension/content-sources/import" && req.method === "POST") {
      if (req.headers.authorization !== `Bearer ${TEST_TOKEN}`) {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: "Invalid token" }));
        return;
      }
      const body = await readJsonBody(req);
      synced.push({
        authorization: String(req.headers.authorization ?? ""),
        idempotencyKey: String(req.headers["idempotency-key"] ?? ""),
        body,
      });
      res.writeHead(201, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          item: { id: "cs_mock_001", title: String(body.title ?? "Untitled") },
          duplicate: false,
          reason: null,
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  return new Promise<{ baseUrl: string; synced: SyncedRecord[]; close: () => Promise<void> }>((resolveServer) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolveServer({
        baseUrl: `http://127.0.0.1:${port}`,
        synced,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

test("loads MV3 extension, connects with scoped token, extracts Markdown from mock fixture, syncs and disconnects", async () => {
  const mock = await startMockServer();
  const handle = await launchWithExtension(EXTENSION_DIR, { headless: true });

  try {
    const extId = await resolveExtensionId(handle.context);

    // 1. Open mock ChatGPT page as active tab first
    const chatPage = await handle.context.newPage();
    await chatPage.goto(`${mock.baseUrl}/mock-chatgpt`);
    await expect(chatPage.locator("h2")).toContainText("So sánh sóng E và sóng B");

    // 2. Open extension popup in a second page to verify full UI flow
    const popup = await handle.context.newPage();
    await popup.goto(`chrome-extension://${extId}/popup/index.html`);

    await popup.fill("#input-app-url", mock.baseUrl);
    await popup.fill("#input-token", TEST_TOKEN);
    await popup.click("#btn-connect");
    await expect(popup.locator("#conn-badge")).toContainText("qa@hupuna.com");

    // 3. Bring mock ChatGPT tab to front, verify active-tab extraction through popup messaging
    await chatPage.bringToFront();
    const extracted = await popup.evaluate(async () => {
      const rt = (globalThis as unknown as { chrome: { runtime: { sendMessage: (m: unknown) => Promise<unknown> } } }).chrome.runtime;
      return rt.sendMessage({ type: "EXTRACT_TURNS" });
    }) as { ok: boolean; data?: { turns: Array<{ role: string; html: string }> } };

    expect(extracted.ok).toBe(true);
    expect(extracted.data?.turns).toHaveLength(2);
    expect(extracted.data?.turns[0].role).toBe("user");
    expect(extracted.data?.turns[1].role).toBe("assistant");

    // 4. Populate popup preview/editor and test authenticated sync to mock BFF
    await popup.bringToFront();
    await popup.fill("#input-title", "Nghiên cứu hộp carton 3 lớp sóng E và B");
    await popup.fill("#input-tags", "carton, song-e");
    await popup.fill(
      "#input-content",
      "## So sánh sóng E và sóng B\n\n| Loại sóng | Độ dày |\n| --- | --- |\n| Sóng E | 1.5mm |",
    );
    await popup.click("#btn-sync");

    await expect(popup.locator("#status-box")).toContainText("Đã lưu");
    expect(mock.synced).toHaveLength(1);
    expect(mock.synced[0].authorization).toBe(`Bearer ${TEST_TOKEN}`);
    expect(mock.synced[0].idempotencyKey).toMatch(/^ext_/);
    expect(mock.synced[0].body.sourceType).toBe("browser-extension");
    expect(mock.synced[0].body.tags).toEqual(["carton", "song-e"]);

    // 5. Disconnect removes stored token cleanly
    await popup.click("#btn-disconnect");
    await expect(popup.locator("#connect-section")).toBeVisible();
  } finally {
    await handle.close();
    await mock.close();
  }
});
