"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { dt } from "@/lib/format";
import { Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api, Modal, useToast } from "./client";
import { Badge, bcls, ChannelDot, Empty, inputCls, selectCls, Table, Td, Th } from "./ui";
import { toCsv, downloadText } from "@/lib/csv";

export type Opt = { value: string; label: string };
export type Field = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "number" | "date" | "datetime" | "select" | "url" | "tags" | "bool" | "channel" | "user" | "password";
  options?: Opt[];
  required?: boolean;
  table?: boolean; // hiển thị trong bảng (mặc định true trừ textarea/password)
  placeholder?: string;
  default?: string | number | boolean;
  help?: string;
};
export type ChannelOpt = { id: string; name: string; code: string; color: string; avatarUrl?: string | null };

type Row = Record<string, unknown> & { id: string };

export function ResourceManager({ resource, fields, channels = [], users = [], canWrite = true, title, filters, initialQuery, rowActions, createLabel = "Thêm mới" }: {
  resource: string;
  fields: Field[];
  channels?: ChannelOpt[];
  users?: Opt[];
  canWrite?: boolean;
  title?: string;
  filters?: { name: string; label: string; options: Opt[] }[];
  initialQuery?: Record<string, string>;
  rowActions?: { label: string; url: string; method?: string; kind?: string }[];
  createLabel?: string;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [f, setF] = useState<Record<string, string>>(initialQuery ?? {});
  const [edit, setEdit] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(f)) if (v) p.set("f_" + k, v);
    try {
      const r = await api<{ rows: Row[] }>(`/api/r/${resource}?${p}`);
      setRows(r.rows);
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setLoading(false);
    }
  }, [resource, q, f, toast]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const chMap = useMemo(() => new Map(channels.map((c) => [c.id, c])), [channels]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.value, u.label])), [users]);
  const tableFields = fields.filter((x) => x.table ?? !["textarea", "password"].includes(x.type ?? "text"));

  const display = (fd: Field, v: unknown) => {
    if (v === null || v === undefined || v === "") return <span className="text-muted">—</span>;
    switch (fd.type) {
      case "channel": {
        const c = chMap.get(String(v));
        return c ? <span className="inline-flex items-center gap-1.5"><ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={20} />{c.name}</span> : "—";
      }
      case "user": return userMap.get(String(v)) ?? "—";
      case "select": return <Badge>{fd.options?.find((o) => o.value === v)?.label ?? String(v)}</Badge>;
      case "bool": return v ? <Badge tone="green">Có</Badge> : <Badge>Không</Badge>;
      case "date": return String(v).slice(0, 10).split("-").reverse().join("/");
      case "datetime": return dt(String(v));
      case "url": return <a href={String(v)} target="_blank" rel="noreferrer" className="text-cyan-500 hover:underline">Mở ↗</a>;
      case "tags": return (v as string[]).map((t) => <Badge key={t} className="mr-1">{t}</Badge>);
      case "number": return Number(v).toLocaleString("vi-VN");
      default: return <span className="line-clamp-2">{String(v)}</span>;
    }
  };

  const exportCsv = () => {
    const csv = toCsv(rows.map((r) => Object.fromEntries(fields.filter((x) => x.type !== "password").map((fd) => {
      const v = r[fd.name];
      return [fd.label, fd.type === "channel" ? chMap.get(String(v))?.name ?? "" : fd.type === "user" ? userMap.get(String(v)) ?? "" : Array.isArray(v) ? v.join("; ") : v ?? ""];
    }))));
    downloadText(`${resource}-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv");
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {title && <h2 className="mr-auto text-base font-semibold">{title}</h2>}
        <div className="relative">
          <Search className="absolute left-2 top-2 h-4 w-4 text-muted" />
          <input className={inputCls + " w-56 pl-8"} placeholder="Tìm kiếm…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {filters?.map((fl) => (
          <select key={fl.name} className={selectCls} value={f[fl.name] ?? ""} onChange={(e) => setF({ ...f, [fl.name]: e.target.value })}>
            <option value="">{fl.label}: tất cả</option>
            {fl.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
        <button className={bcls("ghost")} onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" />CSV</button>
        {canWrite && <button className={bcls("primary")} onClick={() => setCreating(true)}><Plus className="h-4 w-4" />{createLabel}</button>}
      </div>
      {loading && !rows.length ? (
        <div className="p-6 text-center text-sm text-muted">Đang tải…</div>
      ) : rows.length === 0 ? (
        <Empty>Chưa có dữ liệu.</Empty>
      ) : (
        <Table>
          <thead><tr>{tableFields.map((x) => <Th key={x.name}>{x.label}</Th>)}<Th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-panel2/60">
                {tableFields.map((x) => <Td key={x.name}>{display(x, r[x.name])}</Td>)}
                <Td className="whitespace-nowrap text-right">
                  {rowActions?.map((a) => (
                    <button key={a.label} className={bcls("ghost", "mr-1 px-2 py-1 text-xs")} onClick={async () => {
                      try { const res = await api<{ message?: string }>(a.url.replace(":id", r.id), a.method ?? "POST"); toast(res.message ?? "OK", "ok"); load(); } catch (e) { toast((e as Error).message, "err"); }
                    }}>{a.label}</button>
                  ))}
                  {canWrite && (
                    <>
                      <button className="rounded p-1.5 hover:bg-line" title="Sửa" onClick={() => setEdit(r)}><Pencil className="h-3.5 w-3.5" /></button>
                      <button className="rounded p-1.5 text-red-500 hover:bg-red-500/10" title="Xóa" onClick={async () => {
                        if (!confirm("Xóa bản ghi này?")) return;
                        try { await api(`/api/r/${resource}/${r.id}`, "DELETE"); toast("Đã xóa", "ok"); load(); } catch (e) { toast((e as Error).message, "err"); }
                      }}><Trash2 className="h-3.5 w-3.5" /></button>
                    </>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <div className="mt-2 text-xs text-muted">{rows.length} bản ghi</div>
      <Modal open={creating || !!edit} onClose={() => { setCreating(false); setEdit(null); }} title={edit ? "Chỉnh sửa" : createLabel} wide={fields.some((x) => x.type === "textarea")}>
        <RecordForm
          key={edit?.id ?? "new"}
          fields={fields}
          initial={edit ?? undefined}
          channels={channels}
          users={users}
          onSubmit={async (data) => {
            try {
              if (edit) await api(`/api/r/${resource}/${edit.id}`, "PATCH", data);
              else await api(`/api/r/${resource}`, "POST", data);
              toast("Đã lưu", "ok");
              setCreating(false);
              setEdit(null);
              load();
            } catch (e) {
              toast((e as Error).message, "err");
            }
          }}
        />
      </Modal>
    </div>
  );
}

export function RecordForm({ fields, initial, channels, users, onSubmit, submitLabel = "Lưu" }: { fields: Field[]; initial?: Row | Record<string, unknown>; channels: ChannelOpt[]; users: Opt[]; onSubmit: (d: Record<string, unknown>) => void | Promise<void>; submitLabel?: string }) {
  const init = () => Object.fromEntries(fields.map((fd) => {
    let v = initial?.[fd.name] ?? fd.default ?? (fd.type === "bool" ? false : "");
    if (fd.type === "date" && v) v = String(v).slice(0, 10);
    if (fd.type === "datetime" && v) v = toLocalInput(String(v));
    if (fd.type === "tags" && Array.isArray(v)) v = v.join(", ");
    if (fd.type === "password") v = "";
    return [fd.name, v];
  }));
  const [d, setD] = useState<Record<string, unknown>>(init);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid grid-cols-1 gap-3 md:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const out: Record<string, unknown> = {};
        for (const fd of fields) {
          let v = d[fd.name];
          if (fd.type === "datetime" && v) v = new Date(String(v)).toISOString();
          if (fd.type === "number") v = v === "" ? null : Number(v);
          if (fd.type === "password" && !v) continue;
          out[fd.name] = v;
        }
        await onSubmit(out);
        setBusy(false);
      }}
    >
      {fields.map((fd) => (
        <label key={fd.name} className={fd.type === "textarea" ? "md:col-span-2" : ""}>
          <span className="mb-1 block text-xs font-medium text-muted">{fd.label}{fd.required && <span className="text-red-500"> *</span>}</span>
          <FieldInput fd={fd} value={d[fd.name]} onChange={(v) => setD({ ...d, [fd.name]: v })} channels={channels} users={users} />
          {fd.help && <span className="mt-0.5 block text-[11px] text-muted">{fd.help}</span>}
        </label>
      ))}
      <div className="flex justify-end gap-2 md:col-span-2">
        <button type="submit" disabled={busy} className={bcls("primary")}>{busy ? "Đang lưu…" : submitLabel}</button>
      </div>
    </form>
  );
}

function toLocalInput(iso: string) {
  const dt = new Date(iso);
  const off = dt.getTimezoneOffset();
  return new Date(dt.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function FieldInput({ fd, value, onChange, channels, users }: { fd: Field; value: unknown; onChange: (v: unknown) => void; channels: ChannelOpt[]; users: Opt[] }) {
  const v = (value ?? "") as string;
  const common = { className: inputCls, required: fd.required, placeholder: fd.placeholder };
  switch (fd.type) {
    case "textarea": return <textarea {...common} rows={6} value={v} onChange={(e) => onChange(e.target.value)} />;
    case "number": return <input {...common} type="number" step="any" value={v} onChange={(e) => onChange(e.target.value)} />;
    case "date": return <input {...common} type="date" value={v} onChange={(e) => onChange(e.target.value)} />;
    case "datetime": return <input {...common} type="datetime-local" value={v} onChange={(e) => onChange(e.target.value)} />;
    case "password": return <input {...common} type="password" autoComplete="new-password" value={v} onChange={(e) => onChange(e.target.value)} />;
    case "bool": return <input type="checkbox" className="h-4 w-4" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />;
    case "select": return <select {...common} value={v} onChange={(e) => onChange(e.target.value)}>{!fd.required && <option value="">—</option>}{fd.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
    case "channel": return <select {...common} value={v} onChange={(e) => onChange(e.target.value)}><option value="">— Không gắn kênh —</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>;
    case "user": return <select {...common} value={v} onChange={(e) => onChange(e.target.value)}><option value="">— Chưa phân công —</option>{users.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>;
    default: return <input {...common} type={fd.type === "url" ? "url" : "text"} value={v} onChange={(e) => onChange(e.target.value)} />;
  }
}
