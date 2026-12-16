"use client";
import { useState } from "react";
import { dt } from "@/lib/format";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { Badge, bcls, Card, inputCls } from "./ui";

export type AutoRow = { id: string; key: string; name: string; description: string | null; action: string; actionLabel: string; cron: string; condition: string | null; enabled: boolean; maxRetries: number; lastRunAt: string | null; lastStatus: string | null;
  runs: { id: string; startedAt: string; finishedAt: string | null; status: string; attempt: number; dryRun: boolean; log: string | null }[] };

function Row({ a, canEdit }: { a: AutoRow; canEdit: boolean }) {
  const [cronV, setCron] = useState(a.cron);
  const [retries, setRetries] = useState(String(a.maxRetries));
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const toast = useToast(); const router = useRouter();
  const call = async (k: string, url: string, method: string, body?: unknown, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(k);
    try { const r = await api<{ message: string }>(url, method, body); toast(r.message, "ok"); router.refresh(); } catch (e) { toast((e as Error).message, "err"); router.refresh(); } finally { setBusy(null); }
  };
  return (
    <Card className="p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2"><input type="checkbox" checked={a.enabled} disabled={!canEdit || !!busy} onChange={(e) => call("en", `/api/automations/${a.id}`, "PATCH", { enabled: e.target.checked })} /><b>{a.name}</b></label>
        <Badge>{a.actionLabel}</Badge>
        {a.enabled ? <Badge tone="green">Đang bật</Badge> : <Badge>Tắt</Badge>}
        {a.lastStatus && <Badge tone={a.lastStatus === "SUCCESS" ? "green" : "red"}>{a.lastStatus === "SUCCESS" ? "Lần cuối: OK" : "Lần cuối: lỗi"}</Badge>}
        <span className="text-xs text-muted">{a.lastRunAt ? dt(a.lastRunAt) : "Chưa chạy"}</span>
        <div className="ml-auto flex gap-2">
          <button className={bcls("ghost", "text-xs")} disabled={!canEdit || !!busy} onClick={() => call("test", `/api/automations/${a.id}/run`, "POST", { dryRun: true })}>{busy === "test" ? "…" : "Chạy thử"}</button>
          <button className={bcls("primary", "text-xs")} disabled={!canEdit || !!busy} onClick={() => call("run", `/api/automations/${a.id}/run`, "POST", { dryRun: false }, `Chạy “${a.name}” ngay bây giờ?`)}>{busy === "run" ? "Đang chạy…" : "Chạy ngay"}</button>
        </div>
      </div>
      {a.description && <p className="mt-1 text-xs text-muted">{a.description}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted">Trigger: lịch cron</span>
        <input className={inputCls + " w-36 font-mono text-xs"} value={cronV} disabled={!canEdit} onChange={(e) => setCron(e.target.value)} aria-label="cron" />
        <span className="text-muted">Retry tối đa</span>
        <input className={inputCls + " w-16 text-xs"} type="number" min={0} max={5} value={retries} disabled={!canEdit} onChange={(e) => setRetries(e.target.value)} />
        {canEdit && (cronV !== a.cron || retries !== String(a.maxRetries)) && <button className={bcls("ghost", "text-xs")} disabled={!!busy} onClick={() => call("save", `/api/automations/${a.id}`, "PATCH", { cron: cronV, maxRetries: Number(retries) })}>Lưu</button>}
        <button className="ml-auto text-muted hover:underline" onClick={() => setOpen(!open)}>{open ? "Ẩn" : "Xem"} lịch sử ({a.runs.length})</button>
      </div>
      {open && (
        <div className="mt-2 space-y-1">
          {a.runs.length ? a.runs.map((r) => (
            <details key={r.id} className="rounded-md border border-line p-2 text-xs">
              <summary className="cursor-pointer"><Badge tone={r.status === "SUCCESS" ? "green" : r.status === "FAILED" ? "red" : "cyan"}>{r.status}</Badge> {dt(r.startedAt)} · lần {r.attempt}{r.dryRun ? " · dry-run" : ""}{r.finishedAt ? ` · ${((new Date(r.finishedAt).getTime() - new Date(r.startedAt).getTime()) / 1000).toFixed(1)}s` : ""}</summary>
              <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-muted">{r.log}</pre>
            </details>
          )) : <div className="text-xs text-muted">Chưa có lần chạy nào.</div>}
        </div>
      )}
    </Card>
  );
}

export function AutomationList({ rows, canEdit }: { rows: AutoRow[]; canEdit: boolean }) {
  return <div className="space-y-2">{rows.map((a) => <Row key={a.id} a={a} canEdit={canEdit} />)}</div>;
}
