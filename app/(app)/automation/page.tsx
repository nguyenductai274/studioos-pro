import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { integrationStatus } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { ACTION_LABELS } from "@/lib/automations";
import { Badge, Card, PageHeader } from "@/components/ui";
import { AutomationList } from "@/components/AutomationList";

export default async function AutomationPage() {
  const ctx = await requirePage();
  const settings = await getSettings(ctx.workspace.id);
  const autos = await prisma.automation.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" }, include: { runs: { orderBy: { startedAt: "desc" }, take: 15 } } });
  const st = integrationStatus();
  // Stealth: che tên/ID kênh trong log chạy job
  const chans = ctx.stealth ? await prisma.channel.findMany({ where: { workspaceId: ctx.workspace.id }, select: { name: true, code: true, youtubeChannelId: true, handle: true, brandName: true } }) : [];
  const mask = (t: string | null) => { if (!t || !ctx.stealth) return t; let o = t; for (const c of chans) for (const v of [c.name, c.youtubeChannelId, c.handle, c.brandName]) if (v && v.length > 2) o = o.split(v).join(`Channel #${c.code}`); return o.replace(/backups\/[^\s"]+/g, "backups/•••"); };
  return (
    <div>
      <PageHeader title="Trung tâm tự động hóa" subtitle={`Các job chạy bởi worker nền (npm run worker) theo cron, múi giờ ${settings.displayTimezone}. Tự động hóa chỉ đọc dữ liệu, tạo thông báo/báo cáo, sinh lịch và backup — không tự đăng video, không sửa metadata, không trả lời bình luận.`} />
      <Card className="mb-4 flex flex-wrap items-center gap-2 text-xs">
        <span>Kênh thông báo:</span><Badge tone="green">Trong app</Badge>
        <Badge tone={st.telegram ? "green" : "gray"}>Telegram {st.telegram ? "✓" : "chưa cấu hình"}</Badge>
        <Badge tone={st.email ? "green" : "gray"}>Email {st.email ? "✓" : "chưa cấu hình"}</Badge>
        <span className="text-muted">· Cron 5 trường: phút giờ ngày tháng thứ (vd “30 21 * * *” = 21:30 mỗi ngày). Mọi job mặc định TẮT.</span>
      </Card>
      <AutomationList canEdit={ctx.can("automation.manage") && !ctx.workspace.isDemo} rows={autos.map((a) => ({
        id: a.id, key: a.key, name: a.name, description: a.description, action: a.action, actionLabel: ACTION_LABELS[a.action] ?? a.action, cron: a.cron, condition: a.condition, enabled: a.enabled, maxRetries: a.maxRetries,
        lastRunAt: a.lastRunAt?.toISOString() ?? null, lastStatus: a.lastStatus,
        runs: a.runs.map((r) => ({ id: r.id, startedAt: r.startedAt.toISOString(), finishedAt: r.finishedAt?.toISOString() ?? null, status: r.status, attempt: r.attempt, dryRun: r.dryRun, log: mask(r.log) })),
      }))} />
    </div>
  );
}
