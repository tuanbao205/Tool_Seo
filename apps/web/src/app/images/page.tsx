"use client";

import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { z } from "zod";
import { Card, Pagination, Problem, Shell, TaskLoading, button, field, primary } from "../_components/ui";
import { ModelPicker } from "../writing/_components/model-picker";
import { callBe, errorMessage } from "../../lib/api/be-client";

const ImageRecordSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  mime: z.string(),
  model: z.string().nullable(),
  createdAt: z.string(),
});
const ImageListSchema = z.object({
  items: z.array(ImageRecordSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
const ImageSuggestionsSchema = z.object({
  brief: z.string(),
  suggestions: z.array(z.object({ title: z.string(), description: z.string() })).min(3).max(6),
});
const SiteImageSearchSchema = z.object({
  items: z.array(z.object({
    url: z.string(),
    previewUrl: z.string(),
    name: z.string(),
    alt: z.string(),
    product: z.string().nullable(),
    pageUrl: z.string().nullable(),
  })),
});
const SiteImageLookSchema = z.object({
  images: z.array(z.object({
    url: z.string(),
    mimeType: z.string().optional(),
    data: z.string().optional(),
    error: z.string().optional(),
  })),
});
type ImageRecord = z.infer<typeof ImageRecordSchema>;
type ImageSuggestion = z.infer<typeof ImageSuggestionsSchema>["suggestions"][number];
type HupunaImage = z.infer<typeof SiteImageSearchSchema>["items"][number];

const MUSE_HUPUNA_REFERENCE_PROMPT = `Ảnh Hupuna đính kèm chỉ là tham chiếu cấu trúc, không sao chép thiết kế gốc. Chỉ giữ loại sản phẩm, cấu trúc, tỉ lệ, chất liệu và cách mở nắp/ngăn; linh hoạt thay đổi màu sắc, họa tiết, vật phẩm và bối cảnh để tạo thiết kế mới, không làm quá giống ảnh tham chiếu. Nếu người dùng chỉ định tên, logo, màu hoặc chủ đề thì làm đúng theo chỉ định; nếu không, tự chọn thiết kế phù hợp nhưng không bịa chữ nhỏ hoặc thông tin thương hiệu khó đọc.

Nếu sản phẩm là hộp hoặc bao bì có ngăn chứa, sắp xếp vật phẩm phù hợp gọn đẹp theo từng ngăn, cố định khít trong khay định hình có hốc ôm sát từng vật phẩm và thêm đai giữ khi cần. Nếu sản phẩm không có ngăn chứa, không tự thêm hộp, khay hoặc vật phẩm bên trong. Thêm bối cảnh có bề mặt đặt sản phẩm, vải và đạo cụ tự nhiên ở rìa khung hình khi phù hợp với cảnh; giữ bố cục cân đối, không để nền trống hoặc sản phẩm lệch hẳn sang một bên.

Giữ tên sản phẩm, vật liệu, bao bì và chi tiết văn hóa Việt Nam bằng tiếng Việt. Chỉ dùng tiếng Anh ngắn gọn cho góc máy, ánh sáng, bố cục hoặc độ sâu trường ảnh khi hữu ích; không dịch toàn bộ mô tả hoặc lặp ý bằng hai ngôn ngữ. Photorealistic commercial photograph, muted natural colours, realistic material texture, soft natural light and shadows, clean editorial composition, no oversaturation, no 3D-render look, no watermark. Hãy trả ảnh được tạo dưới dạng tệp ảnh đính kèm trong chat, không chỉ mô tả bằng văn bản.`;

export default function ImagesPage() {
  const [prompt, setPrompt] = useState("");
  const [topic, setTopic] = useState("");
  const [brief, setBrief] = useState("");
  const [count, setCount] = useState(1);
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const [suggestions, setSuggestions] = useState<ImageSuggestion[]>([]);
  const [hupunaImages, setHupunaImages] = useState<HupunaImage[]>([]);
  const [selectedHupunaImageUrl, setSelectedHupunaImageUrl] = useState<string | null>(null);
  const [hupunaSearchQuery, setHupunaSearchQuery] = useState("");
  const [manualHupunaReference, setManualHupunaReference] = useState<File | null>(null);
  const [referencePickerOpen, setReferencePickerOpen] = useState(false);
  const [searchingHupuna, setSearchingHupuna] = useState(false);
  const [hupunaSearchError, setHupunaSearchError] = useState<string | null>(null);
  const [imagePage, setImagePage] = useState<z.infer<typeof ImageListSchema> | null>(null);
  const [imagePageSize, setImagePageSize] = useState(12);
  const [imageOffset, setImageOffset] = useState(0);
  const [imageSearch, setImageSearch] = useState("");
  const [imageQuery, setImageQuery] = useState("");
  const [museStatus, setMuseStatus] = useState<{
    connected: boolean;
    loginStatus: "authenticated" | "unauthenticated" | "unknown" | null;
    message: string;
  } | null>(null);
  const [checkingMuse, setCheckingMuse] = useState(false);
  const [imageProgress, setImageProgress] = useState<{ message: string; percent: number } | null>(null);
  const [editPrompts, setEditPrompts] = useState<Record<string, string>>({});
  const [editReferenceFiles, setEditReferenceFiles] = useState<Record<string, File[]>>({});
  const [loading, setLoading] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const images = imagePage?.items ?? [];

  useEffect(() => {
    const timer = window.setTimeout(() => setImageQuery(imageSearch.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [imageSearch]);

  const loadImages = useCallback(async () => {
    const params = new URLSearchParams({ limit: String(imagePageSize), offset: String(imageOffset) });
    if (imageQuery) params.set("q", imageQuery);
    setImagePage(await callBe(ImageListSchema, `images?${params.toString()}`));
  }, [imageOffset, imagePageSize, imageQuery]);

  const checkMuseExtension = useCallback(async () => {
    setCheckingMuse(true);
    try {
      if (!window.MuseExtension) {
        setMuseStatus({ connected: false, loginStatus: null, message: "Chưa cài Muse Extension. Hãy cài Extension rồi tải lại trang." });
        return;
      }
      const result = await window.MuseExtension.ping();
      const message = result.museAuth === "authenticated"
        ? "Muse Extension đã kết nối; tài khoản Muse đang đăng nhập."
        : result.museAuth === "unauthenticated"
          ? "Muse Extension đã kết nối nhưng bạn chưa đăng nhập Muse."
          : "Muse Extension đã kết nối nhưng chưa xác định được trạng thái đăng nhập.";
      setMuseStatus({ connected: true, loginStatus: result.museAuth, message });
    } catch (cause) {
      setMuseStatus({ connected: false, loginStatus: null, message: errorMessage(cause) });
    } finally {
      setCheckingMuse(false);
    }
  }, []);

  async function openMuseLogin() {
    try {
      await window.MuseExtension?.openLogin();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void loadImages().catch((cause) => setError(errorMessage(cause))), 0);
    return () => window.clearTimeout(timer);
  }, [loadImages]);

  async function searchHupunaImages(query = hupunaSearchQuery) {
    const normalized = query.trim().slice(0, 200);
    if (normalized.length < 2) {
      setHupunaSearchError("Nhập ít nhất 2 ký tự để tìm ảnh trên Hupuna.");
      return;
    }
    setHupunaSearchQuery(normalized);
    setSearchingHupuna(true);
    setHupunaSearchError(null);
    setHupunaImages([]);
    setSelectedHupunaImageUrl(null);
    try {
      const result = await callBe(SiteImageSearchSchema, `image-sources/site?q=${encodeURIComponent(normalized)}&limit=4`);
      setHupunaImages(result.items);
    } catch (cause) {
      setHupunaSearchError(errorMessage(cause));
    } finally {
      setSearchingHupuna(false);
    }
  }

  async function suggestScenes(provider: "default" | "gemini" = "default") {
    setSuggesting(true);
    setError(null);
    setSuggestions([]);
    setHupunaSearchQuery(topic.trim());
    setReferencePickerOpen(false);
    void searchHupunaImages(topic);
    try {
      const result = await callBe(ImageSuggestionsSchema, "images/suggestions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic, provider }),
      });
      setBrief(result.brief);
      setSuggestions(result.suggestions);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSuggesting(false);
    }
  }

  function encodePromptHeader(value: string) {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary);
  }

  async function saveMuseImage(result: MuseExtensionImage, imagePrompt: string) {
    const blob = await (await fetch(result.dataUrl)).blob();
    if (blob.size > 4 * 1024 * 1024) {
      throw new Error("Ảnh Muse vượt giới hạn lưu 4 MB. Hãy tạo lại ảnh ở kích thước nhỏ hơn.");
    }
    return callBe(ImageRecordSchema, "images/import", {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "x-image-mime": result.mime,
        "x-image-prompt": encodePromptHeader(imagePrompt),
      },
      body: await blob.arrayBuffer(),
    });
  }

  async function refreshAfterMuseSave() {
    setImageOffset(0);
    const params = new URLSearchParams({ limit: String(imagePageSize), offset: "0" });
    if (imageQuery) params.set("q", imageQuery);
    setImagePage(await callBe(ImageListSchema, `images?${params.toString()}`));
  }

  async function createMuseImages(imagePrompt: string, imageCount: number, references: MuseExtensionReference[] = []) {
    if (!window.MuseExtension) throw new Error("Chưa thấy Muse Extension. Hãy cài Extension và tải lại trang.");
    for (let index = 0; index < imageCount; index += 1) {
      setImageProgress({ message: `Đang gửi ảnh ${index + 1}/${imageCount} tới Muse…`, percent: 0 });
      const result = await window.MuseExtension.generateImage({
        prompt: imagePrompt,
        size: "1:1",
        referenceImages: references,
        onProgress: (progress) => {
          setImageProgress({
            message: imageCount > 1 ? `Ảnh ${index + 1}/${imageCount}: ${progress.message}` : progress.message,
            percent: Math.round(((index + (progress.percent ?? 0) / 100) / imageCount) * 100),
          });
        },
      });
      await saveMuseImage(result, imagePrompt);
      await refreshAfterMuseSave();
      setImageProgress({ message: `Đã tạo và lưu ảnh ${index + 1}/${imageCount}.`, percent: Math.round(((index + 1) / imageCount) * 100) });
    }
  }

  async function createImages(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (!window.MuseExtension) throw new Error("Chưa thấy Muse Extension. Hãy cài Extension và tải lại trang.");
      if (referenceFiles.length > 4) throw new Error("Chỉ chọn tối đa 4 ảnh tham chiếu.");
      const references = await Promise.all(referenceFiles.map((file) => window.MuseExtension!.fileToReference(file)));
      await createMuseImages(prompt.trim(), count, references);
    } catch (cause) {
      setImageProgress(null);
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  async function createSuggestedImage(suggestion: ImageSuggestion, includeReference = true) {
    setLoading(true);
    setError(null);
    try {
      const selectedImage = includeReference ? hupunaImages.find((image) => image.url === selectedHupunaImageUrl) : undefined;
      let reference: MuseExtensionReference | null = null;
      if (includeReference && manualHupunaReference) {
        if (!window.MuseExtension) throw new Error("Chưa thấy Muse Extension. Hãy cài Extension và tải lại trang.");
        reference = await window.MuseExtension.fileToReference(manualHupunaReference);
      } else if (selectedImage) {
        if (!window.MuseExtension) throw new Error("Chưa thấy Muse Extension. Hãy cài Extension và tải lại trang.");
        let referenceImage: z.infer<typeof SiteImageLookSchema>["images"][number] | undefined;
        for (const url of [...new Set([selectedImage.url, selectedImage.previewUrl])]) {
          const looked = await callBe(SiteImageLookSchema, "image-sources/look", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ urls: [url] }),
          });
          referenceImage = looked.images.find((image) => image.data && image.mimeType);
          if (referenceImage) break;
        }
        if (!referenceImage?.data || !referenceImage.mimeType) {
          throw new Error("Không tải được ảnh Hupuna đã chọn. Hãy chọn ảnh khác rồi thử lại.");
        }
        const binary = atob(referenceImage.data);
        const buffer = new ArrayBuffer(binary.length);
        const bytes = new Uint8Array(buffer);
        for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
        const extension = referenceImage.mimeType === "image/jpeg" ? "jpg" : referenceImage.mimeType.split("/")[1];
        const file = new File([buffer], `hupuna-product-reference.${extension}`, { type: referenceImage.mimeType });
        reference = await window.MuseExtension.fileToReference(file);
      }
      const referencePrompt = selectedImage
        ? MUSE_HUPUNA_REFERENCE_PROMPT
        : MUSE_HUPUNA_REFERENCE_PROMPT.replace("Ảnh Hupuna đính kèm", "Ảnh tham chiếu đính kèm");
      const imagePrompt = reference
        ? `${referencePrompt}\n\nCảnh cần tạo: ${suggestion.description}`
        : suggestion.description;
      await createMuseImages(imagePrompt, 1, reference ? [reference] : []);
    } catch (cause) {
      setImageProgress(null);
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  async function editImage(image: ImageRecord) {
    const editPrompt = editPrompts[image.id]?.trim();
    if (!editPrompt) return;
    setLoading(true);
    setError(null);
    try {
      if (!window.MuseExtension) throw new Error("Chưa thấy Muse Extension. Hãy cài Extension và tải lại trang.");
      const response = await fetch(`/api/be/images/generated/${encodeURIComponent(image.id)}/original`, { cache: "no-store" });
      if (!response.ok) throw new Error("Không tải được ảnh gốc để chỉnh sửa.");
      const additionalFiles = editReferenceFiles[image.id] ?? [];
      if (additionalFiles.length > 3) throw new Error("Chỉ chọn tối đa 3 ảnh tham chiếu bổ sung.");
      const reference = await window.MuseExtension.fileToReference(await response.blob());
      const additionalReferences = await Promise.all(additionalFiles.map((file) => window.MuseExtension!.fileToReference(file)));
      const imagePrompt = `Edit the first attached image according to this request: ${editPrompt}. Use any remaining attached images as visual references. Preserve the product identity and all details not explicitly changed.`;
      setImageProgress({ message: "Đang gửi ảnh gốc tới Muse…", percent: 0 });
      const result = await window.MuseExtension.generateImage({
        prompt: imagePrompt,
        size: "1:1",
        referenceImages: [reference, ...additionalReferences],
        onProgress: (progress) => setImageProgress({ message: progress.message, percent: progress.percent ?? 0 }),
      });
      await saveMuseImage(result, `Chỉnh từ ảnh ${image.id}: ${editPrompt}`);
      await refreshAfterMuseSave();
      setImageProgress({ message: "Đã tạo và lưu phiên bản chỉnh sửa.", percent: 100 });
    } catch (cause) {
      setImageProgress(null);
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell title="Thư viện ảnh AI" description="Tạo và lưu ảnh độc lập; có thể liên kết với bài viết sau.">
      <Script src="/muse-extension/muse-client.js" strategy="afterInteractive" onReady={() => void checkMuseExtension()} />
      {error && <Problem message={error} />}
      <Card title="Kết nối Muse Extension">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={museStatus?.connected
              ? museStatus.loginStatus === "authenticated" ? "text-sm text-ok" : "text-sm text-warn"
              : checkingMuse ? "text-sm text-muted" : "text-sm text-danger"}>
              {checkingMuse ? "Đang kiểm tra Extension và trạng thái Muse…" : museStatus?.message ?? "Chưa kiểm tra Muse Extension."}
            </p>
            <p className="mt-1 text-xs text-muted">
              {!museStatus?.connected
                ? "Cài Muse Image Bridge, cấp quyền domain trong popup Extension rồi tải lại trang."
                : "Nếu chưa đăng nhập, mở Muse để đăng nhập bằng tài khoản cá nhân."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {museStatus?.connected && museStatus.loginStatus !== "authenticated" && (
              <button className={primary} type="button" onClick={() => void openMuseLogin()}>
                Mở Muse để đăng nhập
              </button>
            )}
            <button className={button} type="button" disabled={checkingMuse} onClick={() => void checkMuseExtension()}>
              Kiểm tra lại
            </button>
          </div>
        </div>
        <details className="mt-3 border-t border-line pt-3 text-sm">
          <summary className="cursor-pointer font-medium text-text">Hướng dẫn cài Muse Extension</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li><a className="text-accent underline" href="/muse-image-bridge.zip" download="muse-image-bridge.zip">Tải ZIP Muse Image Bridge</a> rồi giải nén vào một thư mục cố định.</li>
            <li>Mở <code>chrome://extensions</code>, bật Developer mode, chọn Load unpacked rồi chọn thư mục vừa giải nén có file <code>manifest.json</code>. Không chọn file ZIP.</li>
            <li>Mở <a className="text-accent underline" href="https://muse.ai/" target="_blank" rel="noreferrer">muse.ai</a> và đăng nhập tài khoản Muse.</li>
            <li>Trên domain production, bấm biểu tượng Extension, chọn <strong>Cho phép trang này</strong> và chấp nhận quyền Chrome. Localhost đã được cho phép sẵn.</li>
            <li>Tải lại trang này. Khi có bản mới, tải ZIP mới, giải nén đè vào thư mục đã cài, reload Extension tại <code>chrome://extensions</code> rồi tải lại Web App.</li>
          </ol>
          <p className="mt-2 text-xs text-muted">Muse mở cửa sổ riêng ở nền khi tạo ảnh. Bạn có thể mở cửa sổ này để xem quá trình; giữ Web App mở đến khi ảnh được lưu.</p>
          <p className="mt-2 text-xs text-muted">Không cần chạy Python muse2api. Nếu không kết nối được, hãy kiểm tra Extension đang bật và domain đã được cấp quyền.</p>
        </details>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
      <Card title="AI gợi ý cảnh ảnh">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            Chủ đề hoặc từ khóa
            <input
              className={field}
              value={topic}
              disabled={suggesting || searchingHupuna}
              onChange={(event) => {
                setTopic(event.target.value);
                setHupunaSearchQuery(event.target.value);
                setBrief("");
                setSuggestions([]);
                setHupunaImages([]);
                setSelectedHupunaImageUrl(null);
                setManualHupunaReference(null);
                setReferencePickerOpen(false);
                setHupunaSearchError(null);
              }}
              maxLength={2000}
              placeholder="Ví dụ: khay xốp PE định hình"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <ModelPicker compact disabled={suggesting || searchingHupuna} />
            <button className={primary} type="button" disabled={suggesting || searchingHupuna || loading || topic.trim().length < 3} onClick={() => void suggestScenes()}>
              {suggesting ? "AI đang lên ý tưởng…" : "Tạo gợi ý cảnh ảnh"}
            </button>
            <button className={button} type="button" disabled={suggesting || searchingHupuna || loading || topic.trim().length < 3} onClick={() => void suggestScenes("gemini")}>
              {suggesting ? "Gemini đang xử lý…" : "Dùng Gemini riêng"}
            </button>
          </div>
          {suggesting && <TaskLoading label="Đang viết gợi ý cảnh ảnh…" />}
          <section className="rounded-lg border border-line bg-raised p-3" aria-label="Ảnh tham chiếu">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Ảnh tham chiếu</p>
                <p className="text-xs text-muted">
                  {searchingHupuna ? "Đang tìm trên Hupuna…" : manualHupunaReference ? `Đang dùng ảnh tải lên: ${manualHupunaReference.name}` : selectedHupunaImageUrl ? `Đang chọn: ${hupunaImages.find((image) => image.url === selectedHupunaImageUrl)?.product || hupunaImages.find((image) => image.url === selectedHupunaImageUrl)?.name || "Ảnh Hupuna"}` : hupunaImages.length ? `${hupunaImages.length} ảnh Hupuna tìm được · chưa chọn ảnh` : hupunaSearchError ? "Tìm ảnh bị lỗi · mở để thử lại" : hupunaSearchQuery.trim().length >= 2 ? "Không tìm thấy ảnh · mở để đổi từ khóa" : "Tùy chọn · chưa chọn ảnh tham chiếu"}
                </p>
              </div>
              <div className="flex gap-2">
                <button className={button} type="button" onClick={() => setReferencePickerOpen((open) => !open)}>
                  {referencePickerOpen ? "Thu gọn" : hupunaImages.length ? `Chọn ảnh (${hupunaImages.length})` : "Tìm ảnh"}
                </button>
                {(selectedHupunaImageUrl || manualHupunaReference) && (
                  <button className={button} type="button" onClick={() => { setSelectedHupunaImageUrl(null); setManualHupunaReference(null); }}>
                    Bỏ chọn
                  </button>
                )}
              </div>
            </div>
            {referencePickerOpen && (
              <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <label className="flex flex-1 flex-col gap-1.5 text-sm">
                    Từ khóa tìm ảnh Hupuna
                    <input className={field} value={hupunaSearchQuery} disabled={searchingHupuna} onChange={(event) => { setHupunaSearchQuery(event.target.value); setHupunaImages([]); setSelectedHupunaImageUrl(null); setHupunaSearchError(null); }} maxLength={200} placeholder="Ví dụ: hộp nắp gài" />
                  </label>
                  <button className={button} type="button" disabled={searchingHupuna || hupunaSearchQuery.trim().length < 2} onClick={() => void searchHupunaImages()}>
                    {searchingHupuna ? "Đang tìm…" : "Tìm lại"}
                  </button>
                </div>
                {hupunaSearchError && <p className="text-sm text-warn">Không tìm được ảnh: {hupunaSearchError}</p>}
                {!searchingHupuna && !hupunaSearchError && hupunaSearchQuery.trim().length >= 2 && hupunaImages.length === 0 && <p className="text-sm text-muted">Không có ảnh phù hợp. Hãy đổi từ khóa hoặc tải ảnh lên.</p>}
                {hupunaImages.length > 0 && (
                  <ul className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Ảnh sản phẩm trên Hupuna">
                    {hupunaImages.map((image) => {
                      const selected = image.url === selectedHupunaImageUrl;
                      const label = image.product || image.name || image.alt || "Ảnh sản phẩm Hupuna";
                      return (
                        <li key={image.url} className="w-24 shrink-0">
                          <button className={`flex w-full flex-col gap-1 rounded-lg border-2 p-1.5 text-left ${selected ? "border-accent bg-surface" : "border-line bg-surface"}`} type="button" aria-pressed={selected} onClick={() => { setSelectedHupunaImageUrl(image.url); setManualHupunaReference(null); }}>
                            <img className="aspect-square w-full rounded-md object-cover" src={image.previewUrl || image.url} alt={label} loading="lazy" />
                            <span className="line-clamp-2 text-xs">{label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <label className="flex flex-col gap-1.5 text-sm sm:max-w-sm">
                  Tải ảnh tham chiếu của bạn
                  <input className={field} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0] ?? null; setManualHupunaReference(file); if (file) setSelectedHupunaImageUrl(null); }} />
                </label>
              </div>
            )}
          </section>
          {brief && <details className="rounded-lg border border-line bg-surface px-3 py-2 text-sm"><summary className="cursor-pointer font-medium">Xem brief</summary><p className="mt-2 text-muted">{brief}</p></details>}
          {suggestions.length > 0 && (
            <ul className="flex flex-col gap-2">
              {suggestions.map((suggestion, index) => (
                <li key={`${suggestion.title}-${index}`} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
                  <h3 className="text-sm font-semibold">{suggestion.title}</h3>
                  <details className="text-sm text-muted"><summary className="cursor-pointer">Xem mô tả cảnh</summary><p className="mt-1">{suggestion.description}</p></details>
                  <div className="flex flex-wrap gap-2">
                    <button className={primary} type="button" disabled={loading || suggesting || searchingHupuna} onClick={() => void createSuggestedImage(suggestion)}>
                      Tạo ảnh
                    </button>
                    {(selectedHupunaImageUrl || manualHupunaReference) && <button className={button} type="button" disabled={loading || suggesting || searchingHupuna} onClick={() => void createSuggestedImage(suggestion, false)}>Tạo không dùng tham chiếu</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">AI dùng chủ đề bạn nhập để tự tạo brief và gợi ý; phần này chưa đọc hay liên kết với bài Writer.</p>
        </div>
      </Card>

      <Card title="Tạo ảnh mới">
        <p className="text-sm text-muted">Ảnh giống chụp thật do Muse tạo. Claude không tạo được loại ảnh này, chỉ gợi ý cảnh và viết mô tả ở mục trên.</p>
        <form className="flex flex-col gap-3" onSubmit={createImages}>
          <label className="flex flex-col gap-1.5 text-sm">
            Mô tả cảnh ảnh
            <textarea
              className={`${field} min-h-28 resize-y`}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              maxLength={2000}
              placeholder="Ví dụ: Khay xốp PE trắng định hình bảo vệ một sản phẩm điện tử, chụp cận cảnh trên nền sáng…"
              required
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            Ảnh tham chiếu (tùy chọn, tối đa 4 ảnh)
            <input
              className={field}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                if (files.length > 4) setError("Chỉ chọn tối đa 4 ảnh tham chiếu.");
                else setError(null);
                setReferenceFiles(files);
              }}
            />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1.5 text-sm">
              Số ảnh
              <select className={field} value={count} onChange={(event) => setCount(Number(event.target.value))}>
                {[1, 2, 3, 4].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <button className={primary} type="submit" disabled={loading || prompt.trim().length === 0}>
              {loading ? "Đang gửi yêu cầu…" : "Tạo ảnh AI"}
            </button>
          </div>
        </form>
      </Card>
      </div>

      {imageProgress && (
        <Card title={loading ? "Đang xử lý ảnh bằng Muse" : "Ảnh đã sẵn sàng"}>
          {loading ? (
            <TaskLoading label={imageProgress.message} progress={imageProgress.percent} />
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-ok" role="status">{imageProgress.message}</p>
              <div className="progress" role="progressbar" aria-label="Tiến độ tạo ảnh" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}>
                <div className="progress-fill" style={{ width: "100%" }} />
              </div>
            </div>
          )}
        </Card>
      )}

      <Card title="Ảnh đã tạo">
        <input
          type="search"
          value={imageSearch}
          onChange={(event) => {
            setImageSearch(event.target.value);
            setImageOffset(0);
          }}
          placeholder="Lọc ảnh theo mô tả/tên"
          aria-label="Lọc ảnh theo tên"
          className="field sm:max-w-md"
        />
        {images.length === 0 ? (
          <p className="text-sm text-muted">{imageQuery ? "Không tìm thấy ảnh phù hợp." : "Ảnh tạo độc lập sẽ xuất hiện tại đây."}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {images.map((image) => (
              <li key={image.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                <a href={`/api/be/images/generated/${encodeURIComponent(image.id)}`} target="_blank" rel="noreferrer">
                  <img
                    className="aspect-square w-full object-cover"
                    src={`/api/be/images/generated/${encodeURIComponent(image.id)}`}
                    alt={image.prompt}
                    loading="lazy"
                  />
                </a>
                <div className="flex flex-col gap-1.5 p-3 text-sm">
                  <p className="line-clamp-3">{image.prompt}</p>
                  <p className="text-xs text-muted">{image.model ?? image.mime} · {new Date(image.createdAt).toLocaleString("vi-VN")}</p>
                  <label className="mt-2 flex flex-col gap-1.5">
                    Chỉnh ảnh bằng AI
                    <textarea
                      className={`${field} min-h-20 resize-y`}
                      value={editPrompts[image.id] ?? ""}
                      onChange={(event) => setEditPrompts((current) => ({ ...current, [image.id]: event.target.value }))}
                      maxLength={2000}
                      placeholder="Ví dụ: đổi nền thành bàn gỗ sáng, giữ nguyên hình dáng và màu sản phẩm…"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm">
                    Ảnh tham chiếu bổ sung (tối đa 3 ảnh)
                    <input
                      className={field}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        if (files.length > 3) {
                          setError("Chỉ chọn tối đa 3 ảnh tham chiếu bổ sung.");
                          event.target.value = "";
                          return;
                        }
                        setError(null);
                        setEditReferenceFiles((current) => ({ ...current, [image.id]: files }));
                      }}
                    />
                    {(editReferenceFiles[image.id]?.length ?? 0) > 0 && (
                      <span className="text-xs text-muted">
                        {editReferenceFiles[image.id].map((file) => file.name).join(", ")}
                      </span>
                    )}
                  </label>
                  <button className={button} type="button" disabled={loading || !(editPrompts[image.id] ?? "").trim()} onClick={() => void editImage(image)}>
                    Tạo phiên bản chỉnh sửa
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {imagePage && <Pagination
          total={imagePage.total}
          page={Math.floor(imageOffset / imagePageSize)}
          pageSize={imagePageSize}
          onPageChange={(page) => setImageOffset(page * imagePageSize)}
          onPageSizeChange={(size) => {
            setImagePageSize(size);
            setImageOffset(0);
          }}
        />}
      </Card>
    </Shell>
  );
}
