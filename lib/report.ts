// Báo cáo công việc hằng ngày — chỉ tổng hợp dữ liệu có trong hệ thống, không suy diễn số liệu.
import { prisma } from "./db";
import type { Ctx } from "./auth";
import { loadChannels, snapshotDeltas, STAGE_LABEL } from "./metrics";
import { getSettings } from "./settings";
import { addDaysKey, fmt, zonedToUtc } from "./time";
import { VERIFICATION_LABEL } from "./schedule-core";
import { num } from "./format";

export type DailyReport = Awaited<ReturnType<typeof buildDailyReport>>;

export async function buildDailyReport(ctx: Ctx, dayKey: string) {
  const settings = await getSettings(ctx.workspace.id);
  const tz = settings.displayTimezone;
  const start = zonedToUtc(dayKey, "00:00", tz);
  const end = zonedToUtc(addDaysKey(dayKey, 1), "00:00", tz);
  const tEnd = zonedToUtc(addDaysKey(dayKey, 2), "00:00", tz);
  const channels = await loadChannels(ctx);
  const ids = channels.map((c) => c.id);
  const scopeOr = { OR: [{ channelId: { in: ids } }, { channelId: null }] };
  const [slots, tomorrow, tasksDone, tasksOverdue, aiDone, projectsMoved, published, comments, deltas] = await Promise.all([
    prisma.scheduleSlot.findMany({ where: { channelId: { in: ids }, scheduledAt: { gte: start, lt: end }, status: { not: "SKIPPED" } }, include: { videoProject: { select: { title: true, stage: true } }, matchedVideo: { select: { title: true, publishedAt: true } } }, orderBy: { scheduledAt: "asc" } }),
    prisma.scheduleSlot.findMany({ where: { channelId: { in: ids }, scheduledAt: { gte: end, lt: tEnd }, status: { not: "SKIPPED" } }, include: { videoProject: { select: { title: true, stage: true, thumbnailUrl: true } } }, orderBy: { scheduledAt: "asc" } }),
    prisma.task.findMany({ where: { workspaceId: ctx.workspace.id, ...scopeOr, status: "DONE", completedAt: { gte: start, lt: end } }, include: { assignee: { select: { name: true } } } }),
    prisma.task.findMany({ where: { workspaceId: ctx.workspace.id, ...scopeOr, status: { not: "DONE" }, dueDate: { lt: end } }, include: { assignee: { select: { name: true } } }, orderBy: { dueDate: "asc" }, take: 30 }),
    prisma.aiTask.count({ where: { workspaceId: ctx.workspace.id, status: "DONE", updatedAt: { gte: start, lt: end } } }),
    prisma.videoProject.findMany({ where: { channelId: { in: ids }, isTemplate: false, updatedAt: { gte: start, lt: end } }, select: { title: true, stage: true, channelId: true } }),
    prisma.video.findMany({ where: { channelId: { in: ids }, publishedAt: { gte: start, lt: end } }, select: { title: true, channelId: true, publishedAt: true, isShort: true } }),
    prisma.comment.count({ where: { channelId: { in: ids }, publishedAt: { gte: start, lt: end } } }),
    snapshotDeltas(ids, [1, 7]),
  ]);
  const name = (id: string | null) => { const c = channels.find((x) => x.id === id); return c ? `#${c.code} ${c.displayName}` : "—"; };
  const perChannel = channels.map((c) => {
    const s = slots.filter((x) => x.channelId === c.id);
    const d1 = deltas[c.id]?.[1];
    const issues: string[] = [];
    if (c.raw.credential?.status && c.raw.credential.status !== "CONNECTED") issues.push(`OAuth: ${c.raw.credential.status}`);
    if (c.raw.lastSyncError) issues.push(`Lỗi sync: ${c.raw.lastSyncError.slice(0, 80)}`);
    if (!c.raw.statsSyncedAt) issues.push("Chưa từng đồng bộ YouTube");
    for (const x of s) if (x.verification === "LATE" || x.verification === "MISSED") issues.push(`Slot ${fmt(x.scheduledAt, tz, "HH:mm")}: ${VERIFICATION_LABEL[x.verification]}`);
    return {
      id: c.id, label: `#${c.code} ${c.displayName}`, subs: c.raw.subscriberCount, views: c.raw.viewCount,
      viewsDelta24h: d1?.views ?? null, subsDelta24h: d1?.subs ?? null,
      slots: s.map((x) => ({ time: fmt(x.scheduledAt, tz, "HH:mm"), status: x.status, verification: VERIFICATION_LABEL[x.verification], project: x.videoProject ? `${x.videoProject.title} (${STAGE_LABEL[x.videoProject.stage]})` : null, video: x.matchedVideo?.title ?? null })),
      issues,
    };
  });
  const withDelta = perChannel.filter((c) => c.viewsDelta24h !== null).sort((a, b) => (b.viewsDelta24h ?? 0) - (a.viewsDelta24h ?? 0));
  const standout = withDelta.slice(0, 3).filter((c) => (c.viewsDelta24h ?? 0) > 0);
  const needsCheck = perChannel.filter((c) => c.issues.length);
  const priorities = [
    ...tomorrow.map((x) => `${fmt(x.scheduledAt, tz, "HH:mm")} ${name(x.channelId)}: ${x.videoProject ? `${x.videoProject.title} — ${STAGE_LABEL[x.videoProject.stage]}${!x.videoProject.thumbnailUrl ? " · thiếu thumbnail" : ""}` : "CHƯA gắn dự án video"}`),
    ...tasksOverdue.slice(0, 10).map((t) => `Task quá hạn: ${t.title}${t.assignee ? ` (${t.assignee.name})` : ""}`),
  ];
  const summary = {
    slotsToday: slots.length,
    slotsVerified: slots.filter((s) => s.verification === "ON_TIME" || s.verification === "LATE").length,
    slotsLate: slots.filter((s) => s.verification === "LATE" || s.verification === "MISSED").length,
    slotsUnverified: slots.filter((s) => s.verification === "UNVERIFIED").length,
    videosPublished: published.length,
    projectsUpdated: projectsMoved.length,
    tasksDone: tasksDone.length,
    tasksOverdue: tasksOverdue.length,
    aiTasksDone: aiDone,
    newComments: comments,
  };
  return { dayKey, tz, generatedAt: new Date().toISOString(), workspace: settings.workspaceTitle, owner: settings.owner, summary, perChannel, standout, needsCheck, priorities, tasksDone: tasksDone.map((t) => `${t.title}${t.assignee ? ` (${t.assignee.name})` : ""}`), published: published.map((v) => `${name(v.channelId)}: ${v.title}${v.isShort ? " [Shorts]" : ""}`) };
}

const sign = (n: number | null) => (n === null ? "N/A" : (n >= 0 ? "+" : "") + num(n));

export function reportText(r: DailyReport) {
  const [y, m, d] = r.dayKey.split("-");
  const L: string[] = [];
  L.push(`BÁO CÁO CÔNG VIỆC NGÀY ${d}/${m}/${y}`, `${r.workspace}${r.owner ? ` — ${r.owner.name}` : ""}`, "");
  const s = r.summary;
  L.push("1. TỔNG QUAN",
    `- Slot đăng hôm nay: ${s.slotsToday} (đã xác minh: ${s.slotsVerified}, trễ/không thấy: ${s.slotsLate}, chưa xác minh: ${s.slotsUnverified})`,
    `- Video đăng (theo dữ liệu đồng bộ): ${s.videosPublished}`, `- Dự án video được cập nhật: ${s.projectsUpdated}`,
    `- Công việc hoàn thành: ${s.tasksDone} · quá hạn: ${s.tasksOverdue}`, `- Tác vụ AI hoàn thành: ${s.aiTasksDone} · bình luận mới: ${s.newComments}`, "");
  L.push("2. THEO KÊNH");
  for (const c of r.perChannel) {
    L.push(`${c.label} — subs ${c.subs === null ? "N/A" : num(c.subs)} (${sign(c.subsDelta24h)}/24h) · views ${c.views === null ? "N/A" : num(c.views)} (${sign(c.viewsDelta24h)}/24h)`);
    for (const x of c.slots) L.push(`   • ${x.time} ${x.verification}${x.project ? ` — ${x.project}` : " — chưa gắn dự án"}${x.video ? ` → ${x.video}` : ""}`);
    if (!c.slots.length) L.push("   • Không có lịch đăng");
  }
  L.push("", "3. KÊNH NỔI BẬT (views 24h)", ...(r.standout.length ? r.standout.map((c) => `- ${c.label}: ${sign(c.viewsDelta24h)} views`) : ["- Chưa đủ snapshot để so sánh"]));
  L.push("", "4. CẦN KIỂM TRA", ...(r.needsCheck.length ? r.needsCheck.map((c) => `- ${c.label}: ${c.issues.join("; ")}`) : ["- Không có"]));
  if (r.published.length) L.push("", "5. VIDEO ĐÃ ĐĂNG", ...r.published.map((x) => `- ${x}`));
  if (r.tasksDone.length) L.push("", "6. CÔNG VIỆC HOÀN THÀNH", ...r.tasksDone.map((x) => `- ${x}`));
  L.push("", "7. ƯU TIÊN NGÀY MAI", ...(r.priorities.length ? r.priorities.map((x) => `- ${x}`) : ["- Không có lịch/công việc"]));
  L.push("", `Nguồn: dữ liệu nội bộ StudioOS + snapshot YouTube Data API. Tạo lúc ${fmt(r.generatedAt, r.tz)} (${r.tz}).`);
  return L.join("\n");
}

export function reportRows(r: DailyReport) {
  return r.perChannel.flatMap((c) => (c.slots.length ? c.slots : [null]).map((x) => ({
    "Ngày": r.dayKey, "Kênh": c.label, "Subs": c.subs ?? "N/A", "Subs 24h": c.subsDelta24h ?? "N/A", "Views": c.views ?? "N/A", "Views 24h": c.viewsDelta24h ?? "N/A",
    "Giờ đăng": x?.time ?? "", "Trạng thái": x?.verification ?? "Không có lịch", "Dự án": x?.project ?? "", "Video khớp": x?.video ?? "", "Cần kiểm tra": c.issues.join("; "),
  })));
}
