"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";
import { api, CopyButton, useToast } from "./client";
import { Badge, bcls, Card, inputCls } from "./ui";
import { buildStepPrompt, PRESETS, STEPS, VIDEO_DEFAULTS, type StepKey } from "@/lib/presets";
import { cn } from "@/lib/format";

type Proj = { id: string; title: string; channelId: string | null; topic: string | null; preset: string | null; language: string | null; market: string | null; durationTargetMin: number | null; mainKeyword: string | null; outputs: Record<string, string> };
type Ch = { id: string; name: string; code: string; language: string | null; market: string | null; config: Record<string, unknown> | null };

export function ProductionStudio({ project, projects, channels, aiReady, toolUrls }: { project: Proj | null; projects: { id: string; title: string }[]; channels: Ch[]; aiReady: boolean; toolUrls: Record<string, string> }) {
  const router = useRouter();
  const toast = useToast();
  const ch0 = channels.find((c) => c.id === project?.channelId);
  const [form, setForm] = useState({
    title: project?.title ?? "",
    channelId: project?.channelId ?? channels[0]?.id ?? "",
    topic: project?.topic ?? "",
    preset: project?.preset ?? "unreal_wildlife",
    language: project?.language ?? (ch0?.language === "ja" ? "Tiếng Nhật" : "English"),
    market: project?.market ?? ch0?.market ?? "US",
    durationMin: project?.durationTargetMin ?? PRESETS.find((p) => p.key === (project?.preset ?? "unreal_wildlife"))!.durationMin,
  });
  const [outputs, setOutputs] = useState<Record<string, string>>(project?.outputs ?? {});
  const [active, setActive] = useState<StepKey>("ideas");
  const [running, setRunning] = useState<string | null>(null);
  const preset = PRESETS.find((p) => p.key === form.preset) ?? PRESETS[0];
  const ch = channels.find((c) => c.id === form.channelId);
  const step = STEPS.find((s) => s.key === active)!;
  const prompt = buildStepPrompt(step, { topic: form.topic || "(nhập chủ đề)", channelName: ch?.name ?? "", language: form.language, market: form.market, durationMin: form.durationMin, preset, channelConfig: ch?.config ?? null, mainKeyword: project?.mainKeyword }, outputs as Partial<Record<StepKey, string>>);

  const ensureProject = async () => {
    if (project) {
      await api(`/api/projects/${project.id}`, "PATCH", { topic: form.topic, preset: form.preset, language: form.language, market: form.market, durationTargetMin: Math.round(form.durationMin), channelId: form.channelId || null });
      return project.id;
    }
    const r = await api<{ id: string }>("/api/projects", "POST", { title: form.title || form.topic, channelId: form.channelId || null, topic: form.topic, preset: form.preset, language: form.language, market: form.market, durationTargetMin: Math.round(form.durationMin), format: preset.format, stage: "RESEARCH" });
    router.replace(`/production?project=${r.id}`);
    return r.id;
  };

  const run = async () => {
    if (!form.topic) return toast("Nhập chủ đề trước", "err");
    setRunning(active);
    try {
      const pid = await ensureProject();
      const r = await api<{ text: string; message: string; costUsd: number | null; tokens: { in: number; out: number } }>("/api/production/run", "POST", { projectId: pid, step: active, ...form });
      setOutputs((o) => ({ ...o, [active]: r.text }));
      toast(`${r.message} · ${r.tokens.in}+${r.tokens.out} tokens${r.costUsd !== null ? ` · ~$${r.costUsd.toFixed(4)}` : ""}`, "ok");
    } catch (e) { toast((e as Error).message, "err"); } finally { setRunning(null); }
  };

  const saveOutput = async () => {
    if (!form.topic) return toast("Nhập chủ đề trước", "err");
    try {
      const pid = await ensureProject();
      const patch: Record<string, unknown> = { outputs: { [active]: outputs[active] ?? "" } };
      if (step.projectField) patch[step.projectField] = outputs[active] ?? "";
      await api(`/api/projects/${pid}`, "PATCH", patch);
      toast("Đã lưu đầu ra vào dự án", "ok");
    } catch (e) { toast((e as Error).message, "err"); }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <div className="space-y-4">
        <Card>
          <div className="mb-3 text-sm font-semibold">Thiết lập</div>
          <div className="space-y-2.5 text-sm">
            <select className={inputCls} value={project?.id ?? ""} onChange={(e) => router.push(e.target.value ? `/production?project=${e.target.value}` : "/production")}><option value="">+ Dự án mới</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
            {!project && <input className={inputCls} placeholder="Tên dự án (mặc định = chủ đề)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}
            <textarea className={inputCls} rows={3} placeholder="Chủ đề video *" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} />
            <select className={inputCls} value={form.channelId} onChange={(e) => { const c = channels.find((x) => x.id === e.target.value); setForm({ ...form, channelId: e.target.value, language: c?.language === "ja" ? "Tiếng Nhật" : form.language }); }}>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>
            <select className={inputCls} value={form.preset} onChange={(e) => { const p = PRESETS.find((x) => x.key === e.target.value)!; setForm({ ...form, preset: p.key, durationMin: p.durationMin }); }}>{PRESETS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
            <div className="grid grid-cols-3 gap-2">
              <input className={inputCls} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} title="Ngôn ngữ" />
              <input className={inputCls} value={form.market} onChange={(e) => setForm({ ...form, market: e.target.value })} title="Thị trường" />
              <input className={inputCls} type="number" step="0.5" value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })} title="Phút" />
            </div>
            <div className="text-[11px] text-muted">{preset.format === "SHORT" ? "Shorts 1080x1920 · 9:16" : `${VIDEO_DEFAULTS.width}x${VIDEO_DEFAULTS.height} · ${VIDEO_DEFAULTS.aspect} · ${VIDEO_DEFAULTS.fps} FPS`} · ~{preset.scenes} cảnh · {preset.voice}</div>
            {project && <Link href={`/content/${project.id}`} className="block text-xs text-cyan-500 hover:underline">Mở dự án: {project.title} →</Link>}
          </div>
        </Card>
        <Card className="p-2">
          {STEPS.map((s) => (
            <button key={s.key} onClick={() => setActive(s.key)} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm", active === s.key ? "bg-purple-600/20 text-purple-300" : "hover:bg-panel2")}>
              <span className={cn("h-2 w-2 shrink-0 rounded-full", outputs[s.key] ? "bg-green-500" : "bg-line")} />
              <span className="flex-1">{s.label}</span>
              <Badge>{s.tool}</Badge>
            </button>
          ))}
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <div className="font-semibold">{step.label}</div>
            <Badge tone="purple">Đề xuất: {step.tool}</Badge>
            <div className="ml-auto flex flex-wrap gap-2">
              <CopyButton text={prompt} label="Copy prompt" />
              {toolUrls[step.tool] && <a href={toolUrls[step.tool]} target="_blank" rel="noreferrer" className={bcls("ghost")}><ExternalLink className="h-3.5 w-3.5" />Mở {step.tool}</a>}
              <button className={bcls("purple")} onClick={run} disabled={!aiReady || !!running} title={aiReady ? "Gọi Claude qua Anthropic API" : "Chưa cấu hình ANTHROPIC_API_KEY"}>
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Tạo bằng Claude API
              </button>
            </div>
          </div>
          {!aiReady && <div className="mb-2 text-xs text-amber-500">Chưa cấu hình ANTHROPIC_API_KEY — dùng Copy prompt → chạy ở công cụ AI → dán kết quả vào ô bên dưới. (Gói Claude Max/ChatGPT Plus/Gemini Ultra không bao gồm API.)</div>}
          <details className="rounded-lg border border-line bg-bg">
            <summary className="cursor-pointer px-3 py-2 text-xs text-muted">Xem prompt ({prompt.length.toLocaleString()} ký tự — chỉ gửi context của: {step.uses.length ? step.uses.join(", ") : "không"})</summary>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap px-3 pb-3 text-xs">{prompt}</pre>
          </details>
        </Card>
        <Card>
          <div className="mb-2 flex items-center justify-between text-sm font-semibold">Đầu ra (chỉnh sửa được)<span className="flex gap-2">{outputs[active] && <CopyButton text={outputs[active]} />}<button className={bcls("primary")} onClick={saveOutput}>Lưu vào dự án</button></span></div>
          <textarea className={inputCls + " min-h-[420px] font-mono text-[13px]"} value={outputs[active] ?? ""} placeholder="Dán kết quả từ công cụ AI vào đây, hoặc bấm “Tạo bằng Claude API”." onChange={(e) => setOutputs({ ...outputs, [active]: e.target.value })} />
          {step.projectField && <p className="mt-1 text-[11px] text-muted">Khi lưu, nội dung cũng được ghi vào trường “{step.projectField}” của dự án.</p>}
        </Card>
      </div>
    </div>
  );
}
