"use client";
import { useMemo, useState } from "react";
import { dt } from "@/lib/format";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Download, FileSpreadsheet, ImageOff, Plus, Search } from "lucide-react";
import { api, Modal, useToast } from "./client";
import { Badge, bcls, ChannelDot, inputCls, selectCls, Table, Td, Th } from "./ui";
import { toCsv, downloadText } from "@/lib/csv";
import { cn } from "@/lib/format";

export type ProjectDTO = {
  id: string; title: string; channelId: string | null; stage: string; format: string; topic: string | null; mainKeyword: string | null;
  assigneeId: string | null; deadline: string | null; plannedPublishAt: string | null; thumbnailUrl: string | null; cost: number | null; costCurrency: string; updatedAt: string; preset: string | null; isTemplate: boolean;
};
type Ch = { id: string; name: string; code: string; color: string };

export function ContentBoard({ projects, stages, stageLabel, channels, users, templates, initialView, openNew, canEdit, presets }: {
  projects: ProjectDTO[]; stages: string[]; stageLabel: Record<string, string>; channels: Ch[]; users: { id: string; name: string }[];
  templates: ProjectDTO[]; initialView: string; openNew: boolean; canEdit: boolean; presets: { key: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState(initialView);
  const [q, setQ] = useState("");
  const [fc, setFc] = useState("");
  const [fu, setFu] = useState("");
  const [fs, setFs] = useState("");
  const [ff, setFf] = useState("");
  const [fx, setFx] = useState("");
  const [creating, setCreating] = useState(openNew);
  const [items, setItems] = useState(projects);
  const chMap = useMemo(() => new Map(channels.map((c) => [c.id, c])), [channels]);
  const uMap = useMemo(() => new Map(users.map((u) => [u.id, u.name])), [users]);
  const now = Date.now();
  const filtered = items.filter((p) =>
    (!q || (p.title + " " + (p.topic ?? "") + " " + (p.mainKeyword ?? "")).toLowerCase().includes(q.toLowerCase())) &&
    (!fc || p.channelId === fc) && (!fu || p.assigneeId === fu) && (!fs || p.stage === fs) && (!ff || p.format === ff) &&
    (!fx || (fx === "overdue" ? p.deadline && new Date(p.deadline).getTime() < now && !["SCHEDULED", "PUBLISHED", "ANALYZE"].includes(p.stage) : fx === "nothumb" ? !p.thumbnailUrl : true)),
  );

  const moveStage = async (id: string, stage: string) => {
    const prev = items;
    setItems(items.map((p) => (p.id === id ? { ...p, stage } : p)));
    try { await api(`/api/projects/${id}`, "PATCH", { stage }); router.refresh(); } catch (e) { setItems(prev); toast((e as Error).message, "err"); }
  };

  const exportRows = () => filtered.map((p) => ({ "Tên dự án": p.title, Kênh: p.channelId ? chMap.get(p.channelId)?.name ?? "" : "", "Trạng thái": stageLabel[p.stage], "Định dạng": p.format, "Chủ đề": p.topic ?? "", "Từ khóa": p.mainKeyword ?? "", "Phụ trách": p.assigneeId ? uMap.get(p.assigneeId) ?? "" : "", Deadline: p.deadline?.slice(0, 10) ?? "", "Ngày đăng dự kiến": p.plannedPublishAt?.slice(0, 16) ?? "", "Chi phí": p.cost ?? "", "Tiền tệ": p.costCurrency, Thumbnail: p.thumbnailUrl ? "Có" : "Thiếu" }));

  const Card = ({ p }: { p: ProjectDTO }) => {
    const ch = p.channelId ? chMap.get(p.channelId) : null;
    const overdue = p.deadline && new Date(p.deadline).getTime() < now && !["SCHEDULED", "PUBLISHED", "ANALYZE"].includes(p.stage);
    return (
      <div draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)} className="mb-2 cursor-grab rounded-lg border border-line bg-panel p-2 text-xs shadow-sm active:cursor-grabbing" style={{ borderLeft: `3px solid ${ch?.color ?? "#64748b"}` }}>
        <Link href={`/content/${p.id}`} className="line-clamp-2 text-[13px] font-medium hover:underline">{p.title}</Link>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {ch && <span className="flex items-center gap-1"><ChannelDot code={ch.code} color={ch.color} size={16} /></span>}
          <Badge tone={p.format === "SHORT" ? "purple" : "blue"}>{p.format === "SHORT" ? "Shorts" : "Long"}</Badge>
          {!p.thumbnailUrl && ["EDIT", "THUMBNAIL", "SEO", "REVIEW", "SCHEDULED"].includes(p.stage) && <ImageOff className="h-3.5 w-3.5 text-amber-500" />}
          {overdue && <Badge tone="red">Quá hạn</Badge>}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted"><span>{p.assigneeId ? uMap.get(p.assigneeId) : "Chưa giao"}</span><span>{p.deadline ? "DL " + p.deadline.slice(5, 10).split("-").reverse().join("/") : ""}</span></div>
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-line">
          {[["kanban", "Kanban"], ["table", "Bảng"], ["templates", `Templates (${templates.length})`]].map(([k, l]) => <button key={k} onClick={() => setView(k)} className={cn("px-3 py-1.5 text-sm", view === k ? "bg-red-600 text-white" : "hover:bg-panel2")}>{l}</button>)}
          <Link href="/schedule" className="px-3 py-1.5 text-sm hover:bg-panel2">Lịch</Link>
        </div>
        <div className="relative"><Search className="absolute left-2 top-2 h-4 w-4 text-muted" /><input className={inputCls + " w-52 pl-8"} placeholder="Tìm dự án, chủ đề, từ khóa…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className={selectCls} value={fc} onChange={(e) => setFc(e.target.value)}><option value="">Mọi kênh</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>
        <select className={selectCls} value={fu} onChange={(e) => setFu(e.target.value)}><option value="">Mọi người</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select className={selectCls} value={fs} onChange={(e) => setFs(e.target.value)}><option value="">Mọi trạng thái</option>{stages.map((s) => <option key={s} value={s}>{stageLabel[s]}</option>)}</select>
        <select className={selectCls} value={ff} onChange={(e) => setFf(e.target.value)}><option value="">Long + Shorts</option><option value="LONG">Long</option><option value="SHORT">Shorts</option></select>
        <select className={selectCls} value={fx} onChange={(e) => setFx(e.target.value)}><option value="">Không lọc thêm</option><option value="overdue">Quá deadline</option><option value="nothumb">Thiếu thumbnail</option></select>
        <div className="ml-auto flex gap-2">
          <button className={bcls("ghost")} onClick={() => downloadText(`video-projects-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(exportRows()), "text/csv")}><Download className="h-4 w-4" />CSV</button>
          <a className={bcls("ghost")} href="/api/export/projects"><FileSpreadsheet className="h-4 w-4" />Excel</a>
          {canEdit && <button className={bcls("primary")} onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Dự án mới</button>}
        </div>
      </div>

      {view === "kanban" && (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {stages.map((s) => {
            const col = filtered.filter((p) => p.stage === s);
            return (
              <div key={s} onDragOver={(e) => e.preventDefault()} onDrop={(e) => moveStage(e.dataTransfer.getData("text/plain"), s)} className="w-60 shrink-0 rounded-xl border border-line bg-panel2/40 p-2">
                <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold"><span>{stageLabel[s]}</span><span className="rounded bg-line px-1.5 font-mono">{col.length}</span></div>
                <div className="min-h-[200px]">{col.map((p) => <Card key={p.id} p={p} />)}</div>
              </div>
            );
          })}
        </div>
      )}

      {view === "table" && (
        <Table>
          <thead><tr><Th>Dự án</Th><Th>Kênh</Th><Th>Trạng thái</Th><Th>Định dạng</Th><Th>Từ khóa</Th><Th>Phụ trách</Th><Th>Deadline</Th><Th>Đăng dự kiến</Th><Th>Thumbnail</Th><Th>Chi phí</Th><Th /></tr></thead>
          <tbody>{filtered.map((p) => {
            const ch = p.channelId ? chMap.get(p.channelId) : null;
            return (
              <tr key={p.id} className="hover:bg-panel2/50">
                <Td><Link href={`/content/${p.id}`} className="font-medium hover:underline">{p.title}</Link></Td>
                <Td>{ch ? <span className="flex items-center gap-1"><ChannelDot code={ch.code} color={ch.color} size={18} />{ch.name}</span> : "—"}</Td>
                <Td>{canEdit ? <select className={selectCls + " py-0.5 text-xs"} value={p.stage} onChange={(e) => moveStage(p.id, e.target.value)}>{stages.map((s) => <option key={s} value={s}>{stageLabel[s]}</option>)}</select> : stageLabel[p.stage]}</Td>
                <Td>{p.format}</Td><Td>{p.mainKeyword ?? "—"}</Td><Td>{p.assigneeId ? uMap.get(p.assigneeId) : "—"}</Td>
                <Td className="whitespace-nowrap">{p.deadline?.slice(0, 10).split("-").reverse().join("/") ?? "—"}</Td>
                <Td className="whitespace-nowrap">{p.plannedPublishAt ? dt(p.plannedPublishAt) : "—"}</Td>
                <Td>{p.thumbnailUrl ? <Badge tone="green">Có</Badge> : <Badge tone="yellow">Thiếu</Badge>}</Td>
                <Td className="font-mono">{p.cost ?? "—"} {p.cost ? p.costCurrency : ""}</Td>
                <Td>{canEdit && <button title="Sao chép" className="rounded p-1 hover:bg-line" onClick={async () => { const r = await api<{ id: string; message: string }>(`/api/projects/${p.id}/duplicate`, "POST"); toast(r.message, "ok"); router.push(`/content/${r.id}`); }}><Copy className="h-3.5 w-3.5" /></button>}</Td>
              </tr>
            );
          })}</tbody>
        </Table>
      )}

      {view === "templates" && (
        <div className="grid gap-3 md:grid-cols-3">
          {templates.length === 0 && <div className="text-sm text-muted">Chưa có template. Mở một dự án và bấm “Lưu thành template”.</div>}
          {templates.map((t) => (
            <div key={t.id} className="rounded-xl border border-line bg-panel p-3">
              <div className="font-medium">{t.title}</div>
              <div className="mt-1 text-xs text-muted">{t.channelId ? chMap.get(t.channelId)?.name : "Dùng chung"} · {t.format} · {t.preset ?? ""}</div>
              <div className="mt-3 flex gap-2">
                <Link href={`/content/${t.id}`} className={bcls("ghost", "text-xs")}>Sửa</Link>
                {canEdit && <button className={bcls("primary", "text-xs")} onClick={async () => { const r = await api<{ id: string }>(`/api/projects/${t.id}/duplicate`, "POST"); toast("Đã tạo dự án từ template", "ok"); router.push(`/content/${r.id}`); }}>Tạo dự án từ template</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Tạo dự án video">
        <NewProject channels={channels} users={users} presets={presets} templates={templates} onCreated={(id) => router.push(`/content/${id}`)} />
      </Modal>
    </div>
  );
}

function NewProject({ channels, users, presets, templates, onCreated }: { channels: Ch[]; users: { id: string; name: string }[]; presets: { key: string; name: string }[]; templates: ProjectDTO[]; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [d, setD] = useState({ title: "", channelId: "", format: "LONG", preset: "", topic: "", mainKeyword: "", assigneeId: "", deadline: "", template: "" });
  return (
    <form className="grid gap-3 md:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      try {
        if (d.template) {
          const r = await api<{ id: string }>(`/api/projects/${d.template}/duplicate`, "POST");
          await api(`/api/projects/${r.id}`, "PATCH", { title: d.title, channelId: d.channelId || null, assigneeId: d.assigneeId || null, deadline: d.deadline ? new Date(d.deadline).toISOString() : null });
          return onCreated(r.id);
        }
        const r = await api<{ id: string }>("/api/projects", "POST", { ...d, template: undefined, deadline: d.deadline ? new Date(d.deadline).toISOString() : null });
        onCreated(r.id);
      } catch (err) { toast((err as Error).message, "err"); }
    }}>
      <label className="md:col-span-2"><span className="text-xs text-muted">Tên dự án *</span><input required className={inputCls} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></label>
      <label><span className="text-xs text-muted">Kênh đăng</span><select className={inputCls} value={d.channelId} onChange={(e) => setD({ ...d, channelId: e.target.value })}><option value="">—</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></label>
      <label><span className="text-xs text-muted">Từ template</span><select className={inputCls} value={d.template} onChange={(e) => setD({ ...d, template: e.target.value })}><option value="">— Không —</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label><span className="text-xs text-muted">Định dạng</span><select className={inputCls} value={d.format} onChange={(e) => setD({ ...d, format: e.target.value })}><option value="LONG">Video dài (1920x1080, 16:9, 30fps)</option><option value="SHORT">Shorts (9:16)</option></select></label>
      <label><span className="text-xs text-muted">Preset ngách</span><select className={inputCls} value={d.preset} onChange={(e) => setD({ ...d, preset: e.target.value })}><option value="">—</option>{presets.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
      <label><span className="text-xs text-muted">Chủ đề</span><input className={inputCls} value={d.topic} onChange={(e) => setD({ ...d, topic: e.target.value })} /></label>
      <label><span className="text-xs text-muted">Từ khóa chính</span><input className={inputCls} value={d.mainKeyword} onChange={(e) => setD({ ...d, mainKeyword: e.target.value })} /></label>
      <label><span className="text-xs text-muted">Người phụ trách</span><select className={inputCls} value={d.assigneeId} onChange={(e) => setD({ ...d, assigneeId: e.target.value })}><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
      <label><span className="text-xs text-muted">Deadline</span><input type="datetime-local" className={inputCls} value={d.deadline} onChange={(e) => setD({ ...d, deadline: e.target.value })} /></label>
      <div className="flex justify-end md:col-span-2"><button className={bcls("primary")}>Tạo dự án</button></div>
    </form>
  );
}
