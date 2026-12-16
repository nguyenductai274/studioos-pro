"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { bcls, inputCls, selectCls } from "./ui";

const REGIONS = ["US", "GB", "JP", "VN", "CA", "AU", "DE", "IN", "KR", "FR"];
export function TrendFetch() {
  const [q, setQ] = useState(""); const [region, setRegion] = useState("US"); const [days, setDays] = useState("30"); const [busy, setBusy] = useState(false);
  const toast = useToast(); const router = useRouter();
  const go = async (mode: "search" | "popular") => {
    setBusy(true);
    try { const r = await api<{ message: string }>("/api/trends/fetch", "POST", { mode, q, region, days }); toast(r.message, "ok"); router.refresh(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className={inputCls + " max-w-xs"} placeholder="Từ khóa (vd: deep sea creatures)" value={q} onChange={(e) => setQ(e.target.value)} />
      <select className={selectCls} value={region} onChange={(e) => setRegion(e.target.value)}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select>
      <select className={selectCls} value={days} onChange={(e) => setDays(e.target.value)}>{["7", "30", "90", "365"].map((d) => <option key={d} value={d}>{d} ngày</option>)}</select>
      <button className={bcls("primary")} disabled={busy || !q.trim()} onClick={() => go("search")}>Tìm video nổi bật (100 units)</button>
      <button className={bcls("ghost")} disabled={busy} onClick={() => go("popular")}>Thịnh hành theo quốc gia (1 unit)</button>
    </div>
  );
}
