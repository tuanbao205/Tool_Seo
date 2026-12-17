# ADR-007: Google Ads Keyword Planner cho search volume

- Trạng thái: Accepted
- Ngày: 2026-12-06

## Bối cảnh

Google Autocomplete và DuckDuckGo Suggest chỉ cung cấp gợi ý truy vấn, không cung
cấp search volume. DataForSEO có volume nhưng tính phí theo request. Sản phẩm cần
một nguồn chính thức có thể dùng mà không mua dữ liệu theo từng lượt gọi, đồng thời
không được biến impression của GSC hoặc mức quan tâm của Trends thành volume.

## Quyết định

- Tích hợp Google Ads API v26, phương thức
  `KeywordPlanIdeaService.GenerateKeywordHistoricalMetrics`.
- Google Ads Keyword Planner là nguồn metric ưu tiên; DataForSEO chỉ được gọi khi
  Google Ads chưa cấu hình, lỗi, hoặc không trả metric nào.
- Thị trường mặc định là Việt Nam (`geoTargetConstants/2704`), ngôn ngữ mặc định
  là tiếng Việt (`languageConstants/1040`), và chỉ dùng Google Search.
- Adapter ánh xạ `avgMonthlySearches`, lịch sử theo tháng, `competitionIndex` và
  close variants. Volume vắng mặt giữ `null`, không đổi thành `0`.
- CPC của Google Ads dùng đơn vị tiền tệ của tài khoản quảng cáo. Chỉ ánh xạ vào
  trường `cpcUsd` khi `GOOGLE_ADS_CURRENCY_CODE=USD`; với tài khoản VND, trường này
  giữ `null` để tránh gắn nhãn USD sai.
- Credential lấy từ biến môi trường và không xuất hiện trong log, response hay raw
  artifact. OAuth refresh token được đổi thành access token tại thời điểm gọi.
- Google Ads API không phải API public không cần tài khoản: cần Google Ads customer,
  developer token, OAuth client và refresh token; request vẫn chịu access level,
  quota và rate limit của Google.

## Hệ quả

- Khi connector được cấu hình hợp lệ, màn hình Research có volume thật và provenance
  `Google Ads Keyword Planner`.
- Khi chưa có credential, UI hiển thị `not_configured`; DataForSEO có thể fallback
  nếu đã cấu hình. Nếu cả hai thiếu, metric tiếp tục là `null`.
- Cost guard vẫn ghi nhận operation, nhưng không tự gọi nguồn trả phí khi Google Ads
  đã trả dữ liệu.

## Tài liệu chính thức

- https://developers.google.com/google-ads/api/docs/keyword-planning/generate-historical-metrics
- https://developers.google.com/google-ads/api/docs/oauth/overview
- https://developers.google.com/google-ads/api/data/codes-formats
