# Google Ads Keyword Planner connector

Connector này lấy search volume lịch sử chính thức bằng Google Ads API v26. Đây là
metric Keyword Planner, không phải số lượng gợi ý của Autocomplete và cũng không
phải impression của Search Console.

## Dữ liệu được ánh xạ

| Google Ads API         | Hupuna SEO               | Ghi chú                                            |
| ---------------------- | ------------------------ | -------------------------------------------------- |
| `avgMonthlySearches`   | `volume`                 | Trung bình theo khoảng lịch sử của Google          |
| `monthlySearchVolumes` | `trend`                  | % thay đổi tháng mới nhất so với các tháng còn lại |
| `competitionIndex`     | `competitionIndex`       | Mức cạnh tranh quảng cáo từ 0–100                  |
| `averageCpcMicros`     | `cpcUsd`                 | Chỉ khi currency của tài khoản là USD              |
| `closeVariants`        | cùng metric với biến thể | Google có thể gộp keyword gần giống                |

## Điều kiện truy cập

Google không thu phí theo từng request như một data marketplace, nhưng connector
không phải API ẩn danh miễn phí. Bạn cần:

1. Google Ads customer có quyền dùng Keyword Planner.
2. Google Cloud project đã bật Google Ads API.
3. Google Ads developer token với access level phù hợp.
4. OAuth client ID, client secret và refresh token có scope
   `https://www.googleapis.com/auth/adwords`.

## Biến môi trường

```dotenv
GOOGLE_ADS_DEVELOPER_TOKEN=
GOOGLE_ADS_CLIENT_ID=
GOOGLE_ADS_CLIENT_SECRET=
GOOGLE_ADS_REFRESH_TOKEN=
GOOGLE_ADS_CUSTOMER_ID=
GOOGLE_ADS_LOGIN_CUSTOMER_ID=
GOOGLE_ADS_API_VERSION=v26
GOOGLE_ADS_LANGUAGE_CONSTANT=languageConstants/1040
GOOGLE_ADS_GEO_TARGET_CONSTANT=geoTargetConstants/2704
GOOGLE_ADS_CURRENCY_CODE=VND
```

`CUSTOMER_ID` và `LOGIN_CUSTOMER_ID` chỉ chứa chữ số, không có dấu gạch. Trường
`LOGIN_CUSTOMER_ID` chỉ cần khi truy cập client account qua manager account.

## Fallback và kiểm tra

- Google Ads thành công và có metric: không gọi DataForSEO, tránh phát sinh phí.
- Google Ads thiếu cấu hình, lỗi hoặc trả rỗng: thử DataForSEO nếu có credential.
- Cả hai không khả dụng: `volume`, `KD` và `CPC` giữ `null`; UI giải thích nguồn nào
  thiếu thay vì sinh số giả.
- Trang **Tích hợp** cho biết connector đã đủ biến môi trường hay chưa. Kết quả gọi
  thật và lỗi provider được hiển thị trong từng Research run.

Tham khảo:

- [Generate historical metrics](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-historical-metrics)
- [OAuth for Google Ads API](https://developers.google.com/google-ads/api/docs/oauth/overview)
- [Codes and formats](https://developers.google.com/google-ads/api/data/codes-formats)
