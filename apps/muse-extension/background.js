const DEFAULT_ORIGINS = ["http://localhost", "http://127.0.0.1"];
const ORIGINS_KEY = "allowedAppOrigins";
const MUSE_URLS = ["https://muse.ai/*", "https://*.muse.ai/*"];
const THREAD_URL = "https://muse.ai/thread/new";
let queue = Promise.resolve();
let museTabId = null;
let museWindowId = null;
const activeRequests = new Map();
// Chỉ đưa Muse ra trước ở ảnh đầu tiên của một đợt tạo ảnh.
const FOCUS_BATCH_KEY = "museFocusBatch";
const FOCUS_BATCH_IDLE_MS = 10 * 60 * 1000; // Nghỉ quá lâu thì tính là đợt mới.

chrome.runtime.onInstalled.addListener(async () => {
  const saved = await chrome.storage.local.get(ORIGINS_KEY);
  if (!Array.isArray(saved[ORIGINS_KEY])) {
    await chrome.storage.local.set({ [ORIGINS_KEY]: DEFAULT_ORIGINS });
  }
});

function post(port, message) {
  try { port.postMessage(message); } catch { /* The Web App may have closed its port. */ }
}

async function isAllowedOrigin(origin) {
  const saved = await chrome.storage.local.get(ORIGINS_KEY);
  const allowed = saved[ORIGINS_KEY] || DEFAULT_ORIGINS;
  if (allowed.includes(origin)) return true;
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)
      && allowed.includes(`${url.protocol}//${url.hostname}`);
  } catch {
    return false;
  }
}

function error(code, message) {
  return Object.assign(new Error(message), { code });
}

function throwIfAborted(signal) {
  if (signal.aborted) throw error("REQUEST_CANCELLED", "Yêu cầu tạo ảnh đã bị hủy.");
}

async function waitForTab(tabId, timeoutMs = 30000, signal) {
  throwIfAborted(signal);
  const tab = await chrome.tabs.get(tabId);
  if (tab.status === "complete") return;
  await new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      signal.removeEventListener("abort", onAbort);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(error("MUSE_PAGE_TIMEOUT", "Muse không tải xong trong thời gian cho phép."));
    }, timeoutMs);
    function onAbort() {
      cleanup();
      reject(error("REQUEST_CANCELLED", "Yêu cầu tạo ảnh đã bị hủy."));
    }
    function onUpdated(updatedId, change) {
      if (updatedId === tabId && change.status === "complete") {
        cleanup();
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  throwIfAborted(signal);
}

// Một đợt = cùng tab, cùng lần tải trang và cùng đường dẫn bài viết.
function getBatchKey(port) {
  const sender = port.sender;
  let path = "";
  try { path = new URL(sender.tab?.url || sender.url).pathname; } catch { /* Không có URL. */ }
  return `${sender.tab?.id}|${sender.documentId}|${path}`;
}

async function isFirstOfBatch(key) {
  const { [FOCUS_BATCH_KEY]: batch } = await chrome.storage.session.get(FOCUS_BATCH_KEY);
  return !batch || batch.key !== key || Date.now() - batch.lastUsedAt > FOCUS_BATCH_IDLE_MS;
}

async function rememberBatch(key) {
  await chrome.storage.session.set({ [FOCUS_BATCH_KEY]: { key, lastUsedAt: Date.now() } });
}

// Cửa sổ Muse bị che sẽ bị Chrome coi là ẩn và ngừng cập nhật giao diện.
// Giả lập focus giữ tab hoạt động mà không đưa cửa sổ lên trước.
async function keepTabAwake(tabId) {
  try {
    await chrome.debugger.attach({ tabId }, "1.3");
  } catch { /* Có thể đã gắn từ trước; vẫn thử gửi lệnh bên dưới. */ }
  try {
    await chrome.debugger.sendCommand({ tabId }, "Emulation.setFocusEmulationEnabled", { enabled: true });
    await chrome.debugger.sendCommand({ tabId }, "Page.setWebLifecycleState", { state: "active" });
  } catch (cause) {
    console.warn("Không giữ được tab Muse hoạt động:", cause.message);
  }
}

async function releaseTab(tabId) {
  if (tabId == null) return;
  try { await chrome.debugger.detach({ tabId }); } catch { /* Chưa gắn hoặc tab đã đóng. */ }
}

// Muse chỉ hiện ảnh khi người dùng "quay lại" tab, nên định kỳ giả lập việc đó.
// Chạy ở background vì timer trong tab bị che có thể bị Chrome làm chậm.
function startWaking(tabId) {
  const send = (method, params) => chrome.debugger.sendCommand({ tabId }, method, params).catch(() => {});
  const timer = setInterval(async () => {
    // Tắt rồi bật lại để trang thấy một lần chuyển ẩn -> hiện.
    await send("Emulation.setFocusEmulationEnabled", { enabled: false });
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: () => {
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event("focus"));
        window.dispatchEvent(new Event("online"));
      },
    }).catch(() => {});
    // Chụp 1 điểm ảnh (không lưu) để buộc Chrome vẽ lại tab.
    send("Page.captureScreenshot", { format: "jpeg", quality: 1, clip: { x: 0, y: 0, width: 1, height: 1, scale: 1 } });
  }, 4000);
  return () => clearInterval(timer);
}

async function getMuseTab(port, signal, focusMuse = false) {
  throwIfAborted(signal);
  const tabs = await chrome.tabs.query({ url: MUSE_URLS });
  const appWindowId = port.sender?.tab?.windowId;
  let tab = tabs.find((item) => item.id === museTabId && item.windowId !== appWindowId)
    || tabs.find((item) => item.id != null && item.windowId !== appWindowId && item.active && item.status === "complete")
    || tabs.find((item) => item.id != null && item.windowId !== appWindowId && item.status === "complete");
  if (!tab) {
    const museWindow = await chrome.windows.create({ url: THREAD_URL, focused: focusMuse });
    if (museWindow?.id == null) throw error("MUSE_TAB_UNAVAILABLE", "Không mở được cửa sổ Muse.");
    [tab] = await chrome.tabs.query({ windowId: museWindow.id });
    if (!focusMuse && museWindow.focused && appWindowId != null) await chrome.windows.update(appWindowId, { focused: true });
  }
  if (tab?.id == null) throw error("MUSE_TAB_UNAVAILABLE", "Không mở được tab Muse.");
  museTabId = tab.id;
  museWindowId = tab.windowId;
  if (museWindowId == null) throw error("MUSE_TAB_UNAVAILABLE", "Không xác định được cửa sổ Muse.");
  const windowInfo = await chrome.windows.get(museWindowId);
  if (focusMuse) {
    const updateInfo = { focused: true };
    if (windowInfo.state === "minimized") updateInfo.state = "normal";
    await chrome.windows.update(museWindowId, updateInfo);
  } else if (windowInfo.state === "minimized") {
    await chrome.windows.update(museWindowId, { state: "normal" });
    if (appWindowId != null) await chrome.windows.update(appWindowId, { focused: true });
  }
  await chrome.tabs.update(tab.id, { active: true, autoDiscardable: false });
  await keepTabAwake(tab.id);
  await waitForTab(tab.id, 30000, signal);

  post(port, { type: "progress", progress: { phase: "muse", message: "Đang mở Muse…", percent: 5 } });
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", files: ["network_muse.js"] });
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    func: () => {
      const router = window.next?.router;
      if (!router || typeof router.push !== "function") return false;
      router.push("/thread/new");
      return true;
    },
  });
  throwIfAborted(signal);
  if (!result?.result) {
    await chrome.tabs.update(tab.id, { url: THREAD_URL });
    await waitForTab(tab.id, 30000, signal);
  }
  return tab.id;
}

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === museTabId) {
    museTabId = null;
    museWindowId = null;
  }
});

async function getMuseAuthStatus() {
  const busyTabIds = new Set([...activeRequests.values()].map((request) => request.tabId));
  const tabs = await chrome.tabs.query({ url: MUSE_URLS });
  const availableTabs = tabs.filter((item) => item.id != null && !busyTabIds.has(item.id));
  const tab = availableTabs.find((item) => item.status === "complete" && (item.url || "").includes("/thread/new"))
    || availableTabs.find((item) => item.status === "complete");
  if (!tab || tab.id == null) return "unknown";
  try {
    const status = await sendMuse(tab.id, { action: "authStatus" });
    return status?.ok ? status.loginStatus : "unknown";
  } catch {
    return "unknown";
  }
}

async function sendMuse(tabId, message, signal) {
  try {
    if (signal) throwIfAborted(signal);
    const result = await chrome.tabs.sendMessage(tabId, { target: "muse-image-bridge", ...message });
    if (signal) throwIfAborted(signal);
    return result;
  } catch {
    if (signal?.aborted) throw error("REQUEST_CANCELLED", "Yêu cầu tạo ảnh đã bị hủy.");
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ["content_muse.js"] });
      if (signal) throwIfAborted(signal);
      return await chrome.tabs.sendMessage(tabId, { target: "muse-image-bridge", ...message });
    } catch {
      if (signal?.aborted) throw error("REQUEST_CANCELLED", "Yêu cầu tạo ảnh đã bị hủy.");
      throw error("MUSE_CONTENT_UNAVAILABLE", "Không kết nối được trang Muse. Hãy tải lại tab Muse rồi thử lại.");
    }
  }
}

function validateReferences(referenceImages) {
  if (referenceImages == null) return [];
  if (!Array.isArray(referenceImages) || referenceImages.length > 4) {
    throw error("INVALID_REFERENCE", "Chỉ hỗ trợ tối đa 4 ảnh tham chiếu mỗi lượt.");
  }
  let totalEncodedLength = 0;
  for (const image of referenceImages) {
    if (!image || !/^data:image\/(png|jpeg|webp);base64,/i.test(image.dataUrl || "")) {
      throw error("INVALID_REFERENCE", "Ảnh tham chiếu phải là PNG, JPEG hoặc WebP.");
    }
    if (image.dataUrl.length > 11_000_000) {
      throw error("REFERENCE_TOO_LARGE", "Mỗi ảnh tham chiếu phải nhỏ hơn khoảng 8 MB.");
    }
    totalEncodedLength += image.dataUrl.length;
  }
  if (totalEncodedLength > 28_000_000) throw error("REFERENCES_TOO_LARGE", "Tổng dung lượng ảnh tham chiếu phải nhỏ hơn khoảng 20 MB.");
  return referenceImages;
}

async function handle(port, senderOrigin, request, active) {
  throwIfAborted(active.controller.signal);
  if (!await isAllowedOrigin(senderOrigin)) {
    throw error("APP_ORIGIN_NOT_ALLOWED", "Hãy mở popup Extension và bấm ‘Cho phép trang này’.");
  }
  if (request.type === "ping") return { available: true, origin: senderOrigin };
  if (request.type !== "generateImage") throw error("UNKNOWN_REQUEST", "Yêu cầu Extension không được hỗ trợ.");
  if (typeof request.prompt !== "string" || !request.prompt.trim()) {
    throw error("INVALID_PROMPT", "Hãy nhập mô tả ảnh cần tạo.");
  }
  const references = validateReferences(request.referenceImages);
  const batchKey = getBatchKey(port);
  const focusMuse = await isFirstOfBatch(batchKey);
  let stopWaking = () => {};
  try {
    const tabId = await getMuseTab(port, active.controller.signal, focusMuse);
    await rememberBatch(batchKey);
    active.tabId = tabId;
    throwIfAborted(active.controller.signal);
    post(port, { type: "progress", progress: { phase: "prepare", message: "Đang chuẩn bị hội thoại Muse…", percent: 10 } });
    stopWaking = startWaking(tabId);
    const result = await sendMuse(tabId, {
      action: "generateImage",
      requestId: request.requestId,
      prompt: request.prompt.trim(),
      size: typeof request.size === "string" ? request.size : "1:1",
      referenceImages: references,
    }, active.controller.signal);
    throwIfAborted(active.controller.signal);
    if (!result?.ok) {
      if (result?.code === "AUTH_REQUIRED") {
        // Sau khi đăng nhập, lần bấm tiếp theo lại được đưa Muse ra trước.
        await chrome.storage.session.remove(FOCUS_BATCH_KEY);
        await chrome.tabs.update(tabId, { url: "https://muse.ai/", active: true });
        if (museWindowId != null) await chrome.windows.update(museWindowId, { focused: true });
        throw error("AUTH_REQUIRED", "Muse đã được mở. Hãy đăng nhập tài khoản Muse rồi quay lại Web App bấm tạo ảnh lần nữa.");
      }
      throw error(result?.code || "MUSE_GENERATION_FAILED", result?.message || "Muse chưa tạo được ảnh.");
    }
    return { dataUrl: result.dataUrl, mime: result.mime };
  } finally {
    activeRequests.delete(request.requestId);
    stopWaking();
    await releaseTab(museTabId);
    // Tính thời gian nghỉ từ lúc ảnh xong. Bỏ qua nếu đợt đã bị xóa (chưa đăng nhập).
    const { [FOCUS_BATCH_KEY]: batch } = await chrome.storage.session.get(FOCUS_BATCH_KEY);
    if (batch?.key === batchKey) await rememberBatch(batchKey);
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.target !== "muse-image-bridge-progress" || !message.requestId) return;
  const active = activeRequests.get(message.requestId);
  if (!active || sender.tab?.id !== active.tabId) return;
  post(active.port, { type: "progress", progress: message.progress });
});

function cancelRequest(requestId, active) {
  if (active.controller.signal.aborted) return;
  active.controller.abort();
  if (active.tabId != null) {
    chrome.tabs.sendMessage(active.tabId, {
      target: "muse-image-bridge",
      action: "cancelGeneration",
      requestId,
    }).catch(() => {});
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "muse-image-bridge") return;
  const senderUrl = port.sender?.url;
  let senderOrigin = "";
  try { senderOrigin = new URL(senderUrl).origin; } catch { port.disconnect(); return; }

  port.onDisconnect.addListener(() => {
    for (const [requestId, active] of activeRequests) {
      if (active.port === port) cancelRequest(requestId, active);
    }
  });

  port.onMessage.addListener((request) => {
    if (request.type === "ping") {
      isAllowedOrigin(senderOrigin).then(async (allowed) => {
        if (!allowed) {
          post(port, {
          type: "error",
          requestId: request.requestId,
          error: { code: "APP_ORIGIN_NOT_ALLOWED", message: "Hãy mở popup Extension và bấm ‘Cho phép trang này’." },
          });
          return;
        }
        try {
          const museAuth = await getMuseAuthStatus();
          post(port, { type: "result", requestId: request.requestId, result: { available: true, origin: senderOrigin, museAuth } });
        } catch (cause) {
          post(port, {
            type: "error",
            requestId: request.requestId,
            error: { code: cause.code || "MUSE_STATUS_FAILED", message: cause.message || "Không kiểm tra được trạng thái Muse." },
          });
        }
      });
      return;
    }
    if (request.type === "openLogin") {
      isAllowedOrigin(senderOrigin).then(async (allowed) => {
        if (!allowed) {
          post(port, {
            type: "error",
            requestId: request.requestId,
            error: { code: "APP_ORIGIN_NOT_ALLOWED", message: "Hãy cấp quyền domain Web App trong popup Extension." },
          });
          return;
        }
        try {
          const tab = await chrome.tabs.create({ url: "https://muse.ai/", active: true });
          post(port, { type: "result", requestId: request.requestId, result: { opened: true, tabId: tab.id } });
        } catch {
          post(port, {
            type: "error",
            requestId: request.requestId,
            error: { code: "MUSE_TAB_UNAVAILABLE", message: "Không mở được Muse để đăng nhập." },
          });
        }
      });
      return;
    }
    const requestId = request.requestId;
    if (typeof requestId !== "string" || activeRequests.has(requestId)) {
      post(port, {
        type: "error",
        requestId,
        error: { code: "INVALID_REQUEST_ID", message: "Mã request không hợp lệ hoặc đang được xử lý." },
      });
      return;
    }
    const active = { port, controller: new AbortController(), tabId: null };
    activeRequests.set(requestId, active);
    const run = queue.then(async () => {
      try {
        throwIfAborted(active.controller.signal);
        const result = await handle(port, senderOrigin, request, active);
        post(port, { type: "result", requestId, result });
      } catch (cause) {
        if (!active.controller.signal.aborted) {
          post(port, {
            type: "error",
            requestId,
            error: { code: cause.code || "MUSE_EXTENSION_ERROR", message: cause.message || "Không thể tạo ảnh." },
          });
        }
      } finally {
        activeRequests.delete(requestId);
      }
    });
    queue = run.catch(() => {});
  });
});
