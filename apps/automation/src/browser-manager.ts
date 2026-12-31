// Safe local Browser Lifecycle & Context manager for Playwright on Windows/Linux.
// Never copies personal user Chrome profiles; always uses an isolated temp directory and cleans up on exit.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext } from "@playwright/test";

export type ManagedContextHandle = {
  context: BrowserContext;
  close: () => Promise<void>;
};

export type LaunchOptions = {
  headless?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
};

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error("Automation task was cancelled before browser launch.");
  }
}

/** Launches a standard isolated Chromium browser + context with automatic cleanup on abort or close. */
export async function launchIsolatedContext(
  options: LaunchOptions = {},
): Promise<ManagedContextHandle> {
  assertNotAborted(options.signal);
  const browser: Browser = await chromium.launch({
    headless: options.headless ?? true,
    timeout: options.timeoutMs ?? 20_000,
  });

  const context = await browser.newContext();
  let closed = false;

  const close = async () => {
    if (closed) return;
    closed = true;
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  };

  const onAbort = () => {
    void close();
  };
  options.signal?.addEventListener("abort", onAbort, { once: true });

  return {
    context,
    close: async () => {
      options.signal?.removeEventListener("abort", onAbort);
      await close();
    },
  };
}

function safeRemoveDir(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Ignore transient Windows file lock on temp profile cleanup.
  }
}

/**
 * Launches Chromium with an unpacked MV3 Chrome Extension in an isolated temporary user-data-dir.
 * Uses Playwright's `channel: "chromium"` so MV3 service workers run cleanly in headless mode.
 */
export async function launchWithExtension(
  extensionPath: string,
  options: LaunchOptions = {},
): Promise<ManagedContextHandle> {
  assertNotAborted(options.signal);
  const userDataDir = mkdtempSync(join(tmpdir(), "seo-pw-ext-"));
  const args = [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
  ];

  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: "chromium",
      headless: options.headless ?? true,
      args,
      timeout: options.timeoutMs ?? 25_000,
    });
  } catch (err) {
    safeRemoveDir(userDataDir);
    throw err;
  }

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await context.close().catch(() => undefined);
    await new Promise((r) => setTimeout(r, 150));
    safeRemoveDir(userDataDir);
  };

  const onAbort = () => {
    void close();
  };
  options.signal?.addEventListener("abort", onAbort, { once: true });

  return {
    context,
    close: async () => {
      options.signal?.removeEventListener("abort", onAbort);
      await close();
    },
  };
}

/** Resolves the runtime chrome-extension://<id> of a loaded MV3 service worker. */
export async function resolveExtensionId(
  context: BrowserContext,
  timeoutMs = 15_000,
): Promise<string> {
  let [sw] = context.serviceWorkers();
  if (!sw) {
    sw = await context.waitForEvent("serviceworker", { timeout: timeoutMs });
  }
  const url = new URL(sw.url());
  if (!url.hostname) {
    throw new Error("Could not resolve Chrome Extension ID from MV3 service worker.");
  }
  return url.hostname;
}
