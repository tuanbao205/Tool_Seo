# Muse Image Bridge

Chrome Extension Manifest V3 tạo ảnh bằng phiên Muse đang đăng nhập trong Chrome. Extension chạy automation trong tab `muse.ai`; không gọi Python gateway, không lưu cookie hay API key. Prompt và ảnh tham chiếu đi trực tiếp từ Web App tới tab Muse trong trình duyệt; sau khi tạo, Web App gửi ảnh kết quả tới Writer để lưu vào thư viện.

## Cài Extension trên Chrome

### Cài lần đầu

1. Tải `muse-image-bridge.zip` từ mục **Hướng dẫn cài Muse Extension** trên Web App rồi giải nén vào một thư mục cố định trên máy.
2. Trên Chrome, mở `chrome://extensions` rồi bật **Developer mode** ở góc trên bên phải.
3. Chọn **Load unpacked** rồi chọn thư mục vừa giải nén — thư mục này phải chứa file `manifest.json` ngay bên trong. Không chọn file ZIP.
4. Kiểm tra thẻ **Muse Image Bridge** xuất hiện và đang bật.
5. Mở `https://muse.ai/` và đăng nhập tài khoản Muse cá nhân trong Chrome.
6. Mở Web App:
   - Với `http://localhost` hoặc `http://127.0.0.1`, Extension đã được cho phép sẵn.
   - Với domain production, mở Web App, bấm biểu tượng Extension trên thanh công cụ Chrome rồi chọn **Cho phép trang này**. Chấp nhận hộp thoại quyền của Chrome.
7. Tải lại tab Web App. Vào **Thư viện ảnh AI** và kiểm tra trạng thái Extension đã kết nối.

Khi tạo ảnh, Extension mở một cửa sổ Muse riêng phía sau Web App và tái sử dụng cửa sổ này cho các ảnh tiếp theo. Bạn có thể mở cửa sổ Muse để xem quá trình; giữ cả cửa sổ Muse và Web App mở cho đến khi ảnh được lưu. Không thu nhỏ cửa sổ Muse trong khi tạo ảnh.

### Cập nhật Extension

1. Tải ZIP mới từ Web App và giải nén đè vào thư mục Extension đã cài. Nếu chọn thư mục khác, hãy xóa bản cài cũ rồi dùng **Load unpacked** để chọn thư mục mới.
2. Mở `chrome://extensions` và bấm nút **Reload** trên thẻ Muse Image Bridge.
3. Tải lại tab Web App để trang kết nối lại với Extension.

Nếu Web App báo không nhận được phản hồi, hãy kiểm tra Extension đang bật, domain hiện tại đã được cho phép trong popup, sau đó reload Extension và tải lại Web App. Không cần chạy Python `muse2api`.

### Thử trang demo

Mở `demo_webapp.html` qua static web server localhost để thử `ping`, tạo ảnh và ảnh tham chiếu.

Ví dụ phục vụ demo khi phát triển (chỉ để mở file HTML; Web App và Extension khi sử dụng không cần Python server):

```powershell
cd apps/muse-extension
py -m http.server 4173
```

Sau đó mở `http://localhost:4173/demo_webapp.html`, bấm **Cho phép trang này** trong popup và tải lại trang.

## Domain production

Extension khai báo `http://*/*` và `https://*/*` dưới dạng `optional_host_permissions`, không yêu cầu quyền cho mọi website lúc cài. Khi người dùng bấm **Cho phép trang này**, popup xin quyền origin hiện tại, thêm origin vào `chrome.storage.local`, đăng ký content script cho origin đó và inject script vào tab đang mở. Người dùng có thể gỡ quyền bằng nút **Gỡ quyền trang này** hoặc trong trang quản lý quyền của Chrome.

Bridge kiểm tra đồng thời origin được lưu trong storage và origin của trang gửi request. Việc cài Extension không cấp quyền truy cập tài khoản Muse cho Web App khác; Extension chỉ thao tác phiên Muse trong Chrome của chính người dùng.

## Tích hợp vào Web App Tạo ảnh

Trang **Thư viện ảnh AI** hiện đã nạp SDK ở `apps/web/public/muse-extension/muse-client.js`, kiểm tra Extension bằng `MuseExtension.ping()` và dùng Muse Extension cho tạo ảnh, ảnh theo gợi ý và chỉnh ảnh từ thư viện. `apps/web/src/types/muse-extension.d.ts` khai báo kiểu TypeScript. Khi sửa SDK, đồng bộ file `muse-client.js` trong thư mục Extension và static assets của Web App.

Sau khi Muse tạo xong, Web App gửi ảnh nhị phân qua API để Writer lưu vào thư viện hiện tại. Kết quả được lưu với model `muse-extension`; API giới hạn file lưu ở 4 MB. Writer vẫn chạy để phục vụ API lưu ảnh và gợi ý cảnh, nhưng luồng tạo/chỉnh ảnh này không gọi Muse2API hay bất kỳ image provider nào trên Writer.

Web App production: cài Extension, mở domain Web App, cấp quyền domain trong popup rồi tải lại trang. Localhost và 127.0.0.1 đã có trong quyền mặc định.

### Test thủ công trên Web App

1. Chạy Web App, API và Writer như hiện tại; **không khởi chạy `muse2api`**.
2. Load unpacked Extension từ `apps/muse-extension`, đăng nhập `https://muse.ai/` bằng tài khoản cá nhân.
3. Mở **Thư viện ảnh AI**. Dòng trạng thái cần báo Extension đã kết nối. Nếu domain production chưa được cấp quyền, bấm Extension → **Cho phép trang này**, rồi tải lại Web App.
4. Tạo ảnh bằng prompt; thử thêm ảnh tham chiếu. Ảnh hoàn tất cần xuất hiện trong **Ảnh đã tạo**.
5. Nhập mô tả chỉnh sửa vào một ảnh trong thư viện; phiên bản mới cũng cần xuất hiện thành một ảnh riêng.

Ví dụ SDK nếu dùng ở một màn hình khác:

```tsx
import Script from "next/script";

export function MuseClientScript() {
  return <Script src="/muse-extension/muse-client.js" strategy="afterInteractive" />;
}
```

Ví dụ handler cho nút tạo ảnh. SDK trả ảnh dạng `dataUrl`; callback nhận tiến trình theo từng bước:

```ts
const references = await Promise.all(
  [...(fileInput.files ?? [])].map((file) => window.MuseExtension!.fileToReference(file)),
);

const image = await window.MuseExtension!.generateImage({
  prompt,
  size: "1:1",
  referenceImages: references,
  onProgress: ({ message, percent }) => {
    setProgress(`${message} ${percent ?? 0}%`);
  },
});

setPreview(image.dataUrl);
```

`ping()` xác nhận Extension/bridge, origin và trạng thái đăng nhập Muse. Nếu chưa đăng nhập, Web App hiển thị trạng thái đó và nút mở Muse; lúc tạo ảnh Extension cũng tự mở Muse ở tab phía trước rồi trả `error.code === "AUTH_REQUIRED"`. Người dùng đăng nhập và bấm tạo lại. Hết quota trả `QUOTA_EXCEEDED`.

## Giao thức

- Web App ↔ `content_bridge.js`: `window.postMessage`, cùng origin, correlation ID riêng.
- `content_bridge.js` ↔ `background.js`: long-lived `chrome.runtime.Port`, gửi tiến trình và kết quả.
- Background giữ một promise queue toàn Extension để chỉ có một request điều khiển tab Muse tại một thời điểm.
- Background tái sử dụng tab Muse trong một cửa sổ riêng không giành focus; Web App vẫn ở trước, người dùng có thể mở cửa sổ Muse để xem quá trình. `network_muse.js` chạy trong MAIN world để thử nhận URL ảnh từ phản hồi fetch, XHR, WebSocket hoặc SSE của Muse; `content_muse.js` vẫn đọc attachment trong giao diện khi có. Extension chỉ đưa Muse ra trước ở ảnh đầu tiên của mỗi đợt (cùng tab, cùng bài viết; đợt mới khi tải lại trang, đổi bài hoặc nghỉ quá 10 phút), các ảnh sau chạy phía sau. Tùy chọn `focusMuse` từ Web App không còn được dùng. Trước mỗi lượt, background gọi `window.next.router.push('/thread/new')` trong `world: "MAIN"` rồi gửi lệnh cho `content_muse.js`.
- `content_muse.js` kiểm tra phiên đăng nhập, gắn tối đa 4 ảnh PNG/JPEG/WebP, gửi prompt, từ chối approval hỏi quyền chia sẻ công khai, bắt lỗi quota, chờ attachment hoặc media link và fetch ảnh ngay trong origin Muse (gồm `blob:` URL).

## Giới hạn

- Trong lúc tạo ảnh, Extension dùng quyền `debugger` để tab Muse vẫn chạy khi bị che. Chrome sẽ hiện thanh thông báo đang gỡ lỗi; bấm Hủy sẽ tắt cơ chế này cho ảnh đang tạo.

- DOM selector và hành vi router là chi tiết nội bộ của Muse, có thể đổi khi Muse cập nhật giao diện.
- Luồng bắt URL ảnh từ phản hồi mạng là thử nghiệm; nếu Muse đổi cấu trúc phản hồi hoặc chỉ cập nhật khi cửa sổ hiển thị, ảnh có thể chưa được nhận ở nền.
- Mỗi request chờ tối đa 6 phút; tối đa 4 ảnh tham chiếu, 8 MB/ảnh và khoảng 20 MB tổng. Dữ liệu ảnh đi qua message trong Chrome nên ảnh rất lớn có thể bị giới hạn bởi trình duyệt.
- Khi Muse chỉ trả lời bằng văn bản, Extension hỏi lại một lần rồi tiếp tục tìm attachment/link.
- Extension không tự đăng nhập, không đọc hoặc xuất cookie và không tự tải kết quả lên WordPress.
