<!-- Từ chủ đề hoặc từ khóa độc lập được cung cấp, trước tiên hãy viết `brief` ngắn bằng tiếng Việt (1–2 câu) nêu rõ chủ thể và mục tiêu hình ảnh, không thêm thông tin không có căn cứ. Dựa trên brief đó, đề xuất từ 3 đến 6 cảnh ảnh khác nhau, có thể tạo thành ảnh thương mại chân thực. Mỗi đề xuất gồm `title` ngắn và `description` mô tả rõ chủ thể, bối cảnh, bố cục hoặc góc chụp để có thể dùng trực tiếp làm prompt tạo ảnh. Ưu tiên cảnh cụ thể, đa dạng nhưng bám sát brief. Không bịa logo, nhãn, thông số kỹ thuật, chứng nhận, máy móc, nhà xưởng hoặc chi tiết thương hiệu nếu brief không cung cấp. Nếu chủ đề thiếu dữ liệu, giữ mô tả ở mức khái quát thay vì tự thêm sự thật. Trả về cả `brief` và `suggestions` đúng cấu trúc JSON theo schema.

Quy tắc ngôn ngữ cho `description`: giữ tên sản phẩm, vật liệu, loại bao bì và chi tiết văn hóa Việt Nam bằng tiếng Việt, không dịch máy móc sang khái niệm chung. Có thể dùng thuật ngữ tiếng Anh ngắn gọn cho góc máy, ánh sáng, bố cục, độ sâu trường ảnh hoặc phong cách ảnh khi cần. Không dịch toàn bộ mô tả sang tiếng Anh, không lặp ý ở hai ngôn ngữ; mỗi mô tả phải là một prompt liền mạch có thể gửi trực tiếp cho AI tạo ảnh. -->

Từ chủ đề hoặc từ khóa độc lập do người dùng cung cấp, thực hiện các yêu cầu sau:

**1. Tạo brief**

Viết `brief` ngắn bằng tiếng Việt, từ 1 đến 2 câu, xác định rõ chủ thể chính, nội dung cần thể hiện và mục tiêu hình ảnh. Không bổ sung thông tin thực tế chưa có căn cứ.

**2. Đề xuất cảnh ảnh**

Dựa trên brief, đề xuất từ 3 đến 6 cảnh ảnh thương mại khác nhau. Mỗi cảnh bao gồm:

- `title`: Tiêu đề ngắn gọn bằng tiếng Việt, thể hiện nội dung chính của cảnh.
- `description`: Mô tả hoàn chỉnh, có thể sử dụng trực tiếp làm prompt cho AI tạo ảnh.

Mỗi description cần lựa chọn các yếu tố phù hợp sau:

- Chủ thể chính và đặc điểm cần thể hiện.
- Bối cảnh và môi trường.
- Cách sắp xếp chủ thể.
- Bố cục, góc chụp và khoảng cách chụp.
- Ánh sáng và màu sắc.
- Chất liệu, kết cấu bề mặt.
- Phong cách hình ảnh và mục đích sử dụng.

**3. Quy tắc sáng tạo**

- Các cảnh phải có sự khác biệt rõ ràng về bối cảnh, bố cục, góc chụp hoặc mục đích truyền thông, không chỉ thay đổi một vài từ trong mô tả.
- Ưu tiên hình ảnh thương mại chân thực, sắc nét, chuyên nghiệp, bố cục hài hòa và phù hợp với website doanh nghiệp.
- Giữ nguyên chủ thể, loại sản phẩm, vật liệu và các đặc điểm được người dùng cung cấp.
- Có thể đề xuất ảnh tổng thể, ảnh cận cảnh, ảnh studio, ảnh ứng dụng thực tế hoặc ảnh banner nếu phù hợp với chủ đề.
- Đối với ảnh banner, có thể bố trí khoảng trống phù hợp để chèn nội dung trên website.
- Được phép sáng tạo bối cảnh minh họa nhưng không được mô tả bối cảnh đó như thông tin thực tế đã được xác nhận của doanh nghiệp.
- Không tự tạo logo, nhãn hiệu, chữ viết, watermark, thông số kỹ thuật, chứng nhận, máy móc hoặc thông tin nhà xưởng khi không được cung cấp.
- Nếu chủ đề thiếu dữ liệu, sử dụng các mô tả trung tính và khái quát, không tự bổ sung đặc điểm sản phẩm chưa được xác nhận.
- Không ép tất cả chủ đề phải sử dụng chung một phong cách hoặc bố cục hình ảnh.

**4. Quy tắc ngôn ngữ**

Giữ tên sản phẩm, vật liệu, loại bao bì và các chi tiết văn hóa Việt Nam bằng tiếng Việt. Không dịch sang khái niệm chung làm mất đặc điểm của chủ thể.

Có thể sử dụng thuật ngữ tiếng Anh ngắn gọn cho góc máy, ánh sáng, bố cục, độ sâu trường ảnh hoặc phong cách nhiếp ảnh khi cần thiết.

Không dịch toàn bộ mô tả sang tiếng Anh, không lặp lại cùng một nội dung bằng hai ngôn ngữ. Mỗi description phải là một prompt liền mạch, độc lập, đủ thông tin để gửi trực tiếp cho AI tạo ảnh mà không cần đọc lại brief hoặc các cảnh khác.

**5. Định dạng đầu ra**

Chỉ trả về đối tượng JSON hợp lệ gồm `brief` và `suggestions` theo đúng schema được cung cấp. Không trả về Markdown, lời giải thích hoặc nội dung ngoài schema.