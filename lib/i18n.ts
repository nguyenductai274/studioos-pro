export type Lang = "vi" | "en";

export const NAV = [
  { href: "/", icon: "LayoutDashboard", vi: "Tổng quan", en: "Overview" },
  { href: "/channels", icon: "Tv", vi: "Quản lý kênh", en: "Channels" },
  { href: "/content", icon: "Clapperboard", vi: "Nội dung & Video", en: "Content & Videos" },
  { href: "/schedule", icon: "CalendarDays", vi: "Lịch đăng video", en: "Publishing calendar" },
  { href: "/production", icon: "Factory", vi: "Xưởng sản xuất", en: "Production studio" },
  { href: "/ai", icon: "Bot", vi: "AI Command Center", en: "AI Command Center" },
  { href: "/analytics", icon: "LineChart", vi: "Phân tích Analytics", en: "Analytics" },
  { href: "/ypp", icon: "BadgeDollarSign", vi: "Tiến độ kiếm tiền YPP", en: "YPP progress" },
  { href: "/finance", icon: "Wallet", vi: "Doanh thu & Chi phí", en: "Revenue & Costs", perm: "revenue.view" },
  { href: "/comments", icon: "MessagesSquare", vi: "Bình luận", en: "Comments" },
  { href: "/competitors", icon: "Swords", vi: "Theo dõi đối thủ", en: "Competitors" },
  { href: "/trends", icon: "TrendingUp", vi: "Nghiên cứu xu hướng", en: "Trend research" },
  { href: "/seo", icon: "Search", vi: "SEO & Từ khóa", en: "SEO & Keywords" },
  { href: "/library", icon: "FolderOpen", vi: "Thư viện tài nguyên", en: "Asset library" },
  { href: "/team", icon: "Users", vi: "Quản lý nhân sự", en: "Team" },
  { href: "/tasks", icon: "ListChecks", vi: "Công việc & Checklist", en: "Tasks & Checklist" },
  { href: "/reports", icon: "FileBarChart", vi: "Báo cáo", en: "Reports" },
  { href: "/automation", icon: "Workflow", vi: "Tự động hóa", en: "Automation" },
  { href: "/integrations", icon: "KeyRound", vi: "API & OAuth", en: "API & OAuth" },
  { href: "/settings", icon: "Settings", vi: "Cài đặt", en: "Settings" },
] as const;

const DICT = {
  stealthOn: { vi: "Đang ẩn danh", en: "Stealth on" },
  stealthOff: { vi: "Ẩn danh", en: "Stealth" },
  sync: { vi: "Sync YouTube", en: "Sync YouTube" },
  newProject: { vi: "Dự án video", en: "Video project" },
  liveChannels: { vi: "Kênh đang hoạt động", en: "Active channels" },
  logout: { vi: "Đăng xuất", en: "Log out" },
  demoBanner: { vi: "DEMO MODE — dữ liệu giả lập để kiểm thử, không phải số liệu thật", en: "DEMO MODE — simulated data for testing, not real figures" },
} as const;

export function t(key: keyof typeof DICT, lang: Lang) {
  return DICT[key][lang];
}
