"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { bcls, inputCls, selectCls } from "./ui";

/** Ô sửa nhanh một khóa cài đặt (gửi PATCH /api/settings, server validate). */
export function SettingField({ k, value, type = "text", label, disabled, options }: { k: string; value: string | number; type?: "text" | "number" | "time" | "select"; label?: string; disabled?: boolean; options?: { value: string; label: string }[] }) {
  const [v, setV] = useState(String(value));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  return (
    <form className="flex items-center gap-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await api<{ message: string }>("/api/settings", "PATCH", { [k]: type === "number" ? Number(v) : v }); toast(r.message, "ok"); router.refresh(); } catch (err) { toast((err as Error).message, "err"); } finally { setBusy(false); }
    }}>
      {label && <span className="text-xs text-muted">{label}</span>}
      {type === "select" ? (
        <select className={selectCls} value={v} disabled={disabled} onChange={(e) => setV(e.target.value)}>{options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      ) : (
        <input className={inputCls + " w-36"} type={type} value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} />
      )}
      {!disabled && <button className={bcls("ghost", "text-xs")} disabled={busy || v === String(value)}>Lưu</button>}
    </form>
  );
}
