# ADR-010: Mở rộng metric provider và bộ lọc Keyword Magic

- Trạng thái: Accepted
- Ngày: 2026-12-07

## Bối cảnh

Guest MCP chỉ có metric cached cho tối đa năm hàng nên không đủ độ phủ để ra quyết
định production. Giao diện hiện mới lọc được ngưỡng volume tối thiểu, KD tối đa,
intent, nguồn và trạng thái metric; chưa đủ để xử lý một working set lớn.

## Quyết định

Thêm hai adapter metric production:

1. SE Ranking Keyword Research bulk: volume, CPC, paid competition, KD, intent và
   trend từ lịch sử volume.
2. Ahrefs Keywords Explorer overview: volume, CPC, KD, intent và SERP features.

Hai adapter chỉ gọi khi có API key, có giới hạn keyword mỗi run và tham gia waterfall
trước Guest MCP. Không scrape giao diện và không gọi nguồn không chính thức.

Mở rộng filter contract để hỗ trợ khoảng volume/KD/CPC/competition, include/exclude,
số từ, xu hướng, confidence, độ mới, SERP feature, metric availability, nguồn và sắp
xếp. Filter chạy trên snapshot đã lưu nên không làm phát sinh chi phí provider.

## Hệ quả

- Research có 7 discovery source và tối đa 8 metric source.
- Operations registry có 20 connector; số active phụ thuộc credential local.
- Dữ liệu cũ vẫn tương thích vì competition index là nullable/optional.
- Search volume vẫn là `null` khi provider không trả dữ liệu.

## Tài liệu

- https://docs.ahrefs.com/en/api/reference/keywords-explorer/get-overview
- https://seranking.com/api/data/keyword-research/
