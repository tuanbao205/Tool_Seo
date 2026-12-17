# ADR-009: Waterfall nguồn search volume có kiểm soát chi phí

- Trạng thái: Accepted
- Ngày: 2026-12-06

## Bối cảnh

Autocomplete, Google Trends và Search Console không phải search volume thị trường.
Volume tuyệt đối hợp lệ đến từ advertising/SEO data provider và đều cần account,
credential hoặc credit. Gọi đồng thời mọi provider cho mỗi research run vừa tốn
chi phí vừa tạo nhiều số liệu khác phương pháp khó diễn giải.

## Quyết định

Metric provider chạy tuần tự theo thứ tự ưu tiên và dừng tại nguồn đầu tiên trả về
dữ liệu:

1. Google Ads Keyword Planner trực tiếp.
2. Keyword Tool Google Search Volume.
3. Keywords Everywhere Google Keyword Planner data.
4. DataForSEO Google Ads Search Volume.
5. Semrush Keyword Metrics v4.
6. SE Ranking Keyword Research bulk.
7. Ahrefs Keywords Explorer overview.
8. Keyword Tool Guest MCP (fallback miễn phí, metric cached tối đa 5 hàng).

Provider chưa có credential trả `not_configured` và không phát HTTP request. Provider
lỗi được ghi rõ rồi waterfall tiếp tục. Mọi keyword không có metric vẫn giữ `null`.
Semrush bị giới hạn số keyword mỗi run vì API tính unit theo từng request; giới hạn
được cấu hình qua environment.

Volume, CPC, trend, competition và KD giữ provenance của provider thắng. Google
Trends chỉ là relative interest, GSC chỉ là impressions của site sở hữu và không
được đưa vào cột Volume.

## Hệ quả

- Research có 7 nguồn discovery và tối đa 8 nguồn volume/KD.
- Operations registry có 20 connector.
- Không gọi chồng nhiều API trả phí khi một nguồn ưu tiên đã đủ dữ liệu.
- Cần credential hợp lệ để volume xuất hiện; hệ thống không scrape giao diện hoặc
  sinh số volume giả.

## Tài liệu

- https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas
- https://keywordtool.io/api
- https://api.keywordseverywhere.com/docs/
- https://docs.dataforseo.com/v3/keywords_data/google_ads/search_volume/live/
- https://developer.semrush.com/api/v4/seo/keyword-reports/
- https://seranking.com/api/data/keyword-research/
- https://docs.ahrefs.com/en/api/reference/keywords-explorer/get-overview
