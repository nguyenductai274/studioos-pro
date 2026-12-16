import { requirePage, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels, STAGES, STAGE_LABEL } from "@/lib/metrics";
import { PRESETS } from "@/lib/presets";
import { PageHeader } from "@/components/ui";
import { ContentBoard, type ProjectDTO } from "@/components/ContentBoard";
import type { VideoProject } from "@prisma/client";

const dto = (p: VideoProject): ProjectDTO => ({
  id: p.id, title: p.title, channelId: p.channelId, stage: p.stage, format: p.format, topic: p.topic, mainKeyword: p.mainKeyword, assigneeId: p.assigneeId,
  deadline: p.deadline?.toISOString() ?? null, plannedPublishAt: p.plannedPublishAt?.toISOString() ?? null, thumbnailUrl: p.thumbnailUrl, cost: p.cost, costCurrency: p.costCurrency,
  updatedAt: p.updatedAt.toISOString(), preset: p.preset, isTemplate: p.isTemplate,
});

export default async function ContentPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const channels = await loadChannels(ctx);
  const ids = (await prisma.channel.findMany({ where: channelWhere(ctx), select: { id: true } })).map((c) => c.id);
  const all = await prisma.videoProject.findMany({ where: { workspaceId: ctx.workspace.id, OR: [{ channelId: { in: ids } }, { channelId: null }] }, orderBy: [{ sortIndex: "asc" }, { updatedAt: "desc" }] });
  const users = await prisma.user.findMany({ where: { workspaceId: ctx.workspace.id, active: true }, select: { id: true, name: true } });
  const projects = all.filter((p) => !p.isTemplate);
  return (
    <div>
      <PageHeader title="Nội dung & Video" subtitle={`${projects.length} dự án · Ý tưởng → Research → Kịch bản → Prompt → Voice → Hình ảnh → Video → Dựng → Thumbnail → SEO → Kiểm duyệt → Lên lịch → Xuất bản → Phân tích`} />
      <ContentBoard
        projects={projects.map(dto)}
        templates={all.filter((p) => p.isTemplate).map(dto)}
        stages={[...STAGES]}
        stageLabel={STAGE_LABEL}
        channels={channels.map((c) => ({ id: c.id, name: c.displayName, code: c.code, color: c.color }))}
        users={users.map((u) => ({ id: u.id, name: ctx.stealth ? "••••" : u.name }))}
        initialView={sp.view === "table" ? "table" : "kanban"}
        openNew={sp.new === "1"}
        canEdit={ctx.can("content.edit")}
        presets={PRESETS.map((p) => ({ key: p.key, name: p.name }))}
      />
    </div>
  );
}
