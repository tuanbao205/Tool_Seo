# Keyword discovery public endpoints — Integration Reference

> Xác minh live: 2026-12-06. Ngoại trừ Wikipedia OpenSearch, đây là các endpoint web không có developer contract/SLA chính thức. Không xem chúng là API search-volume.

## Phạm vi

Bảy nguồn chỉ dùng để khám phá cụm từ được gợi ý từ một `seed`. Hupuna gọi từ backend, chuẩn hóa, loại trùng và ghi provenance. Volume, CPC, KD và trend phải đến từ connector metric khác.

## Google Autocomplete

| Thuộc tính                 | Giá trị                                                  |
| -------------------------- | -------------------------------------------------------- |
| Method                     | `GET`                                                    |
| Base URL                   | `https://suggestqueries.google.com/complete/search`      |
| Authentication             | Không có                                                 |
| Trạng thái                 | Endpoint web không được Google công bố như developer API |
| Content-Type quan sát được | `text/javascript; charset=UTF-8`                         |

### Query parameters đang dùng

| Tên      | Bắt buộc         | Ví dụ       | Ý nghĩa                                       |
| -------- | ---------------- | ----------- | --------------------------------------------- |
| `q`      | Có               | `màng chít` | Seed/chuỗi người dùng đang nhập               |
| `client` | Có trong adapter | `firefox`   | Yêu cầu response JSON tuple đơn giản          |
| `hl`     | Có trong adapter | `vi`        | Ngôn ngữ giao diện/gợi ý                      |
| `gl`     | Có trong adapter | `VN`        | Tín hiệu quốc gia, không phải volume database |

### Ví dụ cURL

```bash
curl --get 'https://suggestqueries.google.com/complete/search' \
  --data-urlencode 'client=firefox' \
  --data-urlencode 'hl=vi' \
  --data-urlencode 'gl=VN' \
  --data-urlencode 'q=màng chít'
```

### Response quan sát được

```json
[
  "màng chít",
  ["màng chít quấn pallet", "màng chít bọc hàng", "màng chít là gì"],
  [],
  { "google:suggestsubtypes": [[512, 19]] }
]
```

Hupuna chỉ đọc phần tử thứ hai — mảng suggestion. Các phần tử metadata còn lại không phải contract ổn định.

Kiểu dữ liệu tối thiểu:

```ts
type GoogleSuggestResponse = [
  query: string,
  suggestions: string[],
  ...metadata: unknown[],
];
```

Tài liệu chính thức chỉ mô tả cách Google tạo prediction, không tài liệu hóa endpoint này: [How Google autocomplete predictions work](https://support.google.com/websearch/answer/7368877).

## DuckDuckGo Suggest

| Thuộc tính                 | Giá trị                                                  |
| -------------------------- | -------------------------------------------------------- |
| Method                     | `GET`                                                    |
| Base URL                   | `https://duckduckgo.com/ac/`                             |
| Authentication             | Không có                                                 |
| Trạng thái                 | Endpoint web, không có developer contract/SLA chính thức |
| Content-Type quan sát được | `application/javascript; charset=UTF-8`                  |

### Query parameters đang dùng

| Tên    | Bắt buộc         | Ví dụ       | Ý nghĩa                               |
| ------ | ---------------- | ----------- | ------------------------------------- |
| `q`    | Có               | `màng chít` | Seed/chuỗi cần lấy suggestion         |
| `type` | Có trong adapter | `list`      | Ưu tiên response tuple dạng danh sách |

### Ví dụ cURL

```bash
curl --get 'https://duckduckgo.com/ac/' \
  --data-urlencode 'q=màng chít' \
  --data-urlencode 'type=list'
```

### Response tuple quan sát được

```json
["màng chít", ["màng chít", "màng chít bọc hàng", "màng chít quấn pallet"]]
```

Một số biến thể endpoint/client có thể trả object array:

```json
[{ "phrase": "màng chít" }, { "phrase": "màng chít bọc hàng" }]
```

Adapter Hupuna chấp nhận cả hai schema:

```ts
type DuckTupleResponse = [query: string, suggestions: string[]];
type DuckObjectResponse = Array<{ phrase: string }>;
```

DuckDuckGo xác nhận sản phẩm có tính năng auto-suggest và công bố các region code, nhưng không công bố `/ac/` như API ổn định: [DuckDuckGo URL parameters](https://duckduckgo.com/duckduckgo-help-pages/settings/params).

## Năm nguồn discovery bổ sung

| Nguồn                   | Endpoint/biến thể                                          | Vai trò                                     | Contract                                           |
| ----------------------- | ---------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------- |
| YouTube Suggest         | Google suggest với `ds=yt`                                 | Video intent, how-to, chủ đề có nhu cầu xem | Public web endpoint, không SLA                     |
| Google News Suggest     | Google suggest với `ds=n`                                  | Chủ đề tin tức và tính thời điểm            | Public web endpoint, không SLA                     |
| Google Shopping Suggest | Google suggest với `ds=sh`                                 | Product/commercial intent                   | Public web endpoint, không SLA                     |
| Bing Suggest            | `https://api.bing.com/osjson.aspx`                         | Đối chiếu search engine khác                | Best-effort; không phải Bing Search API thương mại |
| Wikipedia OpenSearch    | `https://{lang}.wikipedia.org/w/api.php?action=opensearch` | Entity và informational topic               | MediaWiki Action API chính thức                    |

Google vertical dùng cùng `client=firefox`, `hl`, `gl` và `q` như Google web
autocomplete, chỉ bổ sung `ds`. Bing nhận `query` và `market`. Wikipedia nhận
`search`, `limit=10`, `namespace=0` và `format=json`.

Microsoft đã retire Bing Search APIs thương mại từ 2025; adapter Bing của Hupuna
không giả là API đó và luôn được đánh dấu best-effort. Wikipedia OpenSearch có tài
liệu chính thức tại [MediaWiki API:Opensearch](https://www.mediawiki.org/wiki/API:Opensearch).

## Hành vi của adapter Hupuna

```text
POST /api/v1/research/runs
  → gọi 7 discovery provider song song
  → timeout từng request
  → retry tối đa 2 attempt
  → kiểm tra HTTP status
  → validate response bằng Zod
  → normalize Unicode/khoảng trắng/chữ thường
  → loại trùng bằng normalized keyword
  → gộp source provenance
  → bổ sung metric từ Google Ads Keyword Planner; DataForSEO là fallback
  → lưu research_runs + research_keywords
```

Ví dụ provenance sau khi gộp:

```text
Google Autocomplete
DuckDuckGo Suggest
YouTube Suggest + Google Shopping Suggest
Google Autocomplete + Bing Suggest + Seed input
Wikipedia OpenSearch
```

## Error contract nội bộ

Mỗi provider luôn trả summary, kể cả khi endpoint ngoài lỗi:

```ts
interface ProviderSummary {
  id: string;
  label: string;
  status: "succeeded" | "failed" | "not_configured";
  dataKind: "suggestions" | "metrics";
  itemCount: number;
  fetchedAt: string;
  detail: string;
}
```

Không đổi lỗi provider thành dữ liệu giả. Nếu một nguồn lỗi, sáu nguồn còn lại vẫn có thể hoàn thành research run.

## Giới hạn và quy tắc sử dụng

- Không có API key không đồng nghĩa với quyền gọi không giới hạn.
- Endpoint có thể đổi response, rate-limit hoặc chặn User-Agent/IP mà không báo trước.
- Không có quota/SLA chính thức để dùng làm nền tảng production duy nhất.
- Không gọi suggestion count là search volume và không suy ra CPC/KD.
- Không gửi PII, secret hoặc dữ liệu khách hàng nhạy cảm trong `q` vì query được gửi cho bên thứ ba.
- Nên debounce, cache ngắn hạn, giới hạn concurrency và có provider fallback.
- Muốn metric production phải dùng DataForSEO hoặc Google Ads Keyword Planning theo điều khoản chính thức.

## Mã nguồn liên quan

- Provider HTTP/parser/retry: `apps/api/src/modules/providers/autocomplete.providers.ts`.
- Merge/dedupe/metrics: `apps/api/src/modules/providers/multi-source-keyword-intelligence.service.ts`.
- Intent/group/match type: `apps/api/src/modules/providers/provider-utils.ts`.
- MongoDB persistence: `apps/api/src/modules/research/mongo-research.repository.ts`.
