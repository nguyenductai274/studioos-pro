"use client";
import { useState } from "react";
import { dt } from "@/lib/format";
import { useRouter } from "next/navigation";
import { ExternalLink, Play } from "lucide-react";
import { api, CopyButton, Modal, useToast } from "./client";
import { Badge, bcls, inputCls, selectCls, Table, Td, Th } from "./ui";

export type AiTaskDTO = { id: string; title: string; toolName: string; prompt: string; input: string | null; output: string | null; status: string; durationMs: number | null; cost: number | null; inputTokens: number | null; outputTokens: number | null; createdAt: string; error: string | null; history: { at: string; by: string; action: string }[]; project: { id: string; title: string } | null };
const ST: Record<string, [string, string]> = { QUEUED: ["Chờ xử lý", "gray"], RUNNING: ["Đang chạy", "cyan"], WAITING_PASTE: ["Chờ dán kết quả", "yellow"], DONE: ["Hoàn thành", "green"], FAILED: ["Lỗi", "red"] };

export function AiQueue({ tasks, tools, aiReady, canEdit, templates }: { tasks: AiTaskDTO[]; tools: { name: string; url: string | null; apiProvider: string | null }[]; aiReady: boolean; canEdit: boolean; templates: { name: string; body: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [sel, setSel] = useState<AiTaskDTO | null>(null);
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState("");
  const [n, setN] = useState({ title: "", toolName: tools[0]?.name ?? "", prompt: "", input: "" });
  const [out, setOut] = useState("");
  const toolOf = (name: string) => tools.find((t) => t.name === name);
  const isApi = (name: string) => aiReady && (toolOf(name)?.apiProvider === "anthropic" || name === "Claude API");
  const list = tasks.filter((t) => !f || t.status === f);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className={selectCls} value={f} onChange={(e) => setF(e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(ST).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
        <span className="text-xs text-muted">Tổng chi phí API ghi nhận: ${tasks.reduce((a, t) => a + (t.cost ?? 0), 0).toFixed(4)} · tokens: {tasks.reduce((a, t) => a + (t.inputTokens ?? 0) + (t.outputTokens ?? 0), 0).toLocaleString()}</span>
        {canEdit && <button className={bcls("purple", "ml-auto")} onClick={() => setCreating(true)}>+ Giao việc cho AI</button>}
      </div>
      <Table>
        <thead><tr><Th>Công việc</Th><Th>AI được giao</Th><Th>Trạng thái</Th><Th>Thời gian</Th><Th>Tokens</Th><Th>Chi phí</Th><Th>Tạo lúc</Th><Th /></tr></thead>
        <tbody>
          {list.map((t) => (
            <tr key={t.id} className="hover:bg-panel2/50">
              <Td><button className="text-left font-medium hover:underline" onClick={() => { setSel(t); setOut(t.output ?? ""); }}>{t.title}</button>{t.project && <div className="text-[11px] text-muted">{t.project.title}</div>}</Td>
              <Td><Badge tone="purple">{t.toolName}</Badge></Td>
              <Td><Badge tone={ST[t.status]?.[1]}>{ST[t.status]?.[0] ?? t.status}</Badge>{t.error && <div className="text-[11px] text-red-500">{t.error.slice(0, 80)}</div>}</Td>
              <Td className="font-mono text-xs">{t.durationMs ? (t.durationMs / 1000).toFixed(1) + "s" : "—"}</Td>
              <Td className="font-mono text-xs">{t.inputTokens ? `${t.inputTokens}+${t.outputTokens}` : "—"}</Td>
              <Td className="font-mono text-xs">{t.cost !== null ? "$" + t.cost.toFixed(4) : "—"}</Td>
              <Td className="whitespace-nowrap text-xs">{dt(t.createdAt)}</Td>
              <Td>{canEdit && isApi(t.toolName) && t.status !== "RUNNING" && <button title="Chạy qua API" className="rounded p-1 hover:bg-line" onClick={async () => { try { const r = await api<{ message: string }>(`/api/ai/tasks/${t.id}/run`, "POST"); toast(r.message, "ok"); router.refresh(); } catch (e) { toast((e as Error).message, "err"); } }}><Play className="h-4 w-4 text-purple-400" /></button>}</Td>
            </tr>
          ))}
          {list.length === 0 && <tr><Td colSpan={8} className="text-center text-muted">Chưa có tác vụ.</Td></tr>}
        </tbody>
      </Table>

      <Modal open={creating} onClose={() => setCreating(false)} title="Giao việc cho AI" wide>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); try { await api("/api/ai/tasks", "POST", n); toast("Đã thêm", "ok"); setCreating(false); setN({ ...n, title: "", prompt: "", input: "" }); router.refresh(); } catch (err) { toast((err as Error).message, "err"); } }}>
          <div className="grid gap-3 md:grid-cols-2">
            <input required className={inputCls} placeholder="Tên công việc" value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} />
            <select className={inputCls} value={n.toolName} onChange={(e) => setN({ ...n, toolName: e.target.value })}>{tools.map((t) => <option key={t.name}>{t.name}</option>)}</select>
          </div>
          {templates.length > 0 && <select className={inputCls} defaultValue="" onChange={(e) => e.target.value && setN({ ...n, prompt: templates[Number(e.target.value)].body })}><option value="">— Chèn prompt template —</option>{templates.map((t, i) => <option key={i} value={i}>{t.name}</option>)}</select>}
          <textarea required className={inputCls} rows={8} placeholder="Prompt" value={n.prompt} onChange={(e) => setN({ ...n, prompt: e.target.value })} />
          <textarea className={inputCls} rows={4} placeholder="Input / dữ liệu kèm theo (chỉ phần cần thiết để tiết kiệm token)" value={n.input} onChange={(e) => setN({ ...n, input: e.target.value })} />
          <div className="flex justify-end"><button className={bcls("purple")}>Thêm vào hàng đợi</button></div>
        </form>
      </Modal>

      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.title ?? ""} wide>
        {sel && (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="purple">{sel.toolName}</Badge><Badge tone={ST[sel.status]?.[1]}>{ST[sel.status]?.[0]}</Badge>
              <span className="ml-auto flex gap-2">
                <CopyButton text={sel.input ? `${sel.prompt}\n\n## Input\n${sel.input}` : sel.prompt} label="Copy prompt" />
                {toolOf(sel.toolName)?.url && <a className={bcls("ghost")} href={toolOf(sel.toolName)!.url!} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" />Mở công cụ</a>}
              </span>
            </div>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-bg p-2 text-xs">{sel.prompt}{sel.input ? "\n\n## Input\n" + sel.input : ""}</pre>
            <label className="block"><span className="text-xs text-muted">Output (dán kết quả từ công cụ hoặc chỉnh sửa)</span><textarea className={inputCls + " font-mono text-xs"} rows={12} value={out} onChange={(e) => setOut(e.target.value)} disabled={!canEdit} /></label>
            <details><summary className="cursor-pointer text-xs text-muted">Lịch sử chỉnh sửa ({sel.history?.length ?? 0})</summary><ul className="mt-1 text-xs">{(sel.history ?? []).map((h, i) => <li key={i}>{new Date(h.at).toLocaleString("vi-VN")} · {h.by} · {h.action}</li>)}</ul></details>
            {canEdit && <div className="flex justify-end gap-2">
              <button className={bcls("danger")} onClick={async () => { await api(`/api/ai/tasks/${sel.id}`, "DELETE"); setSel(null); router.refresh(); }}>Xóa</button>
              <button className={bcls("ghost")} onClick={async () => { await api(`/api/ai/tasks/${sel.id}`, "PATCH", { status: "WAITING_PASTE" }); toast("Đã chuyển sang chờ dán kết quả", "ok"); setSel(null); router.refresh(); }}>Đánh dấu đã gửi sang công cụ</button>
              <button className={bcls("primary")} onClick={async () => { await api(`/api/ai/tasks/${sel.id}`, "PATCH", { output: out }); toast("Đã lưu output", "ok"); setSel(null); router.refresh(); }}>Lưu output</button>
            </div>}
          </div>
        )}
      </Modal>
    </div>
  );
}
