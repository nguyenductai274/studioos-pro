import { z } from "zod";

const tier = z.object({ subscribers: z.coerce.number().int().min(0), watchHours: z.coerce.number().min(0), shortsViews90d: z.coerce.number().int().min(0) });

/** Whitelist + validation cho từng khóa cài đặt workspace. */
export const SETTING_SCHEMAS = {
  defaultPublishTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Định dạng HH:mm"),
  displayTimezone: z.enum(["Asia/Ho_Chi_Minh", "America/New_York", "America/Chicago", "America/Los_Angeles", "Asia/Tokyo", "UTC"]),
  fxUsdVnd: z.coerce.number().min(1000).max(100000),
  scheduleHorizonDays: z.coerce.number().refine((v) => [30, 60, 90].includes(v), "Chỉ 30/60/90"),
  reminderHoursBefore: z.coerce.number().int().min(0).max(240),
  lateGraceHours: z.coerce.number().min(0).max(72),
  workspaceTitle: z.string().trim().min(1).max(120),
  owner: z.object({ name: z.string().max(120), team: z.string().max(120), department: z.string().max(120) }).nullable(),
  ypp: z.object({ lowerTier: tier.extend({ publicUploads90d: z.coerce.number().int().min(0) }), fullTier: tier, verifiedNote: z.string().max(2000) }),
  approval: z.object({ requireApprovalForReplies: z.boolean(), requireApprovalForMetadata: z.boolean() }),
} as const;
export type SettingKey = keyof typeof SETTING_SCHEMAS;
