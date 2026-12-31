(() => {
  if (window.__museImageBridgeInstalled) return;
  window.__museImageBridgeInstalled = true;

  const INPUT = "textarea";
  const BUBBLE = 'div[class*="hatch-agent-bubble-bg"]';
  const ATTACHMENT = '[data-testid^="hatch-chat-attachment-presentation-"]';
  const APPROVAL = '[data-testid="hatch-inline-approval-card"]';
  const LOGIN_HINTS = ["log in", "sign in", "create an account", "use another account"];
  const QUOTA_HINTS = ["out of credits", "usage limit", "limit reached", "token limit"];
  const generations = new Map();
  let activeNetworkRequestId = null;
  let networkCandidates = [];

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (data?.channel !== "muse-image-network-candidate" || data.requestId !== activeNetworkRequestId) return;
    if (typeof data.url === "string" && !networkCandidates.includes(data.url)) networkCandidates.push(data.url);
  });

  const pause = (ms, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error("Yêu cầu tạo ảnh đã bị hủy."), { code: "REQUEST_CANCELLED" }));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(Object.assign(new Error("Yêu cầu tạo ảnh đã bị hủy."), { code: "REQUEST_CANCELLED" }));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  const emitProgress = (requestId, phase, message, percent) => {
    chrome.runtime.sendMessage({
      target: "muse-image-bridge-progress",
      requestId,
      progress: { phase, message, percent },
    }).catch(() => {});
  };

  function pageState() {
    const body = document.body?.innerText || "";
    const input = document.querySelector(INPUT);
    return {
      ready: document.readyState === "complete" && !!input,
      hasInput: !!input,
      path: location.pathname,
      head: body.slice(0, 1200),
      bodyTail: body.slice(-4000),
      bubbles: [...document.querySelectorAll(BUBBLE)],
      attachments: [...document.querySelectorAll(ATTACHMENT)].map((node) => {
        const image = node.querySelector("img");
        return image ? { src: image.currentSrc || image.src || "" } : { src: "" };
      }),
      generating: !!document.querySelector('button[aria-label*="Stop" i]'),
    };
  }

  async function waitForFreshThread(signal) {
    const deadline = Date.now() + 35000;
    while (Date.now() < deadline) {
      if (signal.aborted) throw Object.assign(new Error("Yêu cầu tạo ảnh đã bị hủy."), { code: "REQUEST_CANCELLED" });
      const state = pageState();
      if (LOGIN_HINTS.some((hint) => state.head.toLowerCase().includes(hint))) {
        throw Object.assign(new Error("Bạn cần đăng nhập Muse trong tab trình duyệt rồi thử lại."), { code: "AUTH_REQUIRED" });
      }
      if (state.ready && state.path === "/thread/new" && state.bubbles.length === 0) return state;
      await pause(250, signal);
    }
    const state = pageState();
    if (LOGIN_HINTS.some((hint) => state.head.toLowerCase().includes(hint))) {
      throw Object.assign(new Error("Bạn cần đăng nhập Muse trong tab trình duyệt rồi thử lại."), { code: "AUTH_REQUIRED" });
    }
    throw Object.assign(new Error("Muse chưa sẵn sàng. Hãy mở muse.ai, đăng nhập rồi thử lại."), { code: "MUSE_PAGE_NOT_READY" });
  }

  function setPrompt(prompt) {
    const textarea = document.querySelector(INPUT);
    if (!textarea) throw Object.assign(new Error("Không tìm thấy ô nhập prompt trên Muse."), { code: "AUTH_REQUIRED" });
    textarea.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    setter.call(textarea, prompt);
    textarea.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: prompt }));
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function attachImages(images, signal) {
    if (!images.length) return;
    const input = document.querySelector('input[type="file"]');
    if (!input) throw Object.assign(new Error("Muse không hiển thị ô đính kèm ảnh."), { code: "REFERENCE_ATTACH_FAILED" });
    const data = new DataTransfer();
    for (const [index, item] of images.entries()) {
      const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(item.dataUrl || "");
      if (!match) throw Object.assign(new Error("Định dạng ảnh tham chiếu không hợp lệ."), { code: "INVALID_REFERENCE" });
      const binary = atob(match[2]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const extension = match[1].split("/")[1].replace("jpeg", "jpg");
      data.items.add(new File([bytes], item.name || `reference-${index + 1}.${extension}`, { type: match[1] }));
    }
    input.files = data.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await pause(800, signal);
  }

  function isButtonReady(node) {
    if (!node || node.disabled || node.getAttribute("aria-disabled") === "true") return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findSendButton(textarea, form, allowFallback = false) {
    const directSend = [...document.querySelectorAll('button[data-pel-click="chat_send_message"], [data-pel-click="chat_send_message"]')]
      .find((node) => isButtonReady(node));
    if (directSend) return directSend;

    const inputRect = textarea.getBoundingClientRect();
    const excludePattern = /attach|upload|file|stop|microphone|mic|voice|record|model|aspect|ratio|setting|menu|close|clear|remove|delete|cancel/i;
    const sendPattern = /send|submit|gửi|发送|送信/i;
    const scopes = form ? [form, document] : [document];
    for (const scope of scopes) {
      const candidates = [...scope.querySelectorAll("button,[role=button]")].filter((node) => {
        if (!isButtonReady(node)) return false;
        const label = `${node.getAttribute("aria-label") || ""} ${node.getAttribute("data-testid") || ""} ${node.getAttribute("title") || ""} ${node.getAttribute("data-pel-click") || ""} ${node.innerText || ""}`;
        return !excludePattern.test(label);
      });
      const named = candidates.find((node) => {
        const label = `${node.getAttribute("aria-label") || ""} ${node.getAttribute("data-testid") || ""} ${node.getAttribute("title") || ""} ${node.getAttribute("data-pel-click") || ""} ${node.innerText || ""}`;
        return sendPattern.test(label);
      });
      if (named) return named;
      const submitBtn = candidates.find((node) => node.matches('button[type="submit"]'));
      if (submitBtn) return submitBtn;
    }
    if (!allowFallback) return null;
    const nearInput = [...document.querySelectorAll("button,[role=button]")].filter((node) => {
      if (!isButtonReady(node)) return false;
      const label = `${node.getAttribute("aria-label") || ""} ${node.getAttribute("data-testid") || ""} ${node.getAttribute("title") || ""} ${node.getAttribute("data-pel-click") || ""} ${node.innerText || ""}`;
      if (excludePattern.test(label)) return false;
      const rect = node.getBoundingClientRect();
      return rect.left <= inputRect.right + 120 && rect.right >= inputRect.right - 220
        && rect.top <= inputRect.bottom + 120 && rect.bottom >= inputRect.top - 40;
    });
    return nearInput.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0] || null;
  }

  async function waitUntilSent(sent, timeoutMs, signal) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (sent()) return true;
      await pause(150, signal);
    }
    return sent();
  }

  async function clickSend(signal) {
    const textarea = document.querySelector(INPUT);
    if (!textarea) throw Object.assign(new Error("Không tìm thấy ô nhập prompt trên Muse."), { code: "AUTH_REQUIRED" });
    const form = textarea.closest("form");
    const bubbleCount = document.querySelectorAll(BUBBLE).length;
    const sent = () => !textarea.isConnected || !textarea.value.trim() || document.querySelectorAll(BUBBLE).length > bubbleCount;

    const buttonDeadline = Date.now() + 3500;
    let button = null;
    while (Date.now() < buttonDeadline) {
      button = findSendButton(textarea, form, false);
      if (button) break;
      await pause(150, signal);
    }
    if (!button) button = findSendButton(textarea, form, true);

    if (button) {
      button.click();
      if (await waitUntilSent(sent, 800, signal)) return;
    }

    if (form && typeof form.requestSubmit === "function") {
      try { form.requestSubmit(); } catch { /* Ignore invalid form submission state. */ }
      if (await waitUntilSent(sent, 800, signal)) return;
    }

    textarea.focus();
    const enterInit = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
    textarea.dispatchEvent(new KeyboardEvent("keydown", enterInit));
    textarea.dispatchEvent(new KeyboardEvent("keypress", enterInit));
    textarea.dispatchEvent(new KeyboardEvent("keyup", enterInit));

    if (await waitUntilSent(sent, 5000, signal)) return;
    throw Object.assign(new Error("Muse không nhận được lệnh gửi prompt. Hãy kiểm tra tab Muse rồi thử lại."), { code: "MUSE_SEND_FAILED" });
  }

  function denyApprovals() {
    for (const card of document.querySelectorAll(APPROVAL)) {
      const button = [...card.querySelectorAll("button,[role=button]")]
        .find((node) => /^(deny|decline|reject|don't allow)$/i.test((node.innerText || "").trim()));
      if (button && !button.disabled) button.click();
    }
  }

  function lastBubbleMedia() {
    const bubbles = [...document.querySelectorAll(BUBBLE)];
    const bubble = bubbles.at(-1);
    if (!bubble) return [];
    const links = [];
    const add = (url) => { if (url && !links.includes(url)) links.push(url); };
    bubble.querySelectorAll("img,video,source").forEach((node) => add(node.currentSrc || node.src || ""));
    bubble.querySelectorAll("a[href]").forEach((node) => add(node.href));
    const matcher = /https?:\/\/[^\s)<>"']+/g;
    for (const url of (bubble.innerText || "").match(matcher) || []) add(url);
    return links;
  }

  async function fetchDataUrl(url, signal) {
    const response = await fetch(url, { credentials: "include", signal });
    if (!response.ok) throw new Error(`Muse trả HTTP ${response.status} khi tải ảnh.`);
    const blob = await response.blob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    let mime = blob.type || "image/png";
    if (bytes[0] === 0x89 && bytes[1] === 0x50) mime = "image/png";
    else if (bytes[0] === 0xff && bytes[1] === 0xd8) mime = "image/jpeg";
    else if (bytes.length > 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") mime = "image/webp";
    if (!/^image\/(png|jpeg|webp)$/i.test(mime)) throw new Error("Muse trả về nội dung không phải ảnh PNG, JPEG hoặc WebP.");
    return { dataUrl: `data:${mime};base64,${btoa(binary)}`, mime };
  }

  async function findGeneratedImage(baseAttachmentCount, signal) {
    const state = pageState();
    for (const attachment of state.attachments.slice(baseAttachmentCount)) {
      if (attachment.src) {
        try { return await fetchDataUrl(attachment.src, signal); } catch (cause) {
          if (signal.aborted) throw cause;
          /* Try links in the final reply. */
        }
      }
    }
    for (const url of lastBubbleMedia()) {
      try { return await fetchDataUrl(url, signal); } catch (cause) {
        if (signal.aborted) throw cause;
        /* Continue to the next candidate. */
      }
    }
    for (const url of networkCandidates) {
      try { return await fetchDataUrl(url, signal); } catch (cause) {
        if (signal.aborted) throw cause;
        /* Wait for a usable media URL. */
      }
    }
    return null;
  }

  async function generate(request, signal) {
    const ready = await waitForFreshThread(signal);
    if (!ready.hasInput) throw Object.assign(new Error("Bạn cần đăng nhập Muse trong tab trình duyệt rồi thử lại."), { code: "AUTH_REQUIRED" });
    const references = Array.isArray(request.referenceImages) ? request.referenceImages : [];
    emitProgress(request.requestId, "reference", references.length ? "Đang đính ảnh tham chiếu…" : "Đang chuẩn bị prompt…", 15);
    await attachImages(references, signal);
    if (signal.aborted) throw Object.assign(new Error("Yêu cầu tạo ảnh đã bị hủy."), { code: "REQUEST_CANCELLED" });
    const baseAttachmentCount = pageState().attachments.length;
    const aspectRatio = request.size || "1:1";
    const prompt = `Generate an image (aspect ratio ${aspectRatio}). Keep Vietnamese product, material, packaging, and cultural terms in the user's scene in Vietnamese. Use concise English only for camera, lighting, composition, or depth-of-field directions when useful; do not translate the whole scene or repeat details in both languages. Scene: ${request.prompt}`;
    networkCandidates = [];
    activeNetworkRequestId = request.requestId;
    window.postMessage({ channel: "muse-image-network-control", action: "start", requestId: request.requestId }, location.origin);
    setPrompt(prompt);
    await clickSend(signal);
    emitProgress(request.requestId, "generate", "Muse đang tạo ảnh…", 25);

    const deadline = Date.now() + 360000;
    let askedAgain = false;
    let lastProgress = 0;
    while (Date.now() < deadline) {
      if (signal.aborted) throw Object.assign(new Error("Yêu cầu tạo ảnh đã bị hủy."), { code: "REQUEST_CANCELLED" });
      denyApprovals();
      const state = pageState();
      const text = `${state.bodyTail} ${state.bubbles.at(-1)?.innerText || ""}`.toLowerCase();
      if (QUOTA_HINTS.some((hint) => text.includes(hint))) {
        throw Object.assign(new Error("Tài khoản Muse đã hết quota hoặc chạm giới hạn sử dụng."), { code: "QUOTA_EXCEEDED" });
      }
      const result = await findGeneratedImage(baseAttachmentCount, signal);
      if (result) {
        emitProgress(request.requestId, "complete", "Đã nhận ảnh từ Muse.", 100);
        return result;
      }
      const elapsed = 360000 - (deadline - Date.now());
      if (!askedAgain && elapsed > 20000 && !state.generating && state.bubbles.length > 0) {
        askedAgain = true;
        setPrompt("Please provide the generated image as an image attachment in this chat. Do not only describe it.");
        await clickSend(signal);
        emitProgress(request.requestId, "retry", "Muse chỉ trả lời bằng chữ; đang yêu cầu ảnh thêm một lần…", 55);
      }
      if (Date.now() - lastProgress > 1800) {
        lastProgress = Date.now();
        emitProgress(request.requestId, "generate", "Đang chờ Muse hoàn tất ảnh…", Math.min(92, 25 + Math.floor(elapsed / 5000)));
      }
      await pause(1200, signal);
    }
    throw Object.assign(new Error("Muse chưa trả ảnh trong 6 phút."), { code: "MUSE_GENERATION_TIMEOUT" });
  }

  async function checkLogin() {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const state = pageState();
      if (state.hasInput) return "authenticated";
      if (LOGIN_HINTS.some((hint) => state.head.toLowerCase().includes(hint))) return "unauthenticated";
      await pause(250);
    }
    return "unknown";
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.target !== "muse-image-bridge") return false;
    if (message.action === "cancelGeneration") {
      const controller = generations.get(message.requestId);
      if (controller) {
        controller.abort();
        const stopButton = document.querySelector('button[aria-label*="Stop" i]');
        if (stopButton && !stopButton.disabled) stopButton.click();
      }
      sendResponse({ ok: true });
      return false;
    }
    if (message.action === "authStatus") {
      checkLogin().then(
        (loginStatus) => sendResponse({ ok: true, loginStatus }),
        () => sendResponse({ ok: false, code: "MUSE_STATUS_FAILED", message: "Không đọc được trạng thái đăng nhập Muse." }),
      );
      return true;
    }
    if (message.action !== "generateImage") return false;
    const controller = new AbortController();
    generations.set(message.requestId, controller);
    generate(message, controller.signal).then(
      (result) => sendResponse({ ok: true, ...result }),
      (cause) => sendResponse({ ok: false, code: cause.code || "MUSE_GENERATION_FAILED", message: cause.message || "Muse chưa tạo được ảnh." }),
    ).finally(() => {
      window.postMessage({ channel: "muse-image-network-control", action: "stop", requestId: message.requestId }, location.origin);
      if (activeNetworkRequestId === message.requestId) activeNetworkRequestId = null;
      networkCandidates = [];
      if (generations.get(message.requestId) === controller) generations.delete(message.requestId);
    });
    return true;
  });
})();
