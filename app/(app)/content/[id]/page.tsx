import { getSettings } from "@/lib/settings";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePage, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STAGES, STAGE_LABEL } from "@/lib/metrics";
import { PRESETS } from "@/lib/presets";
import { viewChannel } from "@/lib/stealth";
import { PageHeader, Badge } from "@/components/ui";
import { ProjectEditor } from "@/components/ProjectEditor";
import type { ChecklistState } from "@/lib/checklist";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage();
  const { id } = await params;
  const p = await prisma.videoProject.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!p) notFound();
  const channels = await prisma.channel.findMany({ where: channelWhere(ctx), orderBy: { sortOrder: "asc" } });
  if (p.channelId && !channels.some((c) => c.id === p.channelId)) notFound();
  const users = await prisma.user.findMany({ where: { workspaceId: ctx.workspace.id, active: true }, select: { id: true, name: true } });
  const ch = channels.find((c) => c.id === p.channelId);
  const extra = String(((ch?.config ?? {}) as Record<string, unknown>).checklist ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const slots = await prisma.scheduleSlot.findMany({ where: { videoProjectId: id }, orderBy: { scheduledAt: "asc" } });
  return (
    <div>
      <PageHeader title={p.title} subtitle={<span className="flex flex-wrap gap-2">{p.isTemplate && <Badge tone="purple">Template</Badge>}<Badge tone="blue">{STAGE_LABEL[p.stage]}</Badge>{ch && <span>{viewChannel(ch, ctx).displayName}</span>}{slots.map((s) => <Link key={s.id} href="/schedule" className="text-cyan-500 hover:underline">Slot: {s.scheduledAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Link>)}<Link href="/content" className="text-muted hover:underline">← Danh sách</Link></span>} />
      <ProjectEditor
        project={{ ...JSON.parse(JSON.stringify(p)), checklist: (p.checklist ?? null) as ChecklistState | null, outputs: (p.outputs ?? null) as Record<string, string> | null }}
        channels={channels.map((c) => ({ id: c.id, name: viewChannel(c, ctx).displayName, code: c.code }))}
        users={users}
        stages={[...STAGES]}
        stageLabel={STAGE_LABEL}
        canEdit={ctx.can("content.edit")}
        canApprove={!(await getSettings(ctx.workspace.id)).approval.requireApprovalForMetadata || ["SUPER_ADMIN", "MANAGER", "REVIEWER"].includes(ctx.role)}
        extraChecklist={extra}
        presets={PRESETS.map((x) => ({ key: x.key, name: x.name }))}
      />
    </div>
  );
}
