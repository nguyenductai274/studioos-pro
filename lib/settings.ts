import { prisma } from "./db";

export type WorkspaceSettings = {
  defaultPublishTime: string; // HH:mm
  displayTimezone: string;
  fxUsdVnd: number; // tỷ giá nhập tay
  fxUpdatedAt: string | null;
  scheduleHorizonDays: 30 | 60 | 90;
  reminderHoursBefore: number;
  lateGraceHours: number;
  workspaceTitle: string;
  owner: { name: string; team: string; department: string } | null;
  ypp: YppDefaults;
  approval: { requireApprovalForReplies: boolean; requireApprovalForMetadata: boolean };
};

export type YppDefaults = {
  // Ngưỡng tham khảo — có thể thay đổi theo chính sách YouTube và quốc gia. Luôn đối chiếu trang Trợ giúp chính thức.
  lowerTier: { subscribers: number; publicUploads90d: number; watchHours: number; shortsViews90d: number };
  fullTier: { subscribers: number; watchHours: number; shortsViews90d: number };
  verifiedNote: string;
};

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  defaultPublishTime: "19:00",
  displayTimezone: "Asia/Ho_Chi_Minh",
  fxUsdVnd: 25000,
  fxUpdatedAt: null,
  scheduleHorizonDays: 60,
  reminderHoursBefore: 24,
  lateGraceHours: 0,
  workspaceTitle: "STUDIOOS PRO",
  owner: null,
  ypp: {
    lowerTier: { subscribers: 500, publicUploads90d: 3, watchHours: 3000, shortsViews90d: 3_000_000 },
    fullTier: { subscribers: 1000, watchHours: 4000, shortsViews90d: 10_000_000 },
    verifiedNote:
      "Ngưỡng mặc định theo mô tả YPP công khai (support.google.com/youtube/answer/72851). Chưa xác minh trực tuyến từ máy chủ này — hãy kiểm tra lại trang chính thức và điều kiện theo quốc gia trước khi dùng để ra quyết định.",
  },
  approval: { requireApprovalForReplies: true, requireApprovalForMetadata: true },
};

export async function getSettings(workspaceId: string): Promise<WorkspaceSettings> {
  const rows = await prisma.setting.findMany({ where: { workspaceId } });
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s as WorkspaceSettings;
}

export async function setSetting(workspaceId: string, key: keyof WorkspaceSettings, value: unknown) {
  const v = JSON.parse(JSON.stringify(value));
  await prisma.setting.upsert({ where: { workspaceId_key: { workspaceId, key } }, create: { workspaceId, key, value: v }, update: { value: v } });
}
