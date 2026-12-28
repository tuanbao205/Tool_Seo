const allowedKey = "allowedAppOrigins";
const defaults = ["http://localhost", "http://127.0.0.1"];
const statusNode = document.querySelector("#status");
const originNode = document.querySelector("#origin");
const allowButton = document.querySelector("#allow");
const removeButton = document.querySelector("#remove");
const loginButton = document.querySelector("#login");

let currentTab;
let currentOrigin = "";

function hostPattern(origin) {
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}

function isLocal(origin) {
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  } catch {
    return false;
  }
}

function isOriginAllowed(origin, origins) {
  if (origins.includes(origin)) return true;
  if (!isLocal(origin)) return false;
  const url = new URL(origin);
  return origins.includes(`${url.protocol}//${url.hostname}`);
}

function permissionPattern(origin) {
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}

async function updateBridgeScripts(origins) {
  await chrome.scripting.unregisterContentScripts({ ids: ["muse-app-bridge"] }).catch(() => {});
  const remote = origins.filter((origin) => !isLocal(origin));
  if (remote.length) {
    await chrome.scripting.registerContentScripts([{
      id: "muse-app-bridge",
      matches: remote.map(hostPattern),
      js: ["content_bridge.js"],
      runAt: "document_start",
      allFrames: false,
      persistAcrossSessions: true,
    }]);
  }
}

async function init() {
  [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { currentOrigin = new URL(currentTab.url).origin; } catch { currentOrigin = ""; }
  originNode.textContent = currentOrigin || "Trang hiện tại không phải website HTTP/HTTPS.";
  const stored = await chrome.storage.local.get(allowedKey);
  const origins = Array.isArray(stored[allowedKey]) ? stored[allowedKey] : defaults;
  const allowed = isOriginAllowed(currentOrigin, origins);
  const supported = currentOrigin.startsWith("http://") || currentOrigin.startsWith("https://");
  allowButton.hidden = !supported || allowed;
  removeButton.hidden = !allowed || isLocal(currentOrigin);
  statusNode.textContent = allowed ? "Trang này được phép dùng Extension." : "Trang này chưa được phép dùng Extension.";
}

allowButton.addEventListener("click", async () => {
  if (!currentOrigin) return;
  try {
    if (!isLocal(currentOrigin)) {
      const granted = await chrome.permissions.request({ origins: [permissionPattern(currentOrigin)] });
      if (!granted) {
        statusNode.textContent = "Chrome chưa cấp quyền cho domain này.";
        return;
      }
    }
    const stored = await chrome.storage.local.get(allowedKey);
    const origins = [...new Set([...(stored[allowedKey] || defaults), currentOrigin])];
    await chrome.storage.local.set({ [allowedKey]: origins });
    await updateBridgeScripts(origins);
    if (currentTab?.id != null) {
      await chrome.scripting.executeScript({ target: { tabId: currentTab.id }, files: ["content_bridge.js"] });
    }
    statusNode.textContent = "Đã cho phép trang này. Tải lại Web App nếu chưa kết nối.";
    allowButton.hidden = true;
    removeButton.hidden = isLocal(currentOrigin);
  } catch (cause) {
    statusNode.textContent = cause.message || "Không cấp được quyền cho trang này.";
  }
});

removeButton.addEventListener("click", async () => {
  const stored = await chrome.storage.local.get(allowedKey);
  const origins = (stored[allowedKey] || defaults).filter((origin) => origin !== currentOrigin);
  await chrome.storage.local.set({ [allowedKey]: origins });
  await chrome.permissions.remove({ origins: [permissionPattern(currentOrigin)] });
  await updateBridgeScripts(origins);
  statusNode.textContent = "Đã gỡ quyền trang này.";
  removeButton.hidden = true;
  allowButton.hidden = false;
});

loginButton.addEventListener("click", () => {
  chrome.tabs.create({ url: "https://muse.ai/", active: true });
});

void init();
