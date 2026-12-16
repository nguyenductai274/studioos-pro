import type { CompetitorVideo } from "@prisma/client";

/** Lượt xem/ngày kể từ khi đăng (số liệu công khai). */
export function viewsPerDay(v: Pick<CompetitorVideo, "viewCount" | "publishedAt" | "statsAt">) {
  if (v.viewCount === null || !v.publishedAt) return null;
  const days = Math.max(1 / 24, ((v.statsAt ?? new Date()).getTime() - v.publishedAt.getTime()) / 86400000);
  return v.viewCount / days;
}
/** Lượt xem/giờ giữa hai lần đồng bộ gần nhất (chỉ khi có 2 snapshot). */
export function velocityPerHour(v: Pick<CompetitorVideo, "viewCount" | "prevViewCount" | "statsAt" | "prevViewAt">) {
  if (v.viewCount === null || v.prevViewCount === null || !v.statsAt || !v.prevViewAt) return null;
  const h = (v.statsAt.getTime() - v.prevViewAt.getTime()) / 3600000;
  if (h < 0.25) return null;
  return (v.viewCount - v.prevViewCount) / h;
}
export function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
