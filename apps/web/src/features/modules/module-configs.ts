export interface ModuleMetric {
  readonly label: string;
  readonly value: string;
  readonly detail: string;
}

export interface ModuleTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface ModuleConfig {
  readonly slug: string;
  readonly kicker: string;
  readonly title: string;
  readonly description: string;
  readonly primaryAction: string;
  readonly secondaryAction: string;
  readonly metrics: readonly ModuleMetric[];
  readonly workflow: readonly {
    label: string;
    state: string;
    detail: string;
  }[];
  readonly tableTitle: string;
  readonly tableDescription: string;
  readonly table: ModuleTable;
  readonly signal: string;
}

export const MODULE_CONFIGS: Record<string, ModuleConfig> = {
  research: {
    slug: "research",
    kicker: "Research hub",
    title: "Đọc nhu cầu trước khi viết",
    description:
      "Hợp nhất seed, GSC, autocomplete và nguồn thị trường; giữ nguyên provenance cho từng tín hiệu.",
    primaryAction: "Tạo research run",
    secondaryAction: "Nhập CSV/XLSX",
    metrics: [
      { label: "Keywords", value: "12.460", detail: "11.982 đã normalize" },
      { label: "Questions", value: "1.840", detail: "340 câu hỏi mới" },
      { label: "Commercial", value: "2.916", detail: "23,4% bộ từ khóa" },
      { label: "Cần xác minh", value: "126", detail: "Confidence dưới 0,65" },
    ],
    workflow: [
      { label: "Collect", state: "done", detail: "7 nguồn discovery" },
      { label: "Normalize", state: "done", detail: "NFC, dấu và synonym" },
      { label: "Enrich", state: "active", detail: "Intent và entities" },
      { label: "Approve", state: "next", detail: "SEO Lead xác nhận" },
    ],
    tableTitle: "Từ khóa vừa thu thập",
    tableDescription: "Metric chỉ hiển thị khi có nguồn và thời điểm hợp lệ.",
    table: {
      headers: ["Keyword", "Intent", "Demand", "Nguồn", "Confidence"],
      rows: [
        [
          "màng xốp hơi chống sốc",
          "Commercial",
          "1.900 · estimated",
          "Microsoft Ads",
          "92%",
        ],
        [
          "bóng khí giá sỉ",
          "Transactional",
          "880 · observed",
          "Bing Webmaster",
          "96%",
        ],
        [
          "cách đóng gói hàng dễ vỡ",
          "Informational",
          "Trend +24%",
          "Google Trends",
          "86%",
        ],
        [
          "xốp hơi có tái sử dụng được không",
          "Informational",
          "No volume",
          "Autocomplete",
          "79%",
        ],
      ],
    },
    signal:
      "Không có volume Google hợp lệ cho 38% keyword; hệ thống giữ null thay vì suy diễn thành 0.",
  },
  competitors: {
    slug: "competitors",
    kicker: "Competitor intelligence",
    title: "Biết chính xác ai đang thắng SERP",
    description:
      "Tách đối thủ kinh doanh khỏi search competitor và định lượng khoảng trống theo keyword, cluster và page.",
    primaryAction: "So sánh domain",
    secondaryAction: "Thêm đối thủ",
    metrics: [
      {
        label: "Search competitors",
        value: "18",
        detail: "4 đối thủ trọng yếu",
      },
      { label: "Missing keywords", value: "877", detail: "142 cơ hội phù hợp" },
      { label: "Weak keywords", value: "216", detail: "54 near wins" },
      { label: "Content gaps", value: "39", detail: "12 cluster ưu tiên" },
    ],
    workflow: [
      { label: "Discover", state: "done", detail: "SERP overlap" },
      { label: "Qualify", state: "done", detail: "Đã loại marketplace" },
      { label: "Compare", state: "active", detail: "4 domain trọng yếu" },
      { label: "Act", state: "next", detail: "Đẩy sang opportunities" },
    ],
    tableTitle: "Keyword gap cần hành động",
    tableDescription:
      "Phân loại theo vị trí của website so với nhóm đối thủ đã xác nhận.",
    table: {
      headers: ["Keyword", "Gap", "Hupuna", "Đối thủ tốt nhất", "Action"],
      rows: [
        ["cuộn xốp hơi 1m2", "Missing", "—", "#3 · donggoihang.vn", "Create"],
        ["màng xốp bóp nổ", "Weak", "#18", "#5 · baobiviet.net", "Refresh"],
        [
          "túi khí chèn hàng",
          "Untapped",
          "—",
          "#7 · packaginghub.vn",
          "Research",
        ],
        ["xốp hơi đóng hàng", "Strong", "#4", "#11 · donggoihang.vn", "Defend"],
      ],
    },
    signal:
      "packaginghub.vn tăng 11% visibility trong 7 ngày nhờ cụm nội dung túi khí chèn hàng.",
  },
  strategy: {
    slug: "strategy",
    kicker: "Keyword strategy",
    title: "Từ danh sách thành bản đồ tăng trưởng",
    description:
      "Cluster hybrid, URL mapping và opportunity scoring biến dữ liệu nghiên cứu thành backlog có thể giao việc.",
    primaryAction: "Chạy clustering",
    secondaryAction: "Mở topical map",
    metrics: [
      { label: "Clusters", value: "186", detail: "172 confidence cao" },
      { label: "Pillar pages", value: "14", detail: "5 cần tạo mới" },
      { label: "Cannibalization", value: "9", detail: "3 mức nghiêm trọng" },
      { label: "Mapped URLs", value: "82%", detail: "34 cluster chưa map" },
    ],
    workflow: [
      { label: "Candidate", state: "done", detail: "Semantic candidates" },
      {
        label: "SERP overlap",
        state: "done",
        detail: "128 cluster có snapshot",
      },
      {
        label: "Manual review",
        state: "active",
        detail: "14 cluster cần duyệt",
      },
      { label: "Map URL", state: "next", detail: "Create / refresh / merge" },
    ],
    tableTitle: "Topical clusters",
    tableDescription:
      "Manual lock giúp quyết định của SEO Lead không bị job sau ghi đè.",
    table: {
      headers: ["Cluster", "Keywords", "Intent", "Target", "Priority"],
      rows: [
        ["Màng xốp hơi", "184", "Commercial", "Pillar mới", "94"],
        ["Bóng khí giá sỉ", "76", "Transactional", "/bang-gia-bong-khi", "89"],
        ["Đóng gói hàng dễ vỡ", "121", "Informational", "Pillar mới", "84"],
        ["Xốp PE Foam", "93", "Commercial", "/xop-pe-foam", "78"],
      ],
    },
    signal:
      "Có 3 URL cùng nhắm cluster “bóng khí đóng hàng”; đề xuất merge để giảm cannibalization.",
  },
  review: {
    slug: "review",
    kicker: "Human quality gate",
    title: "Duyệt điều quan trọng, không sửa việc lặp lại",
    description:
      "Review theo scorecard, comment có cấu trúc và version hash để AI học đúng mà không vượt quyền con người.",
    primaryAction: "Mở review queue",
    secondaryAction: "Cấu hình scorecard",
    metrics: [
      { label: "Chờ duyệt", value: "4", detail: "2 quá SLA hôm nay" },
      { label: "First-pass", value: "68%", detail: "+9 điểm so tháng trước" },
      { label: "Blocking issues", value: "7", detail: "4 factual · 3 intent" },
      { label: "Avg. cycle", value: "1,7", detail: "Lần sửa mỗi bài" },
    ],
    workflow: [
      { label: "Assign", state: "done", detail: "Reviewer độc lập" },
      { label: "Score", state: "active", detail: "7 tiêu chí" },
      { label: "Resolve", state: "next", detail: "Blocking comments" },
      { label: "Approve", state: "next", detail: "Khóa theo version" },
    ],
    tableTitle: "Review queue",
    tableDescription: "Bài thay đổi sau approval phải được duyệt lại.",
    table: {
      headers: ["Content", "Reviewer", "Score", "Blocking", "SLA"],
      rows: [
        ["Bảng giá bóng khí 2027", "Thu Trang", "91", "0", "Còn 3 giờ"],
        ["Màng xốp hơi chống sốc", "Thu Trang", "86", "2 factual", "Quá 1 giờ"],
        ["Đóng gói hàng dễ vỡ", "Quốc Bảo", "93", "0", "Đã duyệt"],
        ["Xốp hơi và mút PE", "Chưa gán", "78", "3", "Còn 18 giờ"],
      ],
    },
    signal:
      "Feedback tuần này cho thấy 31% revision đến từ claim thiếu nguồn; rule candidate đang chờ SEO Lead duyệt.",
  },
  publishing: {
    slug: "publishing",
    kicker: "Publishing operations",
    title: "Xuất bản an toàn, có thể truy vết",
    description:
      "Draft-first, idempotency và reconciliation bảo vệ website khỏi bài trùng hoặc ghi đè chỉnh sửa trên CMS.",
    primaryAction: "Lên lịch bài",
    secondaryAction: "Kết nối CMS",
    metrics: [
      { label: "Đã lên lịch", value: "7", detail: "Trong 14 ngày tới" },
      {
        label: "Published 30d",
        value: "27",
        detail: "100% reconcile thành công",
      },
      { label: "CMS targets", value: "1", detail: "WordPress healthy" },
      { label: "Sync conflicts", value: "0", detail: "Không có xung đột" },
    ],
    workflow: [
      { label: "Preflight", state: "done", detail: "Metadata + assets" },
      { label: "Approve", state: "done", detail: "Version hash hợp lệ" },
      { label: "Schedule", state: "active", detail: "Theo content calendar" },
      { label: "Reconcile", state: "next", detail: "Fetch lại từ CMS" },
    ],
    tableTitle: "Lịch xuất bản",
    tableDescription:
      "Mặc định tạo WordPress draft; publish trực tiếp cần policy cho phép.",
    table: {
      headers: ["Bài viết", "Target", "Mode", "Lịch", "Trạng thái"],
      rows: [
        [
          "7 bước đóng gói hàng dễ vỡ",
          "hupuna.com.vn",
          "Scheduled",
          "05/12 · 08:30",
          "Ready",
        ],
        [
          "Bảng giá bóng khí 2027",
          "hupuna.com.vn",
          "Draft",
          "Sau approval",
          "Waiting",
        ],
        [
          "Màng xốp hơi chống sốc",
          "hupuna.com.vn",
          "Draft",
          "Chưa đặt",
          "Blocked",
        ],
        [
          "FAQ túi khí chèn hàng",
          "hupuna.com.vn",
          "Draft",
          "09/12 · 09:00",
          "Preflight",
        ],
      ],
    },
    signal:
      "WordPress connector khỏe. Application password còn hiệu lực và lần reconcile cuối không có diff.",
  },
  performance: {
    slug: "performance",
    kicker: "Measure and learn",
    title: "Đo tác động theo page, query và cluster",
    description:
      "Baseline trước publish, annotation mỗi lần update và cửa sổ 7/28/90 ngày giúp tách tín hiệu khỏi cảm tính.",
    primaryAction: "Tạo báo cáo",
    secondaryAction: "Đồng bộ GSC",
    metrics: [
      {
        label: "Organic clicks",
        value: "18.420",
        detail: "+18,6% trong 28 ngày",
      },
      { label: "Impressions", value: "624K", detail: "+12,4% trong 28 ngày" },
      { label: "Near wins", value: "54", detail: "Position 4–20" },
      { label: "Content decay", value: "8", detail: "Giảm >20% clicks" },
    ],
    workflow: [
      { label: "Baseline", state: "done", detail: "Trước publish 28 ngày" },
      { label: "Observe", state: "active", detail: "7 / 28 / 90 ngày" },
      { label: "Detect", state: "next", detail: "Near-win và decay" },
      { label: "Refresh", state: "next", detail: "Quay lại content studio" },
    ],
    tableTitle: "Cơ hội tối ưu sau xuất bản",
    tableDescription:
      "Hiệu suất là tín hiệu; không mặc định coi correlation là causation.",
    table: {
      headers: ["Page", "Clicks 28d", "Delta", "Avg. position", "Decision"],
      rows: [
        ["/xop-hoi-dong-goi", "3.842", "+24%", "5,8", "Defend"],
        ["/bang-gia-bong-khi", "1.916", "+8%", "9,4", "Improve CTR"],
        ["/xop-pe-foam", "1.104", "-23%", "12,1", "Refresh"],
        ["/tui-khi-chen-hang", "786", "+41%", "8,7", "Expand cluster"],
      ],
    },
    signal:
      "Trang xốp PE Foam giảm 23% clicks sau 3 tháng; đưa vào workflow update_required.",
  },
  "site-audit": {
    slug: "site-audit",
    kicker: "Technical health",
    title: "Biết lỗi nào thực sự chặn tăng trưởng",
    description:
      "Crawl có giới hạn, issue mapping và so sánh các lần chạy giúp đội ngũ sửa theo tác động thay vì số lượng lỗi.",
    primaryAction: "Chạy site audit",
    secondaryAction: "Cấu hình crawler",
    metrics: [
      { label: "Health score", value: "87", detail: "+4 điểm từ lần trước" },
      { label: "URLs crawled", value: "1.284", detail: "18 URL mới" },
      { label: "Critical", value: "6", detail: "2 lỗi canonical" },
      { label: "Warnings", value: "73", detail: "21 lỗi đã giảm" },
    ],
    workflow: [
      { label: "Scope", state: "done", detail: "robots + allowlist" },
      { label: "Crawl", state: "done", detail: "4 req/s" },
      { label: "Prioritize", state: "active", detail: "Theo traffic impact" },
      { label: "Verify fix", state: "next", detail: "Crawl comparison" },
    ],
    tableTitle: "Lỗi ưu tiên",
    tableDescription:
      "Severity kết hợp số URL, page value và khả năng ảnh hưởng index/ranking.",
    table: {
      headers: ["Issue", "Severity", "URLs", "Traffic affected", "Owner"],
      rows: [
        [
          "Canonical trỏ sang URL 404",
          "Critical",
          "2",
          "1.840 clicks",
          "Technical SEO",
        ],
        ["Trang mồ côi trong cluster", "High", "11", "620 clicks", "Content"],
        ["Title trùng lặp", "Medium", "24", "390 clicks", "SEO Lead"],
        ["Ảnh thiếu alt text", "Low", "48", "—", "Content"],
      ],
    },
    signal:
      "Hai canonical sai nằm trên page có traffic cao; đây là việc cần xử lý trước 48 cảnh báo alt text.",
  },
};

const DEDICATED_MODULES = new Set([
  "research",
  "strategy",
  "review",
  "publishing",
]);

export const MODULE_SLUGS = Object.keys(MODULE_CONFIGS).filter(
  (slug) => !DEDICATED_MODULES.has(slug),
);
