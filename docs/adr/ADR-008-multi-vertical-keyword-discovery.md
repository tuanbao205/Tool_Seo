# ADR-008: Mở rộng keyword discovery đa nguồn

- Trạng thái: Accepted
- Ngày: 2026-12-06

## Bối cảnh

Google Autocomplete và DuckDuckGo Suggest cho coverage hẹp và thiên về web search.
Người làm SEO cần thêm tín hiệu video, tin tức, mua sắm, search engine khác và nguồn
tri thức để tìm long-tail, câu hỏi và intent theo từng bề mặt tìm kiếm. Việc tô xanh
LLM hoặc WordPress trong Research sẽ gây hiểu nhầm vì chúng không phải nguồn keyword.

## Quyết định

Research gọi song song bảy nguồn discovery:

1. Google Autocomplete.
2. DuckDuckGo Suggest.
3. YouTube Suggest.
4. Google News Suggest.
5. Google Shopping Suggest.
6. Bing Suggest.
7. Wikipedia OpenSearch.

Google Ads Keyword Planner và DataForSEO tiếp tục là nguồn metric, không bị trình bày
như suggestion source. Kết quả được chuẩn hóa Unicode, loại trùng và lưu toàn bộ
provenance. Một provider lỗi không làm hỏng research run; chỉ khi tất cả discovery
provider lỗi mới xét fixture local theo cấu hình.

Các endpoint Google vertical, Bing và DuckDuckGo là public web endpoint không có
developer SLA chính thức. Adapter phải có timeout, một lần retry, trạng thái lỗi rõ
ràng và không coi số gợi ý là search volume. Wikipedia OpenSearch dùng Action API
chính thức. Bing Search API thương mại đã bị Microsoft retire nên hệ thống không
phụ thuộc Bing Search API key; public suggest adapter được đánh dấu best-effort.

## Hệ quả

- Màn hình Research có chín thẻ nguồn: bảy discovery và hai metric.
- Working set rộng hơn nhưng vẫn không có volume nếu cả Google Ads và DataForSEO chưa
  cấu hình.
- Operations registry tăng từ 9 lên 14 connector vì năm discovery adapter mới được
  theo dõi độc lập.
- Không đưa GSC, SERP, Trends, LLM hoặc WordPress vào working set nếu chúng chưa thực
  sự cung cấp keyword cho research run.

## Tài liệu

- https://www.mediawiki.org/wiki/API:Opensearch
- https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas
- https://learn.microsoft.com/lifecycle/announcements/bing-search-api-retirement
