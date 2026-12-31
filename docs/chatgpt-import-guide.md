# Hướng dẫn sử dụng Luồng Nguồn ChatGPT & Chrome Extension (0 đồng)

Tài liệu dành cho team Marketing / Content của Hupuna để thu thập dữ liệu nghiên cứu từ ChatGPT và đưa vào luồng viết bài chuẩn SEO trên Tool SEO mà không phát sinh chi phí API bổ sung.

---

## 1. Cách 1 — Không cần cài Extension (Manual Import)
Phù hợp cho mọi máy tính và trình duyệt:

1. Đăng nhập Tool SEO → chọn **Nguồn ChatGPT** trên thanh menu trái (`/sources`).
2. *(Tùy chọn)* Sang tab **Tạo Prompt cho ChatGPT** → chọn mẫu Prompt (*Nghiên cứu sâu*, *Lập dàn ý*, *Bảng so sánh & FAQ*, *Nháp tham khảo*), nhập từ khóa chính → bấm **Sao chép Prompt** → bấm **Mở ChatGPT ↗** để chạy bằng tài khoản ChatGPT của bạn.
3. Quay lại Tool SEO bấm **+ Nhập nguồn mới**:
   - **Dán nội dung thủ công:** Dán câu trả lời từ ChatGPT (giữ nguyên Heading, bảng, danh sách, code block), đặt tiêu đề + tag rồi bấm **Lưu vào kho nguồn**.
   - **Tải file (`.md`, `.txt`, `conversations.json`):** Nếu bạn xuất dữ liệu từ ChatGPT (*Settings → Data controls → Export data*), chọn file `conversations.json` — trình duyệt sẽ tự đọc tại chỗ và cho bạn chọn đúng cuộc hội thoại cần lưu.

---

## 2. Cách 2 — Dùng Chrome Extension nội bộ (1-click trên ChatGPT)
1. Build Extension (chỉ làm 1 lần khi lấy code mới):
   ```bash
   npm run build -w @seo/chatgpt-extension
   ```
2. Mở Chrome → truy cập `chrome://extensions/` → bật **Developer mode (Chế độ nhà phát triển)** → bấm **Load unpacked** → chọn thư mục `apps/chatgpt-extension`.
3. Vào trang **Hồ sơ tài khoản (`/account`)** trên Tool SEO → mục **Kết nối Chrome Extension** → đặt tên máy (VD: *Chrome Văn phòng*) → bấm **Tạo Token** và sao chép.
4. Mở popup Extension trên Chrome → nhập địa chỉ Tool SEO và dán Token → bấm **Kết nối tài khoản**.
5. Khi đang mở tab `https://chatgpt.com/`:
   - Bôi đen đoạn muốn lấy → mở Extension → bấm **Lấy đoạn đang bôi đen**, hoặc bấm **Chọn phản hồi trên trang** để tích chọn từng lượt hỏi/đáp.
   - Kiểm tra / sửa tiêu đề, tags, nội dung trên khung xem trước → bấm **Đồng bộ về Tool SEO**.
6. Khi đổi máy hoặc không dùng nữa, vào `/account` bấm **Thu hồi** để ngắt quyền Extension ngay lập tức.

---

## 3. Viết bài chuẩn SEO từ Nguồn ChatGPT
1. Mở **Viết bài (`/writing/new`)** → chọn tab **Từ nguồn ChatGPT** (hoặc bấm trực tiếp nút **Viết bài** ngay trên một nguồn ở `/sources`).
2. Bấm **+ Chọn từ kho ChatGPT** để chọn **1 hoặc nhiều nguồn** (tối đa 10 nguồn), có thể chỉnh sửa trực tiếp nội dung đã gộp.
3. Chọn từ khóa chính, loại bài, website đích (để gắn link nội bộ đúng domain), giọng văn và **Model AI (Claude / model của bạn)**.
4. Bấm **Tạo dàn ý trước (khuyên dùng)** hoặc **Lập dàn ý & Viết bài luôn** để chạy quy trình viết bài, chấm Rule SEO và đẩy WordPress như bình thường.
