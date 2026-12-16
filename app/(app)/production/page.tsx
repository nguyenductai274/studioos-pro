import { requirePage, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { aiAvailable, AI_MODEL } from "@/lib/ai";
import { viewChannel } from "@/lib/stealth";
import { PageHeader } from "@/components/ui";
import { ProductionStudio } from "@/components/ProductionStudio";

export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const ctx = await requirePage("content.edit");
  const sp = await searchParams;
  const channels = await prisma.channel.findMany({ where: channelWhere(ctx, { status: { not: "ARCHIVED" } }), orderBy: { sortOrder: "asc" } });
  const ids = channels.map((c) => c.id);
  const projects = await prisma.videoProject.findMany({ where: { workspaceId: ctx.workspace.id, isTemplate: false, OR: [{ channelId: { in: ids } }, { channelId: null }] }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true }, take: 200 });
  const p = sp.project ? await prisma.videoProject.findFirst({ where: { id: sp.project, workspaceId: ctx.workspace.id } }) : null;
  const tools = await prisma.aiTool.findMany({ where: { workspaceId: ctx.workspace.id } });
  const urlOf = (needle: string) => tools.find((t) => t.name.toLowerCase().includes(needle.toLowerCase()))?.url ?? "";
  const toolUrls: Record<string, string> = { Claude: urlOf("claude"), ChatGPT: urlOf("chatgpt"), Gemini: urlOf("gemini"), "Google Flow": urlOf("flow"), Midjourney: urlOf("midjourney"), GenMax: urlOf("genmax"), CapCut: urlOf("capcut") };
  return (
    <div>
      <PageHeader title="Xưởng sản xuất video" subtitle={`17 bước từ ý tưởng đến checklist. Mỗi bước chỉ gửi context cần thiết để tiết kiệm token.${aiAvailable() ? ` Model: ${AI_MODEL}` : ""}`} />
      <ProductionStudio
        key={p?.id ?? "new"}
        project={p ? { id: p.id, title: p.title, channelId: p.channelId, topic: p.topic, preset: p.preset, language: p.language, market: p.market, durationTargetMin: p.durationTargetMin, mainKeyword: p.mainKeyword, outputs: (p.outputs ?? {}) as Record<string, string> } : null}
        projects={projects}
        channels={channels.map((c) => ({ id: c.id, name: viewChannel(c, ctx).displayName, code: c.code, language: c.language, market: c.targetMarket, config: c.config as Record<string, unknown> | null }))}
        aiReady={aiAvailable()}
        toolUrls={toolUrls}
      />
    </div>
  );
}
