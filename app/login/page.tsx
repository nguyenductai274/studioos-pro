"use client";
import { useState } from "react";
import { bcls, inputCls } from "@/components/ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form
        className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
          const j = await r.json().catch(() => ({}));
          setBusy(false);
          if (!r.ok) return setErr(j.error ?? "Đăng nhập thất bại");
          window.location.href = "/";
        }}
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white">▶</div>
          <div>
            <div className="text-lg font-bold">StudioOS Pro</div>
            <div className="text-xs tracking-widest text-muted">YOUTUBE COMMAND CENTER</div>
          </div>
        </div>
        <label className="mb-3 block text-sm">Email<input className={inputCls + " mt-1"} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="mb-4 block text-sm">Mật khẩu<input className={inputCls + " mt-1"} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {err && <div className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-400">{err}</div>}
        <button className={bcls("primary", "w-full")} disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        <p className="mt-4 text-[11px] text-muted">Tài khoản nội bộ StudioOS. Ứng dụng không bao giờ hỏi mật khẩu Google — kết nối YouTube dùng Google OAuth.</p>
      </form>
    </div>
  );
}
