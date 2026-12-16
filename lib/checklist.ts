export const PUBLISH_CHECKLIST = [
  { key: "script_done", label: "Kịch bản hoàn thành" },
  { key: "fact_check", label: "Kiểm tra tính chính xác nội dung" },
  { key: "copyright", label: "Kiểm tra copyright" },
  { key: "asset_license", label: "Kiểm tra giấy phép tài nguyên" },
  { key: "reused_content", label: "Đánh giá nguy cơ reused content" },
  { key: "visual_quality", label: "Kiểm tra chất lượng hình ảnh" },
  { key: "voice_quality", label: "Kiểm tra chất lượng voice" },
  { key: "music", label: "Kiểm tra nhạc nền" },
  { key: "subtitle", label: "Kiểm tra subtitle" },
  { key: "thumbnail", label: "Kiểm tra thumbnail" },
  { key: "seo", label: "Kiểm tra SEO" },
  { key: "policy", label: "Kiểm tra chính sách YouTube" },
  { key: "ai_disclosure", label: "Kiểm tra yêu cầu khai báo nội dung tổng hợp/chỉnh sửa bằng AI" },
  { key: "approved", label: "Người phụ trách phê duyệt" },
] as const;

export type ChecklistState = Record<string, { done: boolean; by?: string; at?: string; note?: string }>;

export const CHECKLIST_DISCLAIMER =
  "Checklist chỉ hỗ trợ quy trình nội bộ. Hoàn thành checklist KHÔNG đảm bảo video không vi phạm bản quyền/chính sách hay chắc chắn được bật kiếm tiền.";
