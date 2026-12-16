// Backup/restore dữ liệu workspace dạng JSON. Không bao gồm token OAuth (cần kết nối lại sau khi khôi phục).
import { Prisma } from "@prisma/client";
import { mkdir, writeFile, readdir } from "fs/promises";
import path from "path";
import { prisma } from "./db";
import { env } from "./env";

// Thứ tự theo phụ thuộc khóa ngoại.
const ORDER = [
  "Setting", "ChannelGroup", "MusicLibrary", "User", "Channel", "ChannelMusicLibrary", "ChannelAssignment", "ChannelMetric", "ChannelMilestone",
  "AnalyticsDaily", "AnalyticsBreakdown", "YppEntry", "Video", "VideoMetric", "VideoProject", "ScheduleSlot", "Task", "AiTool", "AiTask", "PromptTemplate",
  "Asset", "Comment", "ReplyTemplate", "Competitor", "CompetitorMetric", "CompetitorVideo", "Keyword", "TitleVariant", "Expense", "Revenue",
  "Automation", "AutomationRun", "TrendItem",
] as const;
const EXCLUDE_FIELDS: Record<string, string[]> = { User: ["lastLoginAt"] };

type Delegate = { findMany: (a: unknown) => Promise<Record<string, unknown>[]>; createMany: (a: unknown) => Promise<{ count: number }> };
const del = (model: string) => (prisma as unknown as Record<string, Delegate>)[model[0].toLowerCase() + model.slice(1)];
const fieldsOf = (model: string) => Prisma.dmmf.datamodel.models.find((m) => m.name === model)!.fields.filter((f) => f.kind !== "object").map((f) => f.name);

async function whereFor(model: string, workspaceId: string, ids: { channels: string[]; videos: string[]; competitors: string[]; automations: string[] }) {
  const f = fieldsOf(model);
  if (f.includes("workspaceId")) return { workspaceId };
  if (f.includes("channelId")) return { channelId: { in: ids.channels } };
  if (f.includes("videoId")) return { videoId: { in: ids.videos } };
  if (f.includes("competitorId")) return { competitorId: { in: ids.competitors } };
  if (f.includes("automationId")) return { automationId: { in: ids.automations } };
  throw new Error(`Không xác định phạm vi backup cho ${model}`);
}

export async function exportWorkspace(workspaceId: string) {
  const ws = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const [channels, competitors, automations] = await Promise.all([
    prisma.channel.findMany({ where: { workspaceId }, select: { id: true } }),
    prisma.competitor.findMany({ where: { workspaceId }, select: { id: true } }),
    prisma.automation.findMany({ where: { workspaceId }, select: { id: true } }),
  ]);
  const videos = await prisma.video.findMany({ where: { channelId: { in: channels.map((c) => c.id) } }, select: { id: true } });
  const ids = { channels: channels.map((c) => c.id), videos: videos.map((v) => v.id), competitors: competitors.map((c) => c.id), automations: automations.map((a) => a.id) };
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const m of ORDER) {
    const rows = await del(m).findMany({ where: await whereFor(m, workspaceId, ids) });
    tables[m] = rows.map((r) => { const o = { ...r }; for (const k of EXCLUDE_FIELDS[m] ?? []) delete o[k]; return o; });
  }
  return { format: "studioos-backup", version: 1, createdAt: new Date().toISOString(), workspace: { id: ws.id, name: ws.name, slug: ws.slug }, note: "Không chứa token OAuth. Mật khẩu user ở dạng bcrypt hash — bảo quản file cẩn thận.", tables };
}

export async function writeBackupFile(workspaceId: string) {
  const data = await exportWorkspace(workspaceId);
  const dir = path.resolve(env.backupDir);
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `studioos-${data.workspace.slug}-${data.createdAt.replace(/[:.]/g, "-")}.json`);
  await writeFile(file, JSON.stringify(data), { mode: 0o600 });
  const counts = Object.fromEntries(Object.entries(data.tables).map(([k, v]) => [k, v.length]));
  return { file, counts };
}

export async function listBackups() {
  const dir = path.resolve(env.backupDir);
  return (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort().reverse();
}

/**
 * Khôi phục kiểu "gộp": chỉ chèn bản ghi CHƯA tồn tại (theo khóa chính), không ghi đè dữ liệu hiện có.
 * Chỉ cho phép khôi phục vào đúng workspace đã backup.
 */
export async function restoreWorkspace(workspaceId: string, data: unknown, dryRun = false) {
  const d = data as { format?: string; version?: number; workspace?: { id?: string }; tables?: Record<string, unknown[]> };
  if (d?.format !== "studioos-backup" || d.version !== 1 || !d.tables) throw new Error("File không phải backup StudioOS hợp lệ");
  if (d.workspace?.id !== workspaceId) throw new Error("Backup thuộc workspace khác — không khôi phục để tránh trộn dữ liệu");
  const result: Record<string, { inFile: number; inserted: number }> = {};
  await prisma.$transaction(async (tx) => {
    for (const m of ORDER) {
      const rows = (d.tables![m] ?? []) as Record<string, unknown>[];
      if (!Array.isArray(rows)) throw new Error(`Bảng ${m} không hợp lệ`);
      const allowed = new Set(fieldsOf(m));
      const clean = rows.map((r) => {
        const o: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(r)) if (allowed.has(k)) o[k] = v === null ? Prisma.DbNull : v;
        if (allowed.has("workspaceId")) o.workspaceId = workspaceId;
        return o;
      }).map((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== Prisma.DbNull)));
      const dlg = (tx as unknown as Record<string, Delegate>)[m[0].toLowerCase() + m.slice(1)];
      const r = dryRun || !clean.length ? { count: 0 } : await dlg.createMany({ data: clean, skipDuplicates: true });
      result[m] = { inFile: rows.length, inserted: r.count };
    }
    if (dryRun) throw new DryRun();
  }, { timeout: 120_000 }).catch((e) => { if (!(e instanceof DryRun)) throw e; });
  return result;
}
class DryRun extends Error {}
