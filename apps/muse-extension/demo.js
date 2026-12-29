const statusNode = document.querySelector("#status");
const detailsNode = document.querySelector("#details");
const resultNode = document.querySelector("#result");
const downloadNode = document.querySelector("#download");

document.querySelector("#ping").addEventListener("click", async () => {
  statusNode.textContent = "Đang kiểm tra…";
  try {
    const result = await MuseExtension.ping();
    statusNode.textContent = `Extension đang kết nối trên ${result.origin}.`;
  } catch (cause) {
    statusNode.textContent = `${cause.code || "ERROR"}: ${cause.message}`;
  }
});

document.querySelector("#generate").addEventListener("click", async () => {
  const button = document.querySelector("#generate");
  button.disabled = true;
  resultNode.hidden = true;
  downloadNode.hidden = true;
  detailsNode.textContent = "";
  try {
    const files = [...document.querySelector("#references").files];
    const referenceImages = await Promise.all(files.slice(0, 4).map(MuseExtension.fileToReference));
    const result = await MuseExtension.generateImage({
      prompt: document.querySelector("#prompt").value,
      size: document.querySelector("#size").value,
      referenceImages,
      onProgress: (progress) => {
        statusNode.textContent = `${progress.message} ${progress.percent ?? 0}%`;
      },
    });
    resultNode.src = result.dataUrl;
    resultNode.hidden = false;
    downloadNode.href = result.dataUrl;
    downloadNode.download = `muse-image.${result.mime === "image/jpeg" ? "jpg" : result.mime === "image/webp" ? "webp" : "png"}`;
    downloadNode.hidden = false;
    statusNode.textContent = "Muse đã tạo ảnh.";
  } catch (cause) {
    statusNode.textContent = `${cause.code || "ERROR"}: ${cause.message}`;
  } finally {
    button.disabled = false;
  }
});
