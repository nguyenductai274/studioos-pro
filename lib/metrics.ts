// Tổng hợp số liệu cho Dashboard/Analytics/Báo cáo. Chỉ dùng dữ liệu đã lưu (API hoặc nhập tay); thiếu => null.
import { prisma } from "./db";
import { addDaysKey, dateKey, keyToDate, localDateKey, todayKey } from "./time";
import type { Ctx } from "./auth";
import { channelWhere } from "./scope";
import { viewChannel } from "./stealth";
import { getSettings } from "./settings";

export const STAGES = ["IDEA", "RESEARCH", "SCRIPT", "PROMPT", "VOICE", "IMAGE", "VIDEO", "EDIT", "THUMBNAIL", "SEO", "REVIEW", "SCHEDULED", "PUBLISHED", "ANALYZE"] as const;
export const STAGE_LABEL: Record<string, string> = {
  IDEA: "Ý tưởng", RESEARCH: "Research", SCRIPT: "Kịch bản", PROMPT: "Prompt", VOICE: "Voice", IMAGE: "Tạo hình ảnh", VIDEO: "Tạo video",
  EDIT: "Dựng video", THUMBNAIL: "Thumbnail", SEO: "SEO", REVIEW: "Kiểm duyệt", SCHEDULED: "Lên lịch", PUBLISHED: "Xuất bản", ANALYZE: "Phân tích hiệu suất",
};
export const stageIndex = (s: string) => STAGES.indexOf(s as (typeof STAGES)[number]);

export async function loadChannels(ctx: Ctx, includeArchived = false) {
  const rows = await prisma.channel.findMany({
    where: channelWhere(ctx, includeArchived ? {} : { status: { not: "ARCHIVED" } }),
    orderBy: { sortOrder: "asc" },
    include: { credential: { select: { status: true, lastError: true, verifiedChannelId: true, connectedAt: true } }, milestones: true, group: true, manager: { select: { id: true, name: true } }, musicLibraries: { include: { musicLibrary: true } } },
  });
  return rows.map((c) => ({ ...viewChannel(c, ctx), raw: c }));
}
export type ChannelView = Awaited<ReturnType<typeof loadChannels>>[number];

/** Delta lượt xem / subs giữa snapshot mới nhất và snapshot cách N ngày (chỉ khi có đủ 2 snapshot) */
export async function snapshotDeltas(channelIds: string[], windows = [1, 2, 7, 28]) {
  const since = keyToDate(addDaysKey(dateKey(new Date()), -Math.max(...windows) - 2));
  const snaps = await prisma.channelMetric.findMany({ where: { channelId: { in: channelIds }, date: { gte: since } }, orderBy: { date: "asc" } });
  const out: Record<string, Record<number, { views: number | null; subs: number | null; exact: boolean }>> = {};
  for (const id of channelIds) {
    const s = snaps.filter((x) => x.channelId === id);
    out[id] = {};
    const last = s[s.length - 1];
    for (const w of windows) {
      if (!last) { out[id][w] = { views: null, subs: null, exact: false }; continue; }
      const target = addDaysKey(dateKey(last.date), -w);
      const base = [...s].reverse().find((x) => dateKey(x.date) <= target);
      out[id][w] = base
        ? { views: last.viewCount !== null && base.viewCount !== null ? last.viewCount - base.viewCount : null, subs: last.subscriberCount !== null && base.subscriberCount !== null ? last.subscriberCount - base.subscriberCount : null, exact: dateKey(base.date) === target }
        : { views: null, subs: null, exact: false };
    }
  }
  return out;
}

export type DashFilter = { channel?: string; topic?: string; manager?: string; group?: string };

export async function dashboardData(ctx: Ctx, filter: DashFilter = {}) {
  const ws = ctx.workspace.id;
  const settings = await getSettings(ws);
  const tz = settings.displayTimezone;
  const allChannels = await loadChannels(ctx);
  const channels = allChannels.filter((c) => (!filter.channel || c.id === filter.channel) && (!filter.topic || c.raw.topic === filter.topic) && (!filter.manager || c.raw.managerId === filter.manager) && (!filter.group || c.raw.groupId === filter.group));
  const ids = channels.map((c) => c.id);
  const today = todayKey(tz);
  const now = new Date();
  const synced = channels.filter((c) => c.raw.statsSyncedAt);
  const sum = (f: (c: (typeof channels)[number]) => number | null) => (synced.length ? synced.reduce((a, c) => a + (f(c) ?? 0), 0) : null);

  const d28 = keyToDate(addDaysKey(today, -28));
  const [analytics28, projects, slots, revenue, expenses, videosPublished, topVideos, deltas] = await Promise.all([
    prisma.analyticsDaily.findMany({ where: { channelId: { in: ids }, date: { gte: d28 } } }),
    prisma.videoProject.findMany({ where: { workspaceId: ws, isTemplate: false, OR: [{ channelId: { in: ids } }, { channelId: null }] }, select: { id: true, title: true, stage: true, channelId: true, deadline: true, plannedPublishAt: true, thumbnailUrl: true, thumbnailPrompt: true, cost: true, costCurrency: true, assigneeId: true } }),
    prisma.scheduleSlot.findMany({ where: { channelId: { in: ids }, scheduledAt: { gte: keyToDate(addDaysKey(today, -60)), lte: keyToDate(addDaysKey(today, 30)) } }, include: { videoProject: { select: { id: true, title: true, stage: true, thumbnailUrl: true } } }, orderBy: { scheduledAt: "asc" } }),
    prisma.revenue.findMany({ where: { workspaceId: ws } }),
    prisma.expense.findMany({ where: { workspaceId: ws } }),
    prisma.video.count({ where: { channelId: { in: ids } } }),
    prisma.video.findMany({ where: { channelId: { in: ids }, viewCount: { not: null } }, orderBy: { viewCount: "desc" }, take: 10, include: { channel: { select: { code: true, color: true } } } }),
    snapshotDeltas(ids),
  ]);
  const toUsd = (a: number, c: string) => (c === "VND" ? a / settings.fxUsdVnd : a);
  const revReceived = revenue.filter((r) => r.kind === "RECEIVED").reduce((a, r) => a + toUsd(r.amount, r.currency), 0);
  const revEstimatedManual = revenue.filter((r) => r.kind === "ESTIMATED").reduce((a, r) => a + toUsd(r.amount, r.currency), 0);
  const revEstimatedApi = analytics28.some((a) => a.estimatedRevenue !== null) ? analytics28.reduce((a, r) => a + (r.estimatedRevenue ?? 0), 0) : null;
  const totalCost = expenses.reduce((a, e) => a + toUsd(e.amount, e.currency), 0) + projects.reduce((a, p) => a + (p.cost ? toUsd(p.cost, p.costCurrency) : 0), 0);
  const watchMin28 = analytics28.length ? analytics28.reduce((a, r) => a + (r.estimatedMinutesWatched ?? 0), 0) : null;
  const analyticsChannels = new Set(analytics28.map((a) => a.channelId)).size;

  const slotView = slots.map((s) => {
    const ch = channels.find((c) => c.id === s.channelId)!;
    return { ...s, ch, dayKey: localDateKey(s.scheduledAt, tz) };
  });
  const todaySlots = slotView.filter((s) => s.dayKey === today && s.status !== "SKIPPED");
  const lateSlots = slotView.filter((s) => s.verification === "MISSED" || s.verification === "LATE");
  const unverified = slotView.filter((s) => s.verification === "UNVERIFIED");
  const upcoming = slotView.filter((s) => s.scheduledAt > now && s.status !== "SKIPPED");
  const inProduction = projects.filter((p) => stageIndex(p.stage) < stageIndex("SCHEDULED"));
  const scheduledProjects = projects.filter((p) => p.stage === "SCHEDULED");
  const missingThumb = projects.filter((p) => !p.thumbnailUrl && stageIndex(p.stage) >= stageIndex("EDIT") && stageIndex(p.stage) <= stageIndex("SCHEDULED"));
  const dueToday = projects.filter((p) => p.deadline && localDateKey(p.deadline, tz) === today && stageIndex(p.stage) < stageIndex("PUBLISHED"));
  const overdueProjects = projects.filter((p) => p.deadline && p.deadline < now && stageIndex(p.stage) < stageIndex("SCHEDULED"));

  // Chuỗi lượt xem theo ngày (Analytics API nếu có; nếu không thì delta snapshot)
  const daily: Record<string, Record<string, number | string>> = {};
  for (const a of analytics28) {
    const k = dateKey(a.date);
    daily[k] ??= { date: k };
    daily[k][a.channelId] = ((daily[k][a.channelId] as number) ?? 0) + (a.views ?? 0);
  }
  const dailySeries = Object.values(daily).sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return {
    settings, tz, today, channels, allChannels, deltas, topVideos,
    totals: {
      channels: channels.length,
      syncedChannels: synced.length,
      views: sum((c) => c.raw.viewCount),
      subs: sum((c) => c.raw.subscriberCount),
      videos: sum((c) => c.raw.videoCount),
      videosInDb: videosPublished,
      watchHours28: watchMin28 === null ? null : watchMin28 / 60,
      analyticsChannels,
      revReceived, revEstimatedManual, revEstimatedApi, totalCost,
      profit: revReceived - totalCost,
      inProduction: inProduction.length,
      scheduledProjects: scheduledProjects.length,
      upcomingSlots: upcoming.length,
      late: lateSlots.length,
      unverified: unverified.length,
      missingThumb: missingThumb.length,
      projectCount: projects.length,
    },
    todaySlots, lateSlots, unverified, upcoming: upcoming.slice(0, 12), dueToday, overdueProjects, missingThumb, projects, dailySeries,
    lastSync: synced.map((c) => c.raw.statsSyncedAt!).sort((a, b) => b.getTime() - a.getTime())[0] ?? null,
  };
}
