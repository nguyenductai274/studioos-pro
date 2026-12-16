"use client";
import { useEffect, useState } from "react";

/** Đồng hồ thời gian chạy dự án tính từ mốc (video đầu tiên thực tế, hoặc ngày bắt đầu đăng theo kế hoạch) */
export function ProjectClock({ since, compact }: { since: string | null; compact?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!since) return <span className="text-muted">Chưa có mốc</span>;
  if (now === null) return <span className="font-mono">--</span>;
  const ms = now - new Date(since).getTime();
  if (ms < 0) return <span className="font-mono text-amber-500">Bắt đầu sau {Math.ceil(-ms / 86400000)} ngày</span>;
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  if (compact) return <span className="font-mono">{d}d {p(h)}:{p(m)}:{p(s)}</span>;
  return (
    <span className="inline-flex items-baseline gap-1 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono">
      <b className="text-xl">{p(d)}</b><small className="text-[9px] text-muted">NGÀY</small>:
      <b className="text-xl">{p(h)}</b><small className="text-[9px] text-muted">GIỜ</small>:
      <b className="text-xl">{p(m)}</b><small className="text-[9px] text-muted">PHÚT</small>:
      <b className="text-xl text-green-500">{p(s)}</b><small className="text-[9px] text-muted">GIÂY</small>
    </span>
  );
}

export function lifecycleMarks() {
  return [
    { label: "24h", days: 1 },
    { label: "7 ngày", days: 7 },
    { label: "30 ngày", days: 30 },
    { label: "60 ngày", days: 60 },
    { label: "90 ngày", days: 90 },
  ];
}
