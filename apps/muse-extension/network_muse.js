(() => {
  if (window.__museImageNetworkWatch) return;
  window.__museImageNetworkWatch = true;

  const CONTROL = "muse-image-network-control";
  const CANDIDATE = "muse-image-network-candidate";
  let requestId = null;
  const seen = new Set();

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin || event.data?.channel !== CONTROL) return;
    if (event.data.action === "start" && typeof event.data.requestId === "string") {
      requestId = event.data.requestId;
      seen.clear();
    } else if (event.data.action === "stop" && event.data.requestId === requestId) {
      requestId = null;
      seen.clear();
    }
  });

  function emit(url) {
    if (!requestId || typeof url !== "string" || url.length > 12000 || seen.has(url)) return;
    if (!/^(https?:\/\/|blob:|data:image\/(?:png|jpeg|webp);base64,)/i.test(url)) return;
    seen.add(url);
    window.postMessage({ channel: CANDIDATE, requestId, url }, location.origin);
  }

  function inspect(value, key = "", depth = 0) {
    if (!requestId || depth > 7) return;
    if (typeof value === "string") {
      if (/image|media|attachment|file|src|url|download/i.test(key)) emit(value);
      for (const match of value.matchAll(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g)) emit(match[1]);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 100)) inspect(item, key, depth + 1);
    } else if (value && typeof value === "object") {
      for (const [childKey, childValue] of Object.entries(value).slice(0, 100)) {
        inspect(childValue, childKey, depth + 1);
      }
    }
  }

  function inspectText(text) {
    if (!requestId || typeof text !== "string" || text.length > 2_000_000) return;
    try { inspect(JSON.parse(text)); } catch {
      for (const line of text.split("\n")) {
        if (line.startsWith("data:")) {
          try { inspect(JSON.parse(line.slice(5).trim())); } catch { /* Not a JSON event. */ }
        }
      }
    }
  }

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    return originalFetch.apply(this, args).then((response) => {
      const type = response.headers.get("content-type") || "";
      if (requestId && /json|event-stream/i.test(type)) {
        const copy = response.clone();
        if (/event-stream/i.test(type) && copy.body) {
          void (async () => {
            const reader = copy.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            try {
              while (requestId) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() || "";
                for (const line of lines) inspectText(line);
                if (buffer.length > 2_000_000) buffer = "";
              }
            } catch { /* The page may close its stream. */ }
            finally { reader.cancel().catch(() => {}); }
          })();
        } else if (Number(response.headers.get("content-length") || 0) < 2_000_000) {
          copy.text().then(inspectText).catch(() => {});
        }
      }
      return response;
    });
  };

  const OriginalWebSocket = window.WebSocket;
  window.WebSocket = new Proxy(OriginalWebSocket, {
    construct(target, args, newTarget) {
      const socket = Reflect.construct(target, args, newTarget);
      socket.addEventListener("message", (event) => inspectText(event.data));
      return socket;
    },
  });

  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", () => {
      if (!requestId) return;
      if (this.responseType === "json") inspect(this.response);
      else if (!this.responseType || this.responseType === "text") inspectText(this.responseText);
    });
    return originalSend.apply(this, args);
  };
})();
