(() => {
  if (window.__museExtensionBridgeInstalled) return;
  window.__museExtensionBridgeInstalled = true;
  const ALLOWED_KEY = "allowedAppOrigins";
  const LOCAL_DEFAULTS = ["http://localhost", "http://127.0.0.1"];
  const pending = new Map();

  function reply(id, type, payload) {
    window.postMessage({ channel: "muse-extension-bridge", id, type, ...payload }, location.origin);
  }

  async function isAllowed() {
    const values = await chrome.storage.local.get(ALLOWED_KEY);
    const allowed = values[ALLOWED_KEY] || LOCAL_DEFAULTS;
    if (allowed.includes(location.origin)) return true;
    return location.protocol === "http:" && ["localhost", "127.0.0.1"].includes(location.hostname)
      && allowed.includes(`${location.protocol}//${location.hostname}`);
  }

  async function handleMessage(event) {
    if (event.source !== window || event.origin !== location.origin) return;
    const message = event.data;
    if (message?.channel !== "muse-extension-webapp" || typeof message.id !== "string") return;
    if (message.type === "cancel") {
      const port = pending.get(message.id);
      if (port) {
        pending.delete(message.id);
        port.disconnect();
      }
      return;
    }
    if (pending.has(message.id)) return;
    if (!await isAllowed()) {
      reply(message.id, "error", { error: { code: "APP_ORIGIN_NOT_ALLOWED", message: "Hãy cho phép domain này trong popup Muse Image Bridge." } });
      return;
    }

    const port = chrome.runtime.connect({ name: "muse-image-bridge" });
    pending.set(message.id, port);
    port.onMessage.addListener((response) => {
      if (response.requestId && response.requestId !== message.id) return;
      if (response.type === "progress") {
        reply(message.id, "progress", { progress: response.progress });
      } else if (response.type === "result") {
        reply(message.id, "result", { result: response.result });
        pending.delete(message.id);
        port.disconnect();
      } else if (response.type === "error") {
        reply(message.id, "error", { error: response.error });
        pending.delete(message.id);
        port.disconnect();
      }
    });
    port.onDisconnect.addListener(() => {
      if (pending.get(message.id) !== port) return;
      pending.delete(message.id);
      reply(message.id, "error", { error: { code: "EXTENSION_DISCONNECTED", message: "Muse Extension đã ngắt kết nối." } });
    });
    port.postMessage({
      requestId: message.id,
      type: message.request?.type,
      prompt: message.request?.prompt,
      size: message.request?.size,
      referenceImages: message.request?.referenceImages,
      focusMuse: Boolean(message.request?.focusMuse),
    });
  }

  window.addEventListener("message", (event) => {
    void handleMessage(event).catch((cause) => {
      const message = event.data;
      if (typeof message?.id !== "string") return;
      pending.delete(message.id);
      const invalidated = /extension context invalidated/i.test(cause?.message || "");
      reply(message.id, "error", {
        error: {
          code: invalidated ? "EXTENSION_CONTEXT_INVALIDATED" : "EXTENSION_BRIDGE_ERROR",
          message: invalidated
            ? "Muse Extension vừa được tải lại. Hãy tải lại trang Web App rồi thử lại."
            : "Muse Extension không thể kết nối. Hãy tải lại trang Web App rồi thử lại.",
        },
      });
    });
  });
})();
