// MV3 Service Worker: performs user-initiated active-tab extraction and authenticated sync to Tool SEO.
// Never collects conversation history automatically and never reads cookies or login tokens of third-party sites.

import {
  syncContentSource,
  verifyExtensionConnection,
  type ExtensionConnection,
  type SyncSourcePayload,
} from "../shared/api-client.js";

const STORAGE_KEY = "hupuna_chatgpt_ext_conn";

type ChromeLike = {
  storage: {
    local: {
      get: (keys: string[]) => Promise<Record<string, unknown>>;
      set: (items: Record<string, unknown>) => Promise<void>;
      remove: (keys: string[]) => Promise<void>;
    };
  };
  tabs: {
    query: (queryInfo: { active: boolean; currentWindow: boolean }) => Promise<Array<{ id?: number; url?: string; title?: string }>>;
  };
  scripting: {
    executeScript: <T>(injection: { target: { tabId: number }; func: () => T }) => Promise<Array<{ result?: T }>>;
  };
  runtime: {
    onMessage: {
      addListener: (
        cb: (msg: Record<string, unknown>, sender: unknown, sendResponse: (res: unknown) => void) => boolean | void,
      ) => void;
    };
  };
};

const extChrome = (globalThis as unknown as { chrome: ChromeLike }).chrome;

type RawSelectionPayload = {
  html: string;
  text: string;
  pageTitle: string;
  pageUrl: string;
};

type RawTurnItem = {
  role: "user" | "assistant";
  html: string;
  text: string;
};

type RawTurnsPayload = {
  turns: RawTurnItem[];
  pageTitle: string;
  pageUrl: string;
};

function isAllowedExtractUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "chatgpt.com" ||
      parsed.hostname === "chat.openai.com" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

async function getActiveTab() {
  const tabs = await extChrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab?.id) throw new Error("Không tìm thấy tab trình duyệt đang mở.");
  if (!isAllowedExtractUrl(tab.url)) {
    throw new Error("Chỉ hỗ trợ lấy nội dung khi bạn đang mở tab chatgpt.com (hoặc trang test cục bộ).");
  }
  return tab as { id: number; url: string; title?: string };
}

/** Runs inside the active tab ONLY when the user clicks "Lấy đoạn đang bôi đen". */
function readCurrentSelectionInPage(): RawSelectionPayload {
  const sel = window.getSelection();
  let html = "";
  let text = "";
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    text = sel.toString().trim();
    const container = document.createElement("div");
    for (let i = 0; i < sel.rangeCount; i += 1) {
      container.appendChild(sel.getRangeAt(i).cloneContents());
    }
    html = container.innerHTML;
  }
  return {
    html,
    text,
    pageTitle: document.title || "",
    pageUrl: window.location.href,
  };
}

/** Runs inside the active tab ONLY when the user clicks "Lấy các phản hồi trên tab". */
function readVisibleTurnsInPage(): RawTurnsPayload {
  const nodes = Array.from(document.querySelectorAll("[data-message-author-role]"));
  const turns: RawTurnItem[] = [];
  for (const el of nodes) {
    const roleAttr = el.getAttribute("data-message-author-role");
    if (roleAttr !== "user" && roleAttr !== "assistant") continue;
    const body = el.querySelector(".markdown, .whitespace-pre-wrap") ?? el;
    const text = (body.textContent ?? "").trim();
    if (!text) continue;
    turns.push({ role: roleAttr, html: body.innerHTML, text });
  }
  return {
    turns,
    pageTitle: document.title || "",
    pageUrl: window.location.href,
  };
}

async function handleMessage(msg: Record<string, unknown>): Promise<unknown> {
  const type = String(msg.type ?? "");

  if (type === "GET_CONN") {
    const saved = await extChrome.storage.local.get([STORAGE_KEY]);
    return { ok: true, conn: saved[STORAGE_KEY] ?? null };
  }

  if (type === "CONNECT") {
    const appUrl = String(msg.appUrl ?? "");
    const token = String(msg.token ?? "");
    const me = await verifyExtensionConnection(appUrl, token);
    const conn: ExtensionConnection = {
      appUrl: new URL(appUrl.trim().startsWith("http") ? appUrl.trim() : `https://${appUrl.trim()}`).origin,
      token: token.trim(),
      userEmail: me.userEmail,
      label: me.label,
    };
    await extChrome.storage.local.set({ [STORAGE_KEY]: conn });
    return { ok: true, conn, me };
  }

  if (type === "DISCONNECT") {
    await extChrome.storage.local.remove([STORAGE_KEY]);
    return { ok: true };
  }

  if (type === "EXTRACT_SELECTION") {
    const tab = await getActiveTab();
    const res = await extChrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readCurrentSelectionInPage,
    });
    return { ok: true, data: res[0]?.result ?? null };
  }

  if (type === "EXTRACT_TURNS") {
    const tab = await getActiveTab();
    const res = await extChrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readVisibleTurnsInPage,
    });
    return { ok: true, data: res[0]?.result ?? null };
  }

  if (type === "SYNC_SOURCE") {
    const saved = await extChrome.storage.local.get([STORAGE_KEY]);
    const conn = saved[STORAGE_KEY] as ExtensionConnection | undefined;
    if (!conn?.appUrl || !conn?.token) {
      throw new Error("Bạn chưa kết nối tài khoản Tool SEO.");
    }
    const payload = msg.payload as SyncSourcePayload;
    const result = await syncContentSource(conn, payload);
    return { ok: true, result, appUrl: conn.appUrl };
  }

  throw new Error(`Unsupported message type: ${type}`);
}

extChrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  handleMessage(msg)
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  return true;
});
