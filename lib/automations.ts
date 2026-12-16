// Trung tâm tự động hóa: mỗi action là một hàm thuần server, có dry-run, log, retry. Không thực hiện hành động công khai (đăng video, trả lời bình luận, sửa metadata).
import type { Automation, Workspace } from "@prisma/client";
import { prisma } from "./db";
import { env } from "./env";
import { getSettings } from "./settings";
import { syncWorkspace, syncCompetitor } from "./sync";
import { generateAll, verifySchedule } from "./schedule";
import { getAccessToken, quotaUsedToday } from "./youtube";
import { buildDailyReport, reportText } from "./report";
import { yppProgress } from "./ypp";
import { notify, sendExternal } from "./notify";
import { writeBackupFile } from "./backup";
import { addDaysKey, dateKey, fmt, keyToDate, todayKey } from "./time";
import type { Ctx } from "./auth";
import { can } from "./rbac";

type Log = (s: string) => void;
type ActionFn = (ws: Workspace, a: Automation, o: { dryRun: boolean; log: Log }) => Promise<string>;

/** Ngữ cảnh hệ thống (toàn quyền trong workspace) cho các job nền — không có cookie/session. */
async function systemCtx(ws: Workspace): Promise<Ctx> {
  const owner = await prisma.user.findFirst({ where: { workspaceId: ws.id, role: "SUPER_ADMIN", active: true }, orderBy: { createdAt: "asc" } });
  if (!owner) throw new Error("Workspace chưa có Super Admin");
  return { user: owner, workspace: ws, role: "SUPER_ADMIN", stealth: false, stealthRevenue: false, lang: "vi", channelScope: null, can: (p) => can("SUPER_ADMIN", p) };
}

const ACTIONS: Record<string, { label: string; fn: ActionFn }> = {
  SYNC_YOUTUBE: { label: "Đồng bộ YouTube", fn: async (ws, _a, { dryRun, log }) => {
    if (!env.youtubeApiKey && !(await prisma.channelCredential.count({ where: { channel: { workspaceId: ws.id }, status: "CONNECTED" } }))) throw new Error("Chưa có YOUTUBE_API_KEY hoặc kênh OAuth nào");
    if (dryRun) return "Dry-run: sẽ đồng bộ tất cả kênh đang hoạt động";
    const r = await syncWorkspace(ws.id);
    r.forEach((x) => log(`${x.ok ? "✓" : "✗"} ${x.channel}: ${x.message}`));
    if (r.every((x) => !x.ok)) throw new Error("Tất cả kênh đồng bộ lỗi");
    return `${r.filter((x) => x.ok).length}/${r.length} kênh OK`;
  } },
  GENERATE_SCHEDULE: { label: "Tạo lịch & đối chiếu", fn: async (ws, _a, { dryRun, log }) => {
    if (dryRun) return "Dry-run: sẽ sinh lịch theo horizon cài đặt và đối chiếu video";
    const r = await generateAll(ws.id);
    for (const [k, v] of Object.entries(r)) log(`${k}: ${JSON.stringify(v)}`);
    const chans = await prisma.channel.findMany({ where: { workspaceId: ws.id, status: { not: "ARCHIVED" } }, select: { id: true } });
    for (const c of chans) await verifySchedule(c.id);
    return `Đã xử lý ${Object.keys(r).length} kênh`;
  } },
  DAILY_REPORT: { label: "Báo cáo ngày", fn: async (ws, _a, { dryRun, log }) => {
    const s = await getSettings(ws.id);
    const r = await buildDailyReport(await systemCtx(ws), todayKey(s.displayTimezone));
    const text = reportText(r);
    log(text.slice(0, 1500));
    if (dryRun) return "Dry-run: đã dựng báo cáo, không gửi";
    await notify(ws.id, { level: "INFO", title: `Báo cáo ngày ${r.dayKey}`, body: `${r.summary.slotsToday} slot · ${r.summary.slotsLate} trễ · ${r.needsCheck.length} kênh cần kiểm tra`, link: `/reports?date=${r.dayKey}`, dedupeKey: `daily:${r.dayKey}` });
    const ext = await sendExternal(text, `Báo cáo ngày ${r.dayKey}`);
    return `Đã tạo thông báo${ext.length ? ` · ${ext.join(", ")}` : " (chưa cấu hình Telegram/email)"}`;
  } },
  SYNC_COMPETITORS: { label: "Đồng bộ đối thủ", fn: async (ws, _a, { dryRun, log }) => {
    if (!env.youtubeApiKey) throw new Error("Cần YOUTUBE_API_KEY");
    const list = await prisma.competitor.findMany({ where: { workspaceId: ws.id } });
    if (dryRun) return `Dry-run: sẽ đồng bộ ${list.length} đối thủ`;
    let ok = 0;
    for (const c of list) { try { await syncCompetitor(c.id); ok++; log(`✓ ${c.name}`); } catch (e) { log(`✗ ${c.name}: ${(e as Error).message}`); } }
    return `${ok}/${list.length} đối thủ OK`;
  } },
  DETECT_VIRAL: { label: "Phát hiện video tăng mạnh", fn: async (ws, a, { dryRun, log }) => {
    const factor = Number((a.config as { factor?: number } | null)?.factor ?? 3);
    const since = keyToDate(addDaysKey(dateKey(new Date()), -7));
    const vids = await prisma.video.findMany({ where: { channel: { workspaceId: ws.id }, publishedAt: { gte: keyToDate(addDaysKey(dateKey(new Date()), -60)) } }, include: { metrics: { where: { date: { gte: since } }, orderBy: { date: "desc" }, take: 2 }, channel: { select: { code: true } } } });
    const gains = vids.map((v) => ({ v, g: v.metrics.length === 2 && v.metrics[0].viewCount !== null && v.metrics[1].viewCount !== null ? v.metrics[0].viewCount - v.metrics[1].viewCount : null })).filter((x) => x.g !== null) as { v: (typeof vids)[number]; g: number }[];
    if (!gains.length) return "Chưa đủ snapshot video (cần ≥2 ngày đồng bộ)";
    let hits = 0;
    for (const ch of new Set(gains.map((x) => x.v.channelId))) {
      const g = gains.filter((x) => x.v.channelId === ch);
      const avg = g.reduce((s, x) => s + x.g, 0) / g.length;
      for (const x of g) if (avg > 0 && x.g >= factor * avg && x.g >= 100) {
        hits++; log(`#${x.v.channel.code} ${x.v.title}: +${x.g} views/ngày (TB kênh ${Math.round(avg)})`);
        if (!dryRun) await notify(ws.id, { level: "SUCCESS", title: `Video tăng mạnh · #${x.v.channel.code}`, body: `${x.v.title}: +${x.g} views/ngày (≈${(x.g / avg).toFixed(1)}× trung bình)`, link: `/analytics?channel=${x.v.channelId}`, dedupeKey: `viral:${x.v.id}:${dateKey(x.v.metrics[0].date)}`, external: true });
      }
    }
    return `${hits} video vượt ${factor}× trung bình`;
  } },
  LATE_ALERT: { label: "Cảnh báo trễ lịch", fn: async (ws, _a, { dryRun, log }) => {
    const s = await getSettings(ws.id);
    const now = new Date();
    const chans = await prisma.channel.findMany({ where: { workspaceId: ws.id, status: { not: "ARCHIVED" } }, select: { id: true } });
    if (!dryRun) for (const c of chans) await verifySchedule(c.id);
    const late = await prisma.scheduleSlot.findMany({ where: { channel: { workspaceId: ws.id }, status: "PLANNED", verification: { in: ["LATE", "MISSED"] }, scheduledAt: { gte: new Date(now.getTime() - 3 * 86400000) } }, include: { channel: { select: { code: true } } } });
    const soon = await prisma.scheduleSlot.findMany({ where: { channel: { workspaceId: ws.id }, status: "PLANNED", scheduledAt: { gte: now, lt: new Date(now.getTime() + s.reminderHoursBefore * 3600000) } }, include: { channel: { select: { code: true } }, videoProject: { select: { stage: true, thumbnailUrl: true, title: true } } } });
    let n = 0;
    for (const x of late) { log(`TRỄ #${x.channel.code} ${fmt(x.scheduledAt, s.displayTimezone)}`); if (!dryRun && await notify(ws.id, { level: "ERROR", title: `Trễ lịch · #${x.channel.code}`, body: `Slot ${fmt(x.scheduledAt, s.displayTimezone)} chưa thấy video trên YouTube`, link: "/schedule", dedupeKey: `late:${x.id}`, external: true })) n++; }
    for (const x of soon) {
      const issue = !x.videoProject ? "chưa gắn dự án video" : !["SCHEDULED", "PUBLISHED"].includes(x.videoProject.stage) ? `dự án mới ở giai đoạn ${x.videoProject.stage}` : !x.videoProject.thumbnailUrl ? "thiếu thumbnail" : null;
      if (!issue) continue;
      log(`SẮP ĐĂNG #${x.channel.code} ${fmt(x.scheduledAt, s.displayTimezone)}: ${issue}`);
      if (!dryRun && await notify(ws.id, { level: "WARN", title: `Sắp đến giờ đăng · #${x.channel.code}`, body: `${fmt(x.scheduledAt, s.displayTimezone)}: ${issue}`, link: "/schedule", dedupeKey: `soon:${x.id}:${issue}` })) n++;
    }
    return `${late.length} slot trễ · ${n} thông báo mới`;
  } },
  INACTIVE_ALERT: { label: "Kênh ngừng đăng", fn: async (ws, _a, { dryRun, log }) => {
    const chans = await prisma.channel.findMany({ where: { workspaceId: ws.id, status: "ACTIVE" }, include: { videos: { orderBy: { publishedAt: "desc" }, take: 1, select: { publishedAt: true } } } });
    let n = 0;
    for (const c of chans) {
      if (!c.statsSyncedAt) continue; // chưa đồng bộ → không kết luận
      const cycle = c.frequencyType === "EVERY_N_DAYS" ? c.frequencyEveryN ?? 2 : c.frequencyType === "WEEKDAYS" ? Math.ceil(7 / Math.max(1, c.frequencyWeekdays.length)) : 7;
      const last = c.videos[0]?.publishedAt;
      const days = last ? (Date.now() - last.getTime()) / 86400000 : null;
      if (days === null || days > cycle * 2) {
        log(`#${c.code}: ${days === null ? "chưa có video" : `${Math.floor(days)} ngày chưa đăng`} (chu kỳ ${cycle} ngày)`);
        if (!dryRun && await notify(ws.id, { level: "WARN", title: `Kênh ngừng đăng · #${c.code}`, body: days === null ? "Chưa có video nào được đồng bộ" : `${Math.floor(days)} ngày chưa có video mới`, link: `/channels/${c.id}`, dedupeKey: `inactive:${c.id}:${todayKey("UTC")}` })) n++;
      }
    }
    return `${n} cảnh báo mới`;
  } },
  QUOTA_ALERT: { label: "Cảnh báo quota", fn: async (ws, _a, { dryRun, log }) => {
    const used = await quotaUsedToday(ws.id);
    const pct = (used / env.ytDailyQuota) * 100;
    log(`Đã dùng ${used}/${env.ytDailyQuota} units (${pct.toFixed(1)}%)`);
    if (pct >= 80 && !dryRun) await notify(ws.id, { level: "WARN", title: "Quota YouTube Data API > 80%", body: `${used}/${env.ytDailyQuota} units hôm nay (giờ PT)`, link: "/integrations", dedupeKey: `quota:${todayKey("America/Los_Angeles")}`, external: true });
    return `${pct.toFixed(1)}% quota`;
  } },
  OAUTH_CHECK: { label: "Kiểm tra OAuth", fn: async (ws, _a, { dryRun, log }) => {
    const creds = await prisma.channelCredential.findMany({ where: { channel: { workspaceId: ws.id } }, include: { channel: { select: { code: true, id: true } } } });
    let bad = 0;
    for (const c of creds) {
      if (dryRun) { log(`#${c.channel.code}: ${c.status}`); continue; }
      const t = await getAccessToken(c.channelId).catch((e) => { log(`#${c.channel.code}: ${(e as Error).message}`); return null; });
      const fresh = await prisma.channelCredential.findUnique({ where: { id: c.id } });
      if (!t || fresh?.status !== "CONNECTED") { bad++; await notify(ws.id, { level: "ERROR", title: `OAuth lỗi · #${c.channel.code}`, body: `Trạng thái: ${fresh?.status ?? "?"} — cần kết nối lại`, link: "/integrations", dedupeKey: `oauth:${c.id}:${todayKey("UTC")}`, external: true }); }
      else log(`#${c.channel.code}: OK`);
    }
    return `${creds.length} kết nối · ${bad} lỗi`;
  } },
  YPP_REMINDER: { label: "Nhắc YPP", fn: async (ws, _a, { dryRun, log }) => {
    const s = await getSettings(ws.id);
    const chans = await prisma.channel.findMany({ where: { workspaceId: ws.id, status: { not: "ARCHIVED" }, monetizationStatus: { not: "MONETIZED" } }, include: { yppEntries: { orderBy: { recordedAt: "desc" }, take: 1 } } });
    const lines = chans.map((c) => {
      const e = c.yppEntries[0];
      const p = yppProgress({ subscribers: e?.subscribers ?? c.subscriberCount, subscribersSource: "", publicWatchHours: e?.publicWatchHours ?? null, shortsViews90d: e?.shortsViews90d ?? null, publicUploads90d: e?.publicUploads90d ?? null, subsPerDay: null }, s.ypp, c.yppTargets as never);
      const subs = p.full.find((t) => t.key === "subs");
      return `#${c.code}: subs ${subs?.current ?? "N/A"}/${subs?.target} · giờ xem ${e?.publicWatchHours ?? "chưa nhập"}${!e || Date.now() - e.recordedAt.getTime() > 7 * 86400000 ? " · cần cập nhật tab Kiếm tiền" : ""}`;
    });
    lines.forEach(log);
    if (!dryRun) await notify(ws.id, { level: "INFO", title: "Nhắc tiến độ YPP", body: lines.join("\n").slice(0, 2000), link: "/ypp", dedupeKey: `ypp:${todayKey("UTC")}` });
    return `${chans.length} kênh chưa bật kiếm tiền`;
  } },
  BACKUP: { label: "Backup database", fn: async (ws, _a, { dryRun, log }) => {
    if (dryRun) return "Dry-run: sẽ ghi file JSON vào thư mục backup";
    const r = await writeBackupFile(ws.id);
    log(JSON.stringify(r.counts));
    return `Đã ghi ${r.file}`;
  } },
};

export const ACTION_LABELS = Object.fromEntries(Object.entries(ACTIONS).map(([k, v]) => [k, v.label]));

const running = new Set<string>();

/** Chạy một automation với retry (backoff 5s·attempt) và ghi lịch sử. */
export async function runAutomation(id: string, opts: { dryRun?: boolean; trigger?: string } = {}) {
  const a = await prisma.automation.findUniqueOrThrow({ where: { id }, include: { workspace: true } });
  const action = ACTIONS[a.action];
  if (!action) throw new Error(`Action không hỗ trợ: ${a.action}`);
  if (a.workspace.isDemo) throw new Error("Workspace demo không chạy tự động hóa");
  if (running.has(id)) throw new Error("Đang chạy — chờ lượt trước kết thúc");
  running.add(id);
  const dryRun = Boolean(opts.dryRun);
  try {
    let lastErr: Error | null = null;
    for (let attempt = 1; attempt <= (dryRun ? 1 : a.maxRetries + 1); attempt++) {
      const lines: string[] = [`[${new Date().toISOString()}] ${opts.trigger ?? "manual"} · lần ${attempt}${dryRun ? " · DRY-RUN" : ""}`];
      const run = await prisma.automationRun.create({ data: { automationId: id, status: "RUNNING", attempt, dryRun } });
      try {
        const msg = await action.fn(a.workspace, a, { dryRun, log: (s) => lines.push(s) });
        lines.push(`→ ${msg}`);
        await prisma.automationRun.update({ where: { id: run.id }, data: { status: "SUCCESS", finishedAt: new Date(), log: lines.join("\n").slice(0, 20000) } });
        if (!dryRun) await prisma.automation.update({ where: { id }, data: { lastRunAt: new Date(), lastStatus: "SUCCESS" } });
        return { ok: true, message: msg, runId: run.id };
      } catch (e) {
        lastErr = e as Error;
        lines.push(`✗ ${lastErr.message}`);
        await prisma.automationRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), log: lines.join("\n").slice(0, 20000) } });
        if (attempt <= a.maxRetries && !dryRun) await new Promise((r) => setTimeout(r, 5000 * attempt));
      }
    }
    if (!dryRun) {
      await prisma.automation.update({ where: { id }, data: { lastRunAt: new Date(), lastStatus: "FAILED" } });
      await notify(a.workspaceId, { level: "ERROR", title: `Tự động hóa lỗi: ${a.name}`, body: lastErr?.message, link: "/automation", dedupeKey: `autofail:${id}:${todayKey("UTC")}` });
    }
    return { ok: false, message: lastErr?.message ?? "Lỗi" };
  } finally {
    running.delete(id);
  }
}
