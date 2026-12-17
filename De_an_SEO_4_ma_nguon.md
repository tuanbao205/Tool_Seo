# ĐỀ ÁN TÍCH HỢP 4 MÃ NGUỒN SEO
## Hệ thống nghiên cứu từ khóa và phân tích website

**Phiên bản:** 1.0 · **Ngày:** 04/12/2026  
**Định hướng:** mã nguồn mở · tự host · ưu tiên không phát sinh phí API SEO  
**Stack mục tiêu:** Next.js · NestJS/Node.js · Python workers · MongoDB · Redis

---

## 1. Mục tiêu

Xây dựng một hệ thống SEO nội bộ, nơi người dùng có thể:

- Nhập một từ khóa gốc để tìm thêm từ khóa liên quan, câu hỏi, long-tail và cụm từ có ý định mua hàng.
- Gom nhóm từ khóa theo chủ đề, search intent và dữ liệu SERP khi có nguồn hợp lệ.
- Đề xuất cấu trúc nội dung, trang đích và topical map.
- Nhập domain để crawl website, kiểm tra lỗi SEO kỹ thuật và đối chiếu từ khóa với URL hiện có.
- Theo dõi nguồn dữ liệu, xuất báo cáo CSV/XLSX/JSON và tích hợp qua REST API.

**Nguyên tắc:** không cố biến dữ liệu miễn phí thành số liệu chính xác mà nguồn không cung cấp. Mỗi chỉ số phải thể hiện nguồn, thời điểm, thị trường và phương pháp đo.

## 2. Vai trò của 4 repository

| Mã nguồn | Vai trò trong hệ thống | Cách tích hợp đề xuất |
|---|---|---|
| [UpgradeSEO](https://github.com/upgrade-ventures/upgradeseo) | Nền tảng/workflow SEO tổng hợp: dashboard, audit, rank tracking và các chức năng SEO khác theo nguồn dữ liệu hỗ trợ. | Tham khảo hoặc triển khai song song; chỉ tái sử dụng phần phù hợp. Không mặc định dùng làm giao diện cuối. |
| [free-seo-mcp](https://github.com/JohnWayneeee/free-seo-mcp) | Khám phá và mở rộng ý tưởng từ khóa từ autocomplete, Trends, Bing, Reddit và sitemap. | Kết nối qua MCP client/adapter; bổ sung bộ mở rộng tiếng Việt. |
| [OctopusOn SEO Keyword Research](https://github.com/octopusOn/seo-keyword-research) | Clustering, phân loại intent, keyword mapping và hỗ trợ content brief. | Tích hợp engine/CLI hoặc luồng import-export; kiểm tra source monorepo trước khi phát triển. |
| [LibreCrawl](https://github.com/PhialsBasement/LibreCrawl) | Crawl website và audit SEO kỹ thuật: title, meta, heading, liên kết, canonical và dữ liệu trang. | Chạy thành dịch vụ crawler riêng, gọi qua REST API. Tài liệu: [API Docs](https://librecrawl.com/api/docs/). |

### Phân biệt rõ

- **Keyword discovery:** tìm ý tưởng từ khóa, chủ yếu do free-seo-mcp đảm nhiệm.
- **Clustering:** gom từ khóa thành nhóm có thể nhắm chung một trang, do OctopusOn hoặc engine nội bộ đảm nhiệm.
- **Website audit:** kiểm tra một website/domain đã biết, do LibreCrawl đảm nhiệm.
- **SEO platform/workflow:** UpgradeSEO cung cấp nền tảng tham khảo và một số workflow tổng hợp.

Không có repository đơn lẻ nào thay thế hoàn toàn ba phần còn lại.

## 3. Kiến trúc đề xuất

```text
                    ┌─────────────────────────┐
                    │   Next.js SEO Dashboard │
                    └────────────┬────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │     NestJS API Gateway  │
                    │ Auth · Projects · Jobs  │
                    └────────────┬────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │   Keyword Orchestrator  │
                    └──────┬───────────┬──────┘
                           │           │
              ┌────────────▼───┐  ┌────▼────────────┐
              │ free-seo-mcp   │  │ OctopusOn       │
              │ Discovery      │  │ Clustering      │
              └────────────┬───┘  └────┬────────────┘
                           │           │
                    ┌──────▼───────────▼──────┐
                    │ Normalize · Enrich      │
                    │ Intent · Keyword Mapping│
                    └────────────┬────────────┘
                                 │
               ┌─────────────────▼────────────────┐
               │ MongoDB · Redis Queue · Cache   │
               └─────────────────┬────────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │ LibreCrawl Service      │
                    │ Website technical audit│
                    └─────────────────────────┘

        UpgradeSEO: nền tảng tham khảo / workflow bổ trợ
```

### Nguyên tắc thiết kế

1. Không gộp nguyên trạng bốn codebase thành một ứng dụng lớn.
2. Mỗi repository được bọc bằng một adapter riêng; dữ liệu đi qua schema nội bộ thống nhất.
3. Tác vụ crawl và nghiên cứu số lượng lớn chạy nền qua queue; API trả `jobId` để giao diện theo dõi.
4. Lưu dữ liệu nguồn (raw) tách biệt với dữ liệu đã chuẩn hóa.
5. Ghi rõ `source`, `fetchedAt`, `country`, `language`, `method`, `confidence` và `metricType`.
6. Tôn trọng robots.txt, rate limit và điều khoản sử dụng của từng nguồn.

## 4. Luồng nghiệp vụ chính

### A. Từ khóa → báo cáo nghiên cứu

1. Người dùng nhập seed keyword, ví dụ: **“bóng khí”**, chọn Việt Nam và tiếng Việt.
2. free-seo-mcp thu thập gợi ý autocomplete, câu hỏi, Trends, Reddit và biến thể có sẵn.
3. Module tiếng Việt mở rộng tiền tố/hậu tố như “giá bao nhiêu”, “mua ở đâu”, “loại nào tốt”, “giá sỉ”, “nhà sản xuất”, địa danh…
4. Hệ thống chuẩn hóa Unicode, loại trùng an toàn và lưu nguồn của từng keyword.
5. Thu thập SERP nếu có nguồn hợp lệ; nếu không có thì đánh dấu chưa có dữ liệu SERP.
6. OctopusOn/engine nội bộ gom nhóm, phân loại intent và đề xuất URL đích.
7. Dashboard hiển thị keyword, cluster, cơ hội nội dung và xuất báo cáo.

### B. Domain → audit website

1. Người dùng nhập domain được phép phân tích.
2. NestJS tạo crawl job và gọi LibreCrawl.
3. Worker theo dõi trạng thái, nhận kết quả và chuẩn hóa lỗi.
4. Dashboard hiển thị lỗi theo mức độ, URL bị ảnh hưởng và hướng xử lý.
5. Đối chiếu URL website với keyword mapping để phát hiện trang thiếu nội dung hoặc cạnh tranh từ khóa nội bộ.

## 5. Hỗ trợ tiếng Việt

Cần xây module riêng thay vì chỉ đổi locale:

- Thiết lập `vi-VN` và `VN` cho nguồn có hỗ trợ.
- Chuẩn hóa Unicode NFC, chữ hoa/thường và khoảng trắng.
- Giữ cả `rawKeyword` và `normalizedKeyword`; không xóa dấu để gộp từ khóa một cách máy móc.
- Bổ sung từ đồng nghĩa theo ngành, ví dụ: “bóng khí”, “xốp hơi”, “màng xốp hơi”, “túi khí đóng gói”.
- Tạo modifier theo mục đích: thông tin, so sánh, mua hàng, giá, sỉ/lẻ, địa phương.
- Có giao diện cho SEO specialist chỉnh sửa synonym, tách/gộp cluster và lưu lại quyết định.

## 6. Quy tắc dữ liệu và chỉ số

| Dữ liệu | Có thể lấy miễn phí trong điều kiện phù hợp | Không được hiểu nhầm thành |
|---|---|---|
| Google/Bing autocomplete | Gợi ý truy vấn | Search volume |
| Google Trends | Chỉ số xu hướng tương đối, thường theo thang 0–100 | Số lượt tìm kiếm tuyệt đối |
| Bing Webmaster / Google Search Console | Hiệu suất truy vấn của website đã xác minh | Volume toàn thị trường hoặc dữ liệu đối thủ |
| Reddit | Câu hỏi, vấn đề và cách khách hàng diễn đạt | Search volume |
| SERP snapshot | URL/kết quả tại thời điểm thu thập từ nguồn được phép | Dữ liệu ổn định, đầy đủ hoặc miễn phí không giới hạn |

**Quy tắc bắt buộc:**

- `null` nghĩa là chưa có dữ liệu; `0` chỉ dùng khi nguồn thực sự trả về số 0.
- Không đặt nhãn “Google Search Volume” cho Trends index hoặc Bing impressions.
- Nếu ước tính volume, phải ghi `estimated`, phương pháp, quốc gia, thời gian và độ tin cậy.
- Keyword Difficulty chỉ được hiển thị khi có phương pháp rõ ràng; nếu là điểm nội bộ phải ghi “độ khó ước tính nội bộ”.
- CPC chỉ hiển thị khi có nguồn hợp lệ; không tự suy diễn.

## 7. Mô hình dữ liệu tối thiểu

| Collection | Nội dung |
|---|---|
| `seo_projects` | Dự án, domain, thị trường, ngôn ngữ, người sở hữu |
| `keyword_jobs` | Seed, cấu hình, trạng thái, tiến độ và lỗi |
| `keywords` | Keyword gốc/chuẩn hóa, intent, metric và nguồn |
| `keyword_sources` | Raw response, nguồn, thời điểm và metadata |
| `keyword_clusters` | Nhóm, keyword đại diện, URL đích, phương pháp gom nhóm |
| `serp_snapshots` | Kết quả SERP, thời điểm, quốc gia và nguồn |
| `site_audits` | Crawl job, domain, trạng thái và tổng hợp lỗi |
| `site_pages` | URL, title, meta, headings, canonical, links |
| `seo_issues` | Loại lỗi, mức độ, URL và hướng xử lý |

Mọi dữ liệu cần gắn `projectId` để phân quyền theo dự án/tenant.

## 8. API nội bộ đề xuất

Các endpoint dưới đây thuộc **hệ thống mới**, không phải API có sẵn của bốn repository.

```http
POST /api/seo/projects
POST /api/seo/keyword-research
GET  /api/seo/jobs/:jobId
GET  /api/seo/jobs/:jobId/keywords
GET  /api/seo/jobs/:jobId/clusters
GET  /api/seo/jobs/:jobId/topical-map

POST /api/seo/clusters/:clusterId/override

POST /api/seo/site-audits
GET  /api/seo/site-audits/:auditId
GET  /api/seo/site-audits/:auditId/issues
```

Ví dụ tạo job nghiên cứu:

```json
{
  "seed": "bóng khí",
  "locale": "vi-VN",
  "country": "VN",
  "targetKeywordCount": 1000,
  "expand": {
    "autocomplete": true,
    "questions": true,
    "commercialModifiers": true,
    "localModifiers": true
  },
  "clustering": {
    "method": "hybrid"
  }
}
```

## 9. Giao diện sản phẩm

Phong cách đề xuất: **SaaS chuyên nghiệp, sáng, tối giản**, tham khảo cách trình bày dữ liệu của Google Search Console và các công cụ SEO hiện đại.

| Màn hình | Nội dung |
|---|---|
| Overview | Tổng keyword, cluster, trang cần tối ưu, lỗi website và job gần đây |
| Keyword Explorer | Bảng từ khóa, intent, nguồn, trend, metric và bộ lọc |
| Clusters | Nhóm chủ đề, số keyword, keyword đại diện, URL đích; hỗ trợ tách/gộp thủ công |
| Topical Map | Pillar page, cluster, bài hỗ trợ và liên kết nội bộ |
| Site Audit | Lỗi theo mức độ, URL bị ảnh hưởng, trạng thái xử lý |
| Projects & Sources | Domain, thị trường, kết nối GSC/Bing, trạng thái nguồn dữ liệu |

**Quy chuẩn UI:** nền sáng, chữ dễ đọc, khoảng trắng rộng, bảng có bộ lọc, màu trạng thái tiết chế, biểu đồ chỉ dùng khi có ý nghĩa. Hỗ trợ responsive và dark mode; không lạm dụng gradient hoặc hiệu ứng trang trí.

## 10. Lộ trình triển khai

| Giai đoạn | Công việc | Kết quả cần đạt |
|---|---|---|
| P0 – Khảo sát | Pin phiên bản/commit, kiểm tra license, chạy thử từng repo và xác minh API. | Bảng tương thích và quyết định tích hợp. |
| P1 – Keyword MVP | Adapter free-seo-mcp, mở rộng tiếng Việt, normalize/dedup, lưu MongoDB, export. | Nhập seed và nhận danh sách keyword có nguồn. |
| P2 – Clustering | Tích hợp OctopusOn, lexical clustering, intent và chỉnh sửa thủ công. | Cluster và keyword mapping dùng được. |
| P3 – Dashboard/API | Next.js, NestJS, queue, phân quyền và theo dõi job. | Người dùng thao tác được trên giao diện. |
| P4 – Site Audit | Deploy LibreCrawl, tích hợp crawl/status/export và issue mapping. | Audit domain và đối chiếu URL. |
| P5 – Hoàn thiện | Kiểm thử tải, bảo mật, log, backup và tài liệu vận hành. | Sẵn sàng chạy nội bộ. |

Thời gian phụ thuộc mức độ tương thích thực tế của từng repository, năng lực đội ngũ và hạ tầng. Cần chạy thử trước khi chốt estimate.

## 11. Kiểm thử nghiệm thu

- Seed tiếng Việt trả về gợi ý, câu hỏi, long-tail và biến thể mua hàng phù hợp.
- Không mất từ khóa có ý nghĩa khi chuẩn hóa dấu/không dấu.
- Mỗi metric có nguồn, thời điểm, locale và loại dữ liệu.
- Không có volume/CPC/KD giả khi nguồn không cung cấp.
- Có thể gom, tách và chỉnh cluster thủ công; thay đổi được lưu.
- SERP clustering chỉ chạy khi có snapshot thực.
- LibreCrawl xử lý được trạng thái crawl, lỗi và export.
- CSV/XLSX/JSON giữ đúng Unicode tiếng Việt.
- Phân quyền tenant, rate limit, timeout và retry được kiểm thử.

## 12. Rủi ro và lưu ý vận hành

- Nguồn miễn phí có thể đổi endpoint, giới hạn request hoặc ngừng hoạt động.
- Không thể cam kết có volume Google tuyệt đối, CPC, KD chuẩn và SERP đầy đủ miễn phí.
- API key và session cookie chỉ lưu phía server; không đưa xuống trình duyệt.
- Cần giới hạn concurrency khi crawl/render JavaScript để tránh quá tải CPU/RAM.
- Tuân thủ robots.txt, điều khoản dịch vụ và quyền truy cập; không né CAPTCHA hoặc cơ chế chống bot.
- Pin version/commit, rà soát license và dependency trước khi fork hoặc phát hành.

## 13. Kết luận và quyết định đề xuất

**Nên tích hợp theo adapter, không hợp nhất toàn bộ source code ngay từ đầu.**

- UpgradeSEO: tham khảo nền tảng và workflow SEO tổng hợp.
- free-seo-mcp: nguồn khám phá keyword, bổ sung module tiếng Việt.
- OctopusOn: clustering, intent và keyword mapping.
- LibreCrawl: crawler và technical SEO audit.
- Next.js/NestJS: lớp sản phẩm và API thống nhất; MongoDB lưu dữ liệu, Redis điều phối job.

Ưu tiên làm MVP theo thứ tự: **keyword discovery → clustering → dashboard → site audit**. Chỉ bật các chỉ số có nguồn đáng tin cậy; hiển thị rõ phần nào là dữ liệu đo, dữ liệu tương đối và dữ liệu ước tính.

---

## 14. Repository và tài liệu tham khảo

1. UpgradeSEO: https://github.com/upgrade-ventures/upgradeseo
2. free-seo-mcp: https://github.com/JohnWayneeee/free-seo-mcp
3. OctopusOn SEO Keyword Research: https://github.com/octopusOn/seo-keyword-research
4. OctopusOn source monorepo: https://github.com/octopusOn/octopusOnPageSEO
5. LibreCrawl: https://github.com/PhialsBasement/LibreCrawl
6. LibreCrawl API documentation: https://librecrawl.com/api/docs/

> **Ghi chú:** Đây là đề xuất kiến trúc dựa trên tài liệu repository/API được tham chiếu. Trước khi code cần kiểm tra lại commit/tag mới nhất, license, biến môi trường, endpoint và hành vi thực tế của từng phiên bản.
