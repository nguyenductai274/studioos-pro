"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { api, Modal, useToast } from "./client";
import { Badge, bcls, inputCls, selectCls } from "./ui";
import { TIMEZONES } from "@/lib/time";
import { cn } from "@/lib/format";

export type SlotDTO = {
  id: string; channelId: string; code: string; color: string; channelName: string; at: string; localDate: string; localTime: string; channelTz: string; channelLocal: string;
  status: string; verification: string; isManual: boolean; project: { id: string; title: string; stage: string } | null; assigneeId: string | null;
  matched: { title: string; at: string | null } | null; note: string | null; warnings: string[];
};

const VLABEL: Record<string, string> = { PENDING: "Đã lên lịch", ON_TIME: "Đúng hạn", LATE: "Trễ hạn", UNVERIFIED: "Chưa xác minh", MISSED: "Không thấy video" };
const VTONE: Record<string, string> = { ON_TIME: "green", LATE: "yellow", MISSED: "red", UNVERIFIED: "gray", PENDING: "cyan" };
const WD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function addDays(k: string, n: number) { const d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function mondayOf(k: string) { const d = new Date(k + "T00:00:00Z"); const wd = (d.getUTCDay() + 6) % 7; return addDays(k, -wd); }

export function ScheduleCalendar({ slots, tz, view, anchor, today, channels, projects, users, filters, canEdit }: {
  slots: SlotDTO[]; tz: string; view: string; anchor: string; today: string;
  channels: { id: string; name: string; code: string; color: string; tz: string; publishTime: string }[];
  projects: { id: string; title: string; channelId: string | null }[];
  users: { id: string; name: string }[];
  filters: { channel: string; assignee: string; v: string };
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [sel, setSel] = useState<SlotDTO | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const nav = (p: Record<string, string>) => {
    const q = new URLSearchParams({ view, d: anchor, tz, ...(filters.channel ? { channel: filters.channel } : {}), ...(filters.assignee ? { assignee: filters.assignee } : {}), ...p });
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    router.push("/schedule?" + q);
  };
  const visible = slots.filter((s) => s.status !== "SKIPPED" && (!filters.v || (filters.v === "late" ? ["LATE", "MISSED"].includes(s.verification) : s.verification === filters.v)));
  const byDay = useMemo(() => {
    const m = new Map<string, SlotDTO[]>();
    for (const s of visible) m.set(s.localDate, [...(m.get(s.localDate) ?? []), s]);
    return m;
  }, [visible]);

  const move = async (id: string, date: string) => {
    const s = slots.find((x) => x.id === id);
    if (!s || s.localDate === date) return;
    try {
      const r = await api<{ message: string }>(`/api/schedule/slots/${id}`, "PATCH", { date, time: s.localTime, tz });
      toast(r.message, "ok");
      router.refresh();
    } catch (e) { toast((e as Error).message, "err"); }
  };

  const Chip = ({ s }: { s: SlotDTO }) => (
    <div
      draggable={canEdit}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", s.id)}
      onClick={() => setSel(s)}
      title={`${s.channelName} · ${s.localTime} · ${VLABEL[s.verification]}${s.warnings.length ? "\n⚠ " + s.warnings.join(", ") : ""}`}
      className={cn("mb-1 cursor-pointer truncate rounded border-l-[3px] bg-panel2 px-1.5 py-0.5 text-[11px] hover:bg-line", s.status === "DONE" && "opacity-70")}
      style={{ borderLeftColor: s.color }}
    >
      <span className="font-mono">{s.localTime}</span> <b style={{ color: s.color }}>{s.code}</b> {s.project?.title ?? <span className="text-muted">—</span>}
      {s.warnings.length > 0 && <AlertTriangle className="ml-1 inline h-3 w-3 text-amber-500" />}
      {s.verification !== "PENDING" && <span className={cn("ml-1 inline-block h-1.5 w-1.5 rounded-full", s.verification === "ON_TIME" ? "bg-green-500" : s.verification === "LATE" ? "bg-amber-500" : s.verification === "MISSED" ? "bg-red-500" : "bg-slate-500")} />}
    </div>
  );

  const DayCell = ({ day, big }: { day: string; big?: boolean }) => (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => move(e.dataTransfer.getData("text/plain"), day)}
      onDoubleClick={() => canEdit && setAdding(day)}
      className={cn("min-h-[110px] border-b border-r border-line p-1", day === today && "bg-red-500/5", day.slice(0, 7) !== anchor.slice(0, 7) && view === "month" && "opacity-50", big && "min-h-[60vh]")}
    >
      <div className={cn("mb-1 text-right font-mono text-[11px]", day === today ? "font-bold text-red-500" : "text-muted")}>{day.slice(8)}/{day.slice(5, 7)}</div>
      {(byDay.get(day) ?? []).map((s) => <Chip key={s.id} s={s} />)}
    </div>
  );

  const monthStart = mondayOf(anchor.slice(0, 8) + "01");
  const weekStart = mondayOf(anchor);
  const step = view === "month" ? 31 : view === "week" ? 7 : view === "day" ? 1 : 30;
  const shift = (dir: number) => {
    if (view === "month") { const d = new Date(anchor.slice(0, 8) + "01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + dir); nav({ d: d.toISOString().slice(0, 10) }); }
    else nav({ d: addDays(anchor, dir * step) });
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-line">
          {[["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"], ["list", "Danh sách"], ["channel", "Theo kênh"], ["assignee", "Theo người phụ trách"]].map(([k, l]) => (
            <button key={k} onClick={() => nav({ view: k })} className={cn("px-3 py-1.5 text-sm", view === k ? "bg-red-600 text-white" : "hover:bg-panel2")}>{l}</button>
          ))}
        </div>
        <button className={bcls("ghost")} onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></button>
        <button className={bcls("ghost")} onClick={() => nav({ d: today })}>Hôm nay</button>
        <button className={bcls("ghost")} onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></button>
        <span className="font-semibold">{view === "month" ? `Tháng ${anchor.slice(5, 7)}/${anchor.slice(0, 4)}` : anchor.split("-").reverse().join("/")}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <select className={selectCls} value={filters.channel} onChange={(e) => nav({ channel: e.target.value })}><option value="">Tất cả kênh</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>
          <select className={selectCls} value={filters.assignee} onChange={(e) => nav({ assignee: e.target.value })}><option value="">Mọi người phụ trách</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <select className={selectCls} value={filters.v} onChange={(e) => nav({ v: e.target.value })}><option value="">Mọi trạng thái</option><option value="late">Trễ / không thấy video</option>{Object.entries(VLABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className={selectCls} value={tz} onChange={(e) => nav({ tz: e.target.value })}>{TIMEZONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        </div>
      </div>
      <div className="mb-2 flex flex-wrap gap-3 text-[11px] text-muted">
        {Object.entries(VLABEL).map(([k, l]) => <span key={k}><Badge tone={VTONE[k]}>{l}</Badge></span>)}
        <span>· Kéo-thả để dời ngày (giữ giờ) · Nhấp đúp ô ngày để thêm slot · <AlertTriangle className="inline h-3 w-3 text-amber-500" /> cảnh báo</span>
      </div>

      {(view === "month" || view === "week") && (
        <div className="overflow-x-auto rounded-xl border-l border-t border-line bg-panel">
          <div className="grid min-w-[840px] grid-cols-7">
            {WD.map((w) => <div key={w} className="border-b border-r border-line bg-panel2 p-1.5 text-center text-xs font-semibold text-muted">{w}</div>)}
            {Array.from({ length: view === "month" ? 42 : 7 }, (_, i) => addDays(view === "month" ? monthStart : weekStart, i)).map((d) => <DayCell key={d} day={d} big={view === "week"} />)}
          </div>
        </div>
      )}
      {view === "day" && <div className="rounded-xl border-l border-t border-line bg-panel"><DayCell day={anchor} big /></div>}
      {view === "list" && (
        <div className="space-y-1">
          {visible.map((s) => (
            <div key={s.id} onClick={() => setSel(s)} className="flex cursor-pointer flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-sm hover:bg-panel2">
              <span className="w-40 font-mono text-xs">{s.localDate.split("-").reverse().join("/")} {s.localTime}</span>
              <b style={{ color: s.color }}>{s.code}</b><span className="w-40 truncate">{s.channelName}</span>
              <span className="flex-1 truncate">{s.project?.title ?? <span className="text-muted">Chưa gắn dự án</span>}</span>
              {s.isManual && <Badge>Chỉnh tay</Badge>}
              {s.warnings.map((w) => <Badge key={w} tone="yellow">{w}</Badge>)}
              <Badge tone={VTONE[s.verification]}>{VLABEL[s.verification]}</Badge>
            </div>
          ))}
          {visible.length === 0 && <div className="p-6 text-center text-sm text-muted">Không có slot.</div>}
        </div>
      )}
      {(view === "channel" || view === "assignee") && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(view === "channel" ? channels.map((c) => ({ key: c.id, label: `${c.code} · ${c.name}`, color: c.color, items: visible.filter((s) => s.channelId === c.id) }))
            : [...users.map((u) => ({ key: u.id, label: u.name, color: "#a855f7", items: visible.filter((s) => s.assigneeId === u.id) })), { key: "none", label: "Chưa phân công", color: "#64748b", items: visible.filter((s) => !s.assigneeId) }]
          ).map((g) => (
            <div key={g.key} className="rounded-xl border border-line bg-panel p-3">
              <div className="mb-2 font-semibold" style={{ color: g.color }}>{g.label} <span className="text-xs text-muted">({g.items.length})</span></div>
              <div className="max-h-96 overflow-y-auto">{g.items.map((s) => <div key={s.id} className="flex gap-2"><span className="w-24 shrink-0 font-mono text-[11px] text-muted">{s.localDate.slice(5).split("-").reverse().join("/")}</span><div className="min-w-0 flex-1"><Chip s={s} /></div></div>)}</div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!sel} onClose={() => setSel(null)} title={sel ? `${sel.code} · ${sel.channelName}` : ""}>
        {sel && <SlotEditor s={sel} tz={tz} projects={projects.filter((p) => !p.channelId || p.channelId === sel.channelId)} canEdit={canEdit} onDone={() => { setSel(null); router.refresh(); }} />}
      </Modal>
      <Modal open={!!adding} onClose={() => setAdding(null)} title={`Thêm slot thủ công · ${adding?.split("-").reverse().join("/")}`}>
        {adding && <AddSlot date={adding} tz={tz} channels={channels} projects={projects} onDone={() => { setAdding(null); router.refresh(); }} />}
      </Modal>
    </div>
  );
}

function SlotEditor({ s, tz, projects, canEdit, onDone }: { s: SlotDTO; tz: string; projects: { id: string; title: string }[]; canEdit: boolean; onDone: () => void }) {
  const toast = useToast();
  const [date, setDate] = useState(s.localDate);
  const [time, setTime] = useState(s.localTime);
  const [pid, setPid] = useState(s.project?.id ?? "");
  const [note, setNote] = useState(s.note ?? "");
  const call = async (url: string, method: string, body?: unknown) => {
    try { const r = await api<{ message: string }>(url, method, body); toast(r.message, "ok"); onDone(); } catch (e) { toast((e as Error).message, "err"); }
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2"><Badge tone={VTONE[s.verification]}>{VLABEL[s.verification]}</Badge>{s.isManual && <Badge>Chỉnh tay</Badge>}{s.status !== "PLANNED" && <Badge tone="blue">{s.status}</Badge>}{s.warnings.map((w) => <Badge key={w} tone="yellow">{w}</Badge>)}</div>
      <div className="text-xs text-muted">Giờ theo kênh ({s.channelTz}): {s.channelLocal} · UTC: {s.at.slice(0, 16).replace("T", " ")}</div>
      {s.matched && <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-2 text-xs">Video khớp: <b>{s.matched.title}</b> · đăng {s.matched.at ? new Date(s.matched.at).toLocaleString("vi-VN") : ""}</div>}
      <div className="grid grid-cols-2 gap-2">
        <label><span className="text-xs text-muted">Ngày ({tz})</span><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} disabled={!canEdit} /></label>
        <label><span className="text-xs text-muted">Giờ</span><input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} disabled={!canEdit} /></label>
      </div>
      <label className="block"><span className="text-xs text-muted">Dự án video</span><select className={inputCls} value={pid} onChange={(e) => setPid(e.target.value)} disabled={!canEdit}><option value="">— Chưa gắn —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <label className="block"><span className="text-xs text-muted">Ghi chú</span><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} disabled={!canEdit} /></label>
      {s.project && <Link href={`/content/${s.project.id}`} className="text-xs text-cyan-500 hover:underline">Mở dự án →</Link>}
      {canEdit && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
          <button className={bcls("danger")} onClick={() => confirm("Bỏ qua/xóa slot này?") && call(`/api/schedule/slots/${s.id}`, "DELETE")}>Bỏ slot</button>
          {s.status !== "DONE" ? <button className={bcls("green")} onClick={() => call(`/api/schedule/slots/${s.id}`, "PATCH", { status: "DONE" })}>Đánh dấu hoàn thành</button> : <button className={bcls("ghost")} onClick={() => call(`/api/schedule/slots/${s.id}`, "PATCH", { status: "PLANNED" })}>Bỏ hoàn thành</button>}
          <button className={bcls("primary")} onClick={() => call(`/api/schedule/slots/${s.id}`, "PATCH", { ...(date !== s.localDate || time !== s.localTime ? { date, time, tz } : {}), videoProjectId: pid || null, note })}>Lưu</button>
        </div>
      )}
    </div>
  );
}

function AddSlot({ date, tz, channels, projects, onDone }: { date: string; tz: string; channels: { id: string; name: string; code: string; publishTime: string }[]; projects: { id: string; title: string; channelId: string | null }[]; onDone: () => void }) {
  const toast = useToast();
  const [ch, setCh] = useState(channels[0]?.id ?? "");
  const [time, setTime] = useState(channels[0]?.publishTime ?? "19:00");
  const [pid, setPid] = useState("");
  return (
    <div className="space-y-3">
      <select className={inputCls} value={ch} onChange={(e) => { setCh(e.target.value); setTime(channels.find((c) => c.id === e.target.value)?.publishTime ?? time); }}>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>
      <input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} />
      <select className={inputCls} value={pid} onChange={(e) => setPid(e.target.value)}><option value="">— Chưa gắn dự án —</option>{projects.filter((p) => !p.channelId || p.channelId === ch).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
      <div className="flex justify-end"><button className={bcls("primary")} onClick={async () => {
        try { await api("/api/schedule/slots", "POST", { channelId: ch, date, time, tz, videoProjectId: pid || null }); toast("Đã thêm slot", "ok"); onDone(); } catch (e) { toast((e as Error).message, "err"); }
      }}>Thêm</button></div>
    </div>
  );
}
