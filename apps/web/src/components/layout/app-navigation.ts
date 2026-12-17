import {
  AudioLines,
  BarChart3,
  FileText,
  Gauge,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { ROUTES, type AppRoute } from "@/constants/routes";

export interface ModuleItem {
  readonly label: string;
  readonly shortLabel: string;
  readonly href: AppRoute;
  readonly icon: LucideIcon;
}

export interface NavigationGroup {
  readonly label?: string;
  readonly items: readonly {
    readonly label: string;
    readonly href: AppRoute;
    readonly badge?: string;
  }[];
}

export const modules: readonly ModuleItem[] = [
  { label: "SEO", shortLabel: "SEO", href: ROUTES.RESEARCH, icon: Search },
  {
    label: "Trí tuệ nhân tạo",
    shortLabel: "AI",
    href: ROUTES.CONTENT,
    icon: Sparkles,
  },
  {
    label: "Lưu lượng & Thị trường",
    shortLabel: "Traffic",
    href: ROUTES.PERFORMANCE,
    icon: BarChart3,
  },
  {
    label: "Địa phương",
    shortLabel: "Local",
    href: ROUTES.PERFORMANCE,
    icon: MapPin,
  },
  {
    label: "Nội dung",
    shortLabel: "Content",
    href: ROUTES.CONTENT,
    icon: FileText,
  },
  {
    label: "Quảng cáo",
    shortLabel: "Ads",
    href: ROUTES.COMPETITORS,
    icon: Target,
  },
  {
    label: "AI PR",
    shortLabel: "AI PR",
    href: ROUTES.STRATEGY,
    icon: AudioLines,
  },
  {
    label: "Mạng xã hội",
    shortLabel: "Social",
    href: ROUTES.PUBLISHING,
    icon: MessageCircle,
  },
  {
    label: "Báo cáo",
    shortLabel: "Reports",
    href: ROUTES.OVERVIEW,
    icon: Gauge,
  },
  {
    label: "Ứng dụng",
    shortLabel: "Apps",
    href: ROUTES.OPERATIONS,
    icon: LayoutGrid,
  },
];

export const navigation: readonly NavigationGroup[] = [
  {
    items: [
      { label: "Dự án", href: ROUTES.OVERVIEW },
      { label: "Bảng điều khiển", href: ROUTES.OVERVIEW },
    ],
  },
  {
    label: "Hiệu suất trang web",
    items: [
      { label: "Kiểm tra trang web", href: ROUTES.SITE_AUDIT },
      { label: "Theo dõi vị trí", href: ROUTES.PERFORMANCE },
    ],
  },
  {
    label: "Phân tích cạnh tranh",
    items: [
      { label: "Tổng quan về miền", href: ROUTES.COMPETITORS },
      { label: "Xếp hạng hữu cơ", href: ROUTES.COMPETITORS },
      { label: "Các trang hàng đầu", href: ROUTES.COMPETITORS },
      { label: "So sánh tên miền", href: ROUTES.COMPETITORS },
      { label: "Khoảng cách từ khóa", href: ROUTES.COMPETITORS },
    ],
  },
  {
    label: "Nghiên cứu từ khóa",
    items: [
      { label: "Tổng quan về từ khóa", href: ROUTES.RESEARCH },
      { label: "Công cụ ma thuật từ khóa", href: ROUTES.RESEARCH },
      { label: "Chiến lược từ khóa", href: ROUTES.STRATEGY, badge: "mới" },
      { label: "Từ khóa đã lưu", href: ROUTES.RESEARCH },
    ],
  },
  {
    label: "Ý tưởng nội dung",
    items: [
      { label: "Trợ lý viết bài SEO", href: ROUTES.CONTENT },
      { label: "Nghiên cứu chủ đề", href: ROUTES.CONTENT },
      { label: "Duyệt bài", href: ROUTES.REVIEW },
    ],
  },
  {
    label: "Xuất bản & hệ thống",
    items: [
      { label: "Xuất bản", href: ROUTES.PUBLISHING },
      { label: "Tích hợp dữ liệu", href: ROUTES.OPERATIONS },
    ],
  },
];

export const activeLabels: Readonly<Record<string, string>> = {
  [ROUTES.OVERVIEW]: "Bảng điều khiển",
  [ROUTES.RESEARCH]: "Công cụ ma thuật từ khóa",
  [ROUTES.COMPETITORS]: "Khoảng cách từ khóa",
  [ROUTES.STRATEGY]: "Chiến lược từ khóa",
  [ROUTES.CONTENT]: "Trợ lý viết bài SEO",
  [ROUTES.REVIEW]: "Duyệt bài",
  [ROUTES.PUBLISHING]: "Xuất bản",
  [ROUTES.PERFORMANCE]: "Theo dõi vị trí",
  [ROUTES.SITE_AUDIT]: "Kiểm tra trang web",
  [ROUTES.OPERATIONS]: "Tích hợp dữ liệu",
};
