export function num(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "N/A";
  return n.toLocaleString("vi-VN", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
export function compact(n: number | null | undefined): string {
  if (n === null || n === undefined) return "N/A";
  return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
export function money(n: number | null | undefined, cur: "USD" | "VND" = "USD"): string {
  if (n === null || n === undefined) return "N/A";
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  return cur === "USD" ? sign + "$" + a.toLocaleString("en-US", { maximumFractionDigits: 2 }) : sign + a.toLocaleString("vi-VN", { maximumFractionDigits: 0 }) + " ₫";
}
export function pct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "N/A";
  return n.toFixed(digits) + "%";
}
export function duration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "N/A";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}
/** Định dạng ngày giờ với múi giờ cố định (tránh lệch giữa server render và trình duyệt). */
export function dt(v: string | Date | null | undefined, tz = "Asia/Ho_Chi_Minh"): string {
  if (!v) return "—";
  return new Date(v).toLocaleString("vi-VN", { timeZone: tz, hour12: false });
}
