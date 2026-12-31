// Popup controller: handles Scoped Token login, user-initiated extraction, preview/edit, and sync.

import {
  combineTurnsToMarkdown,
  htmlToMarkdown,
  type ExtractedTurn,
} from "../shared/markdown.js";
import type { ExtensionConnection, SyncSourcePayload } from "../shared/api-client.js";

type ChromeRuntime = {
  sendMessage: <T>(msg: Record<string, unknown>) => Promise<T>;
};

const runtime = (globalThis as unknown as { chrome: { runtime: ChromeRuntime } }).chrome.runtime;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const connBadge = $("conn-badge");
const btnDisconnect = $<HTMLButtonElement>("btn-disconnect");
const connectSection = $("connect-section");
const importSection = $("import-section");
const inputAppUrl = $<HTMLInputElement>("input-app-url");
const inputToken = $<HTMLInputElement>("input-token");
const btnConnect = $<HTMLButtonElement>("btn-connect");
const btnSelection = $<HTMLButtonElement>("btn-selection");
const btnTurns = $<HTMLButtonElement>("btn-turns");
const turnsPicker = $("turns-picker");
const inputTitle = $<HTMLInputElement>("input-title");
const inputTags = $<HTMLInputElement>("input-tags");
const inputContent = $<HTMLTextAreaElement>("input-content");
const wordCounter = $("word-counter");
const btnSync = $<HTMLButtonElement>("btn-sync");
const statusBox = $("status-box");

let currentSourceUrl: string | null = null;
let loadedTurns: ExtractedTurn[] = [];
let selectedTurnIndexes = new Set<number>();
let pendingIdemKey = "";

function showStatus(kind: "ok" | "err", htmlOrText: string, asHtml = false) {
  statusBox.className = `status ${kind}`;
  if (asHtml) statusBox.innerHTML = htmlOrText;
  else statusBox.textContent = htmlOrText;
}

function clearStatus() {
  statusBox.className = "status hidden";
  statusBox.textContent = "";
}

function updateWordCounter() {
  const words = inputContent.value.trim() ? inputContent.value.trim().split(/\s+/).length : 0;
  wordCounter.textContent = `${words} từ`;
}

function makeIdemKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `ext_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

function renderConnected(conn: ExtensionConnection | null) {
  if (conn?.token) {
    connBadge.textContent = `Đã kết nối: ${conn.userEmail || conn.label || conn.appUrl}`;
    connBadge.className = "badge ok";
    btnDisconnect.classList.remove("hidden");
    connectSection.classList.add("hidden");
    importSection.classList.remove("hidden");
  } else {
    connBadge.textContent = "Chưa kết nối tài khoản Tool SEO";
    connBadge.className = "badge";
    btnDisconnect.classList.add("hidden");
    connectSection.classList.remove("hidden");
    importSection.classList.add("hidden");
  }
}

function applySelectedTurns() {
  const picked = loadedTurns.filter((_, idx) => selectedTurnIndexes.has(idx));
  inputContent.value = combineTurnsToMarkdown(picked);
  pendingIdemKey = makeIdemKey();
  updateWordCounter();
}

function renderTurnsPicker() {
  turnsPicker.innerHTML = "";
  if (loadedTurns.length === 0) {
    turnsPicker.classList.add("hidden");
    return;
  }
  turnsPicker.classList.remove("hidden");

  loadedTurns.forEach((turn, idx) => {
    const label = document.createElement("label");
    label.className = "turn-item";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = selectedTurnIndexes.has(idx);
    cb.addEventListener("change", () => {
      if (cb.checked) selectedTurnIndexes.add(idx);
      else selectedTurnIndexes.delete(idx);
      applySelectedTurns();
    });

    const span = document.createElement("span");
    const roleLabel = turn.role === "user" ? "Câu hỏi" : "Trả lời";
    const preview = turn.content.replace(/\s+/g, " ").slice(0, 75);
    span.textContent = `[${roleLabel} #${idx + 1}] ${preview}${turn.content.length > 75 ? "…" : ""}`;

    label.append(cb, span);
    turnsPicker.appendChild(label);
  });
}

async function init() {
  const res = await runtime.sendMessage<{ ok: boolean; conn?: ExtensionConnection | null }>({ type: "GET_CONN" });
  renderConnected(res.ok ? (res.conn ?? null) : null);
}

btnConnect.addEventListener("click", async () => {
  clearStatus();
  btnConnect.disabled = true;
  btnConnect.textContent = "Đang xác thực…";
  try {
    const res = await runtime.sendMessage<{ ok: boolean; conn?: ExtensionConnection; error?: string }>({
      type: "CONNECT",
      appUrl: inputAppUrl.value,
      token: inputToken.value,
    });
    if (!res.ok || !res.conn) throw new Error(res.error || "Kết nối thất bại.");
    inputToken.value = "";
    renderConnected(res.conn);
    showStatus("ok", "Đã kết nối thành công với tài khoản Tool SEO.");
  } catch (err) {
    showStatus("err", err instanceof Error ? err.message : String(err));
  } finally {
    btnConnect.disabled = false;
    btnConnect.textContent = "Kết nối tài khoản";
  }
});

btnDisconnect.addEventListener("click", async () => {
  await runtime.sendMessage({ type: "DISCONNECT" });
  renderConnected(null);
  showStatus("ok", "Đã ngắt kết nối tài khoản trên trình duyệt này.");
});

btnSelection.addEventListener("click", async () => {
  clearStatus();
  try {
    const res = await runtime.sendMessage<{
      ok: boolean;
      data?: { html: string; text: string; pageTitle: string; pageUrl: string };
      error?: string;
    }>({ type: "EXTRACT_SELECTION" });
    if (!res.ok) throw new Error(res.error || "Không đọc được vùng bôi đen.");
    const data = res.data;
    if (!data || (!data.html && !data.text)) {
      throw new Error("Bạn chưa bôi đen đoạn văn bản nào trên trang.");
    }
    const md = data.html ? htmlToMarkdown(data.html) : data.text;
    loadedTurns = [];
    selectedTurnIndexes.clear();
    renderTurnsPicker();
    currentSourceUrl = data.pageUrl || null;
    if (!inputTitle.value.trim() && data.pageTitle) {
      inputTitle.value = data.pageTitle.replace(/\s*\|\s*ChatGPT$/i, "").trim();
    }
    inputContent.value = md;
    pendingIdemKey = makeIdemKey();
    updateWordCounter();
    showStatus("ok", "Đã lấy đoạn nội dung bạn bôi đen. Bạn có thể chỉnh sửa trước khi đồng bộ.");
  } catch (err) {
    showStatus("err", err instanceof Error ? err.message : String(err));
  }
});

btnTurns.addEventListener("click", async () => {
  clearStatus();
  try {
    const res = await runtime.sendMessage<{
      ok: boolean;
      data?: { turns: Array<{ role: "user" | "assistant"; html: string; text: string }>; pageTitle: string; pageUrl: string };
      error?: string;
    }>({ type: "EXTRACT_TURNS" });
    if (!res.ok) throw new Error(res.error || "Không đọc được danh sách phản hồi trên trang.");
    const rawTurns = res.data?.turns ?? [];
    if (rawTurns.length === 0) {
      throw new Error("Không tìm thấy khối hội thoại nào trên tab hiện tại. Hãy thử bôi đen văn bản rồi bấm 'Lấy đoạn đang bôi đen'.");
    }
    loadedTurns = rawTurns.map((t, idx) => ({
      role: t.role,
      content: t.html ? htmlToMarkdown(t.html) : t.text,
      order: idx,
      contentFormat: "markdown",
    }));
    // Default to selecting the latest assistant reply so user does not accidentally dump entire history.
    selectedTurnIndexes = new Set([loadedTurns.length - 1]);
    currentSourceUrl = res.data?.pageUrl || null;
    if (!inputTitle.value.trim() && res.data?.pageTitle) {
      inputTitle.value = res.data.pageTitle.replace(/\s*\|\s*ChatGPT$/i, "").trim();
    }
    renderTurnsPicker();
    applySelectedTurns();
    showStatus("ok", `Đã tìm thấy ${loadedTurns.length} lượt hội thoại. Hãy tích chọn những lượt bạn muốn nhập.`);
  } catch (err) {
    showStatus("err", err instanceof Error ? err.message : String(err));
  }
});

inputContent.addEventListener("input", () => {
  pendingIdemKey = makeIdemKey();
  updateWordCounter();
});

btnSync.addEventListener("click", async () => {
  clearStatus();
  const content = inputContent.value.trim();
  if (!content) {
    showStatus("err", "Nội dung đang trống. Hãy chọn nội dung từ ChatGPT trước.");
    return;
  }
  const title = inputTitle.value.trim() || content.split("\n")[0].replace(/^#+\s*/, "").slice(0, 120) || "Nguồn ChatGPT";
  const tags = inputTags.value
    .split(/[,\n]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 15);
  const pickedMessages = loadedTurns
    .filter((_, idx) => selectedTurnIndexes.has(idx))
    .map((m, idx) => ({ ...m, order: idx }));

  const payload: SyncSourcePayload = {
    title,
    sourceType: "browser-extension",
    sourceUrl: currentSourceUrl,
    content,
    contentFormat: "markdown",
    ...(pickedMessages.length > 0 ? { messages: pickedMessages } : {}),
    tags,
    idempotencyKey: pendingIdemKey || makeIdemKey(),
  };

  btnSync.disabled = true;
  btnSync.textContent = "Đang đồng bộ…";
  try {
    const res = await runtime.sendMessage<{
      ok: boolean;
      result?: { item: { id: string; title: string }; duplicate: boolean };
      appUrl?: string;
      error?: string;
    }>({ type: "SYNC_SOURCE", payload });
    if (!res.ok || !res.result) throw new Error(res.error || "Đồng bộ thất bại.");
    const sourcesUrl = `${res.appUrl || "https://tool-seo-web.vercel.app"}/sources`;
    const msg = res.result.duplicate
      ? `Nội dung này đã được đồng bộ trước đó. <a href="${sourcesUrl}" target="_blank" rel="noopener noreferrer">Mở Kho nguồn ↗</a>`
      : `Đã lưu "${res.result.item.title}" về Tool SEO! <a href="${sourcesUrl}" target="_blank" rel="noopener noreferrer">Mở Kho nguồn ↗</a>`;
    showStatus("ok", msg, true);
  } catch (err) {
    showStatus("err", err instanceof Error ? err.message : String(err));
  } finally {
    btnSync.disabled = false;
    btnSync.textContent = "Đồng bộ về Tool SEO";
  }
});

void init();
