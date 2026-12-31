(() => {
  const CHANNEL = "muse-extension-webapp";
  const RESPONSE_CHANNEL = "muse-extension-bridge";

  function request(request, onProgress, timeoutMs = 390000) {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timeout = setTimeout(() => {
        window.removeEventListener("message", onMessage);
        window.postMessage({ channel: CHANNEL, id, type: "cancel" }, location.origin);
        reject(Object.assign(new Error("Không nhận được phản hồi từ Muse Extension."), { code: "EXTENSION_TIMEOUT" }));
      }, timeoutMs);

      function onMessage(event) {
        if (event.source !== window || event.origin !== location.origin) return;
        const message = event.data;
        if (message?.channel !== RESPONSE_CHANNEL || message.id !== id) return;
        if (message.type === "progress") {
          onProgress?.(message.progress);
          return;
        }
        clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        if (message.type === "result") resolve(message.result);
        else reject(Object.assign(new Error(message.error?.message || "Muse Extension gặp lỗi."), {
          code: message.error?.code || "MUSE_EXTENSION_ERROR",
        }));
      }

      window.addEventListener("message", onMessage);
      window.postMessage({ channel: CHANNEL, id, request }, location.origin);
    });
  }

  async function fileToReference(file) {
    if (!(file instanceof Blob)) throw new TypeError("fileToReference cần một File hoặc Blob.");
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      throw Object.assign(new Error("Ảnh tham chiếu phải là PNG, JPEG hoặc WebP."), { code: "INVALID_REFERENCE" });
    }
    if (file.size > 8_000_000) {
      throw Object.assign(new Error("Mỗi ảnh tham chiếu phải nhỏ hơn 8 MB."), { code: "REFERENCE_TOO_LARGE" });
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("Không đọc được ảnh."));
      reader.readAsDataURL(file);
    });
    return { name: file.name || "reference-image", mime: file.type || "image/png", dataUrl };
  }

  window.MuseExtension = Object.freeze({
    ping: () => request({ type: "ping" }, undefined, 25000),
    openLogin: () => request({ type: "openLogin" }, undefined, 10000),
    generateImage: ({ prompt, size = "1:1", referenceImages = [], focusMuse = false, onProgress } = {}) =>
      request({ type: "generateImage", prompt, size, referenceImages, focusMuse }, onProgress),
    fileToReference,
  });
})();
