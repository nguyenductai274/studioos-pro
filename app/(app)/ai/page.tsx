import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { aiAvailable, AI_MODEL } from "@/lib/ai";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { AiQueue } from "@/components/AiQueue";
import { ResourceManager } from "@/components/ResourceManager";

export default async function AiPage() {
  const ctx = await requirePage();
  const ws = ctx.workspace.id;
  const [tools, tasks, templates] = await Promise.all([
    prisma.aiTool.findMany({ where: { workspaceId: ws }, orderBy: { name: "asc" } }),
    prisma.aiTask.findMany({ where: { workspaceId: ws }, orderBy: { createdAt: "desc" }, take: 300, include: { videoProject: { select: { id: true, title: true } } } }),
    prisma.promptTemplate.findMany({ where: { workspaceId: ws }, orderBy: { name: "asc" } }),
  ]);
  const ready = aiAvailable();
  return (
    <div>
      <PageHeader title="AI Command Center" subtitle="Điều phối công cụ AI theo thế mạnh. Chỉ tự động hóa qua API chính thức khi có khóa API; công cụ khác dùng Copy prompt → Mở công cụ → Dán kết quả." />
      <Card className="mb-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <b>Anthropic API:</b> {ready ? <Badge tone="green">Đã cấu hình · {AI_MODEL}</Badge> : <Badge tone="yellow">Chưa cấu hình ANTHROPIC_API_KEY</Badge>}
          <span className="text-xs text-muted">Không giả định gói Claude Max, ChatGPT Plus hay Gemini Ultra bao gồm quyền truy cập API. Token được tối ưu bằng prompt template, prompt caching (system prompt cố định) và chỉ gửi context cần cho từng tác vụ.</span>
        </div>
      </Card>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {tools.map((t) => (
          <Card key={t.id} className="p-3">
            <div className="flex items-center gap-2"><b>{t.name}</b>{t.apiProvider === "anthropic" && ready ? <Badge tone="green">API</Badge> : <Badge>Thủ công</Badge>}</div>
            <div className="mt-1 text-xs text-muted">{t.strengths}</div>
            {t.notes && <div className="mt-1 text-[11px] text-amber-500/90">{t.notes}</div>}
            {t.url && <a href={t.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-cyan-500 hover:underline">Mở công cụ ↗</a>}
          </Card>
        ))}
      </div>
      <SectionTitle>AI Task Queue</SectionTitle>
      <AiQueue
        aiReady={ready}
        canEdit={ctx.can("content.edit")}
        tools={[...(ready ? [{ name: "Claude API", url: null, apiProvider: "anthropic" }] : []), ...tools.map((t) => ({ name: t.name, url: t.url, apiProvider: t.apiProvider }))]}
        templates={templates.map((t) => ({ name: t.name, body: t.body }))}
        tasks={tasks.map((t) => ({ id: t.id, title: t.title, toolName: t.toolName, prompt: t.prompt, input: t.input, output: t.output, status: t.status, durationMs: t.durationMs, cost: t.cost, inputTokens: t.inputTokens, outputTokens: t.outputTokens, createdAt: t.createdAt.toISOString(), error: t.error, history: (t.history ?? []) as { at: string; by: string; action: string }[], project: t.videoProject }))}
      />
      <SectionTitle>Prompt templates</SectionTitle>
      <ResourceManager resource="promptTemplate" canWrite={ctx.can("content.edit")} createLabel="Thêm template" fields={[
        { name: "name", label: "Tên", required: true },
        { name: "category", label: "Nhóm", type: "select", required: true, options: ["IDEAS", "RESEARCH", "OUTLINE", "SCRIPT", "SCENES", "IMAGE", "VIDEO", "VOICE", "THUMBNAIL", "SEO", "COMMENT", "MARKET", "OTHER"].map((v) => ({ value: v, label: v })) },
        { name: "preset", label: "Preset/ngách" },
        { name: "body", label: "Nội dung prompt (dùng {topic}, {channel}…)", type: "textarea", required: true },
      ]} />
      <SectionTitle>Danh mục công cụ AI</SectionTitle>
      <ResourceManager resource="aiTool" canWrite={ctx.can("settings.manage")} createLabel="Thêm công cụ" fields={[
        { name: "name", label: "Tên", required: true }, { name: "vendor", label: "Hãng" }, { name: "url", label: "URL", type: "url" }, { name: "plan", label: "Gói đang dùng" },
        { name: "strengths", label: "Thế mạnh / phân công", type: "textarea" }, { name: "hasApi", label: "Có API chính thức đã cấp quyền", type: "bool" }, { name: "notes", label: "Ghi chú", type: "textarea" },
      ]} />
    </div>
  );
}
