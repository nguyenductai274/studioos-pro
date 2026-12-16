"use client";
import { useState } from "react";
import { useToast } from "./client";
import { bcls } from "./ui";

export function BackupPanel({ files }: { files: string[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const toast = useToast();
  const send = async (dryRun: boolean) => {
    if (!file) return;
    if (!dryRun && !window.confirm("Khôi phục dữ liệu từ file này? Chỉ chèn các bản ghi còn thiếu, không ghi đè dữ liệu hiện có.")) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/backup/restore${dryRun ? "?dryRun=1" : ""}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: await file.text() });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Lỗi");
      toast(j.message, "ok");
      setPreview(Object.entries(j.result as Record<string, { inFile: number; inserted: number }>).filter(([, v]) => v.inFile).map(([k, v]) => `${k}: ${v.inFile}${dryRun ? "" : ` (chèn ${v.inserted})`}`).join(" · "));
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2"><a className={bcls("primary")} href="/api/backup">Tải backup JSON</a><span className="text-xs text-muted">Không chứa token OAuth (kết nối lại sau khi khôi phục). Mật khẩu ở dạng bcrypt hash — giữ file an toàn.</span></div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept="application/json,.json" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} className="text-xs" />
        <button className={bcls("ghost")} disabled={!file || busy} onClick={() => send(true)}>Kiểm tra file</button>
        <button className={bcls("ghost")} disabled={!file || busy} onClick={() => send(false)}>Khôi phục</button>
      </div>
      {preview && <div className="rounded-md bg-panel2 p-2 font-mono text-[11px] text-muted">{preview}</div>}
      <div className="text-xs text-muted">Backup tự động (worker, job “Backup database”) lưu ở thư mục <code>backups/</code> trên server{files.length ? `: ${files.slice(0, 5).join(", ")}${files.length > 5 ? "…" : ""}` : " — chưa có file nào"}. Có thể sao lưu toàn bộ PostgreSQL bằng <code>pg_dump</code> (xem README).</div>
    </div>
  );
}
