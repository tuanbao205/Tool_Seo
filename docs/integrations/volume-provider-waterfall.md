# Search volume provider waterfall

## Mục tiêu

Research dùng một nguồn metric thắng duy nhất cho mỗi run. Các nguồn được thử tuần
tự và dừng ngay khi có dữ liệu để tránh gọi chồng API tính phí:

1. Google Ads Keyword Planner.
2. Keyword Tool Pro Google Volume.
3. Keywords Everywhere GKP.
4. DataForSEO Google Ads.
5. Semrush Keyword Metrics v4.
6. SE Ranking Keyword Research.
7. Ahrefs Keywords Explorer.
8. Keyword Tool Guest MCP miễn phí.

Autocomplete, Google Trends và GSC impressions không được gọi là search volume.
Keyword thiếu metric luôn giữ `null`.

## Nguồn và phạm vi

| Provider               | Coverage                           | Metric                                               | Giới hạn adapter         |
| ---------------------- | ---------------------------------- | ---------------------------------------------------- | ------------------------ |
| Google Ads             | Google Search, theo geo/language   | Volume, CPC, competition, monthly history            | 10.000 keyword/request   |
| Keyword Tool Pro       | Google Ads                         | Volume, CPC, competition, trend                      | 1.000 keyword/request    |
| Keywords Everywhere    | Google Keyword Planner             | Volume, CPC, competition, 12 tháng                   | 100 keyword/request      |
| DataForSEO             | Google Ads                         | Volume, CPC, competition, monthly history            | 1.000 keyword/request    |
| Semrush v4             | Database Semrush, hỗ trợ VN        | Volume, CPC, KD, intent/SERP fields                  | Mặc định 10 keyword/run  |
| SE Ranking             | Regional keyword database          | Volume, CPC, competition, KD, intent, 12-month trend | Mặc định 500 keyword/run |
| Ahrefs                 | Keywords Explorer country database | Volume, CPC, KD, intent, SERP features               | Mặc định 50 keyword/run  |
| Keyword Tool Guest MCP | Google cached data                 | Metric cho tối đa 5 hàng đầu khi có cache            | 60 request/giờ, 120/ngày |

Guest MCP được bật mặc định để local có một số volume thật mà không cần secret. Đây
là fallback coverage hạn chế, không phải thay thế cho provider production trả phí.

## Environment

```dotenv
KEYWORD_TOOL_GUEST_ENABLED=true
KEYWORD_TOOL_GUEST_MCP_URL=https://mcp.keywordtool.io/guest

KEYWORD_TOOL_API_KEY=
KEYWORD_TOOL_API_BASE_URL=https://api.keywordtool.io/v2
KEYWORD_TOOL_LOCATION_ID=2704
KEYWORD_TOOL_LANGUAGE_CODE=vi

KEYWORDS_EVERYWHERE_API_KEY=
KEYWORDS_EVERYWHERE_API_BASE_URL=https://api.keywordseverywhere.com/v1

SEMRUSH_API_KEY=
SEMRUSH_API_BASE_URL=https://api.semrush.com/apis/v4
SEMRUSH_MAX_KEYWORDS_PER_RUN=10

SERANKING_API_KEY=
SERANKING_API_BASE_URL=https://api.seranking.com/v1
SERANKING_MAX_KEYWORDS_PER_RUN=500

AHREFS_API_KEY=
AHREFS_API_BASE_URL=https://api.ahrefs.com/v3/keywords-explorer
AHREFS_MAX_KEYWORDS_PER_RUN=50
```

Credential chỉ được đọc phía API. Provider chưa cấu hình không phát HTTP request.
Semrush có cost theo request nên giới hạn mặc định thấp; tăng giới hạn chỉ sau khi
đã chốt quota dự án.
SE Ranking tính credit theo request/row và Ahrefs tính API unit theo field; giữ giới
hạn mặc định cho đến khi đã chốt quota/cost theo workspace.

## Nguồn đã đánh giá nhưng chưa chọn

Microsoft Advertising có `GetHistoricalSearchCount`, nhưng contract Ad Insight hiện
liệt kê Việt Nam theo `English@Vietnam` cho operation này, không phù hợp làm nguồn
volume chính cho bộ từ khóa tiếng Việt. Connector này chỉ nên bổ sung khi Microsoft
xác nhận Vietnamese coverage cho đúng operation.

## Tài liệu chính thức

- https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas
- https://keywordtool.io/api
- https://keywordtool.io/mcp/guest
- https://api.keywordseverywhere.com/docs/
- https://docs.dataforseo.com/v3/keywords_data/google_ads/search_volume/live/
- https://developer.semrush.com/api/v4/seo/keyword-reports/
- https://seranking.com/api/data/keyword-research/
- https://docs.ahrefs.com/en/api/reference/keywords-explorer/get-overview
- https://learn.microsoft.com/en-us/advertising/ad-insight-service/gethistoricalsearchcount
