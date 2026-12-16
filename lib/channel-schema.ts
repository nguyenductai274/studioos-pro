import { z } from "zod";

const optStr = z.string().trim().max(5000).optional().nullable().transform((v) => (v === "" ? null : v));
const optDate = z.string().optional().nullable().transform((v) => (v ? new Date(v.slice(0, 10) + "T00:00:00.000Z") : null));

export const channelSchema = z.object({
  youtubeChannelId: z.string().trim().regex(/^UC[\w-]{22}$/, "Channel ID phải có dạng UC + 22 ký tự"),
  name: z.string().trim().min(1).max(200),
  code: z.string().trim().max(6).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  handle: optStr,
  netName: optStr,
  brandName: optStr,
  topic: optStr,
  project: optStr,
  createdDate: optDate,
  receivedDate: optDate,
  startPostingDate: optDate,
  receiveProfile: optStr,
  managerId: optStr,
  groupId: optStr,
  targetMarket: optStr,
  language: optStr,
  languageNote: optStr,
  goals: optStr,
  notes: optStr,
  frequencyType: z.enum(["EVERY_N_DAYS", "WEEKDAYS", "MANUAL"]).optional(),
  frequencyEveryN: z.coerce.number().int().min(1).max(60).optional().nullable(),
  frequencyWeekdays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
  frequencyLabel: optStr,
  publishTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable().or(z.literal("").transform(() => null)),
  timezone: z.string().optional(),
  status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]).optional(),
  monetizationStatus: z.enum(["UNKNOWN", "NOT_ELIGIBLE", "ELIGIBLE", "IN_REVIEW", "MONETIZED", "REJECTED"]).optional(),
  config: z.record(z.string(), z.union([z.string(), z.boolean(), z.number(), z.null()])).optional(),
  yppTargets: z.any().optional(),
});

export const CONFIG_FIELDS: { key: string; label: string; textarea?: boolean }[] = [
  { key: "scriptStyle", label: "Phong cách kịch bản", textarea: true },
  { key: "thumbnailStyle", label: "Phong cách thumbnail", textarea: true },
  { key: "voice", label: "Giọng đọc" },
  { key: "videoFormat", label: "Video format" },
  { key: "videoLength", label: "Độ dài video" },
  { key: "keywords", label: "Bộ từ khóa", textarea: true },
  { key: "titleTemplate", label: "Mẫu tiêu đề", textarea: true },
  { key: "descriptionTemplate", label: "Mẫu description", textarea: true },
  { key: "checklist", label: "Checklist riêng (mỗi dòng 1 mục)", textarea: true },
];

export const MONETIZATION_LABEL: Record<string, string> = {
  UNKNOWN: "Chưa cập nhật", NOT_ELIGIBLE: "Chưa đủ điều kiện", ELIGIBLE: "Đủ điều kiện", IN_REVIEW: "Đang xét duyệt", MONETIZED: "Đã bật kiếm tiền", REJECTED: "Bị từ chối",
};
