# Hupuna SEO — ChatGPT Content Import (Chrome Extension MV3)

Extension nội bộ giúp nhân viên chủ động chọn đoạn nội dung hoặc phản hồi từ tab ChatGPT đang mở, xem trước/chỉnh sửa dạng Markdown rồi đồng bộ trực tiếp về **Kho Nguồn ChatGPT (`/sources`)** của tài khoản Tool SEO cá nhân.

## Nguyên tắc bảo mật
- Không thu thập tự động toàn bộ lịch sử ChatGPT.
- Không yêu cầu quyền truy cập tất cả website (`<all_urls>`), không yêu cầu quyền `cookies`.
- Không đọc mật khẩu, cookie hay token đăng nhập của ChatGPT.
- Kết nối với Tool SEO bằng **Extension Token** giới hạn quyền (`content_sources:read`, `content_sources:write`), tạo và thu hồi tức thì tại trang `/account`.

## Cách build & cài đặt nội bộ (Load Unpacked — 0 đồng)
1. Build TypeScript sang `dist/` (từ thư mục gốc dự án):
   ```bash
   npm run build -w @seo/chatgpt-extension
   ```
2. Mở Chrome và truy cập: `chrome://extensions/`
3. Bật **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
4. Bấm **Tải tiện ích đã giải nén (Load unpacked)** và chọn thư mục `apps/chatgpt-extension`.
5. Vào Tool SEO → **Hồ sơ tài khoản (`/account`)** → mục **Kết nối Chrome Extension** → đặt tên thiết bị và bấm **Tạo Token** → sao chép token.
6. Bấm biểu tượng Extension trên thanh công cụ Chrome → dán địa chỉ Tool SEO + Extension Token → bấm **Kết nối tài khoản**.

## Cách sử dụng hàng ngày
1. Mở cuộc hội thoại trên `https://chatgpt.com/`.
2. Bôi đen đoạn cần lấy (hoặc mở Popup bấm **Chọn phản hồi trên trang** để tích chọn từng câu hỏi/câu trả lời).
3. Kiểm tra lại tiêu đề, tags và nội dung Markdown trên khung xem trước.
4. Bấm **Đồng bộ về Tool SEO** → vào mục **Nguồn ChatGPT** hoặc **Viết bài → Từ nguồn ChatGPT** để viết bài chuẩn SEO.
