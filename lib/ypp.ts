// Tính tiến độ YPP cho từng kênh — KHÔNG cộng dồn giữa các kênh.
import type { WorkspaceSettings } from "./settings";

export type YppInputs = {
  subscribers: number | null; // ưu tiên số nhập từ tab Earn, fallback số công khai từ API
  subscribersSource: string;
  publicWatchHours: number | null; // CHỈ từ tab Earn (API không cung cấp giờ xem công khai hợp lệ)
  shortsViews90d: number | null; // CHỈ từ tab Earn
  publicUploads90d: number | null;
  subsPerDay: number | null; // tốc độ tăng từ snapshot
};

export type YppTarget = { key: string; label: string; current: number | null; target: number; unit: string; source: string; pct: number | null; remaining: number | null; etaDays: number | null };

export function yppProgress(inp: YppInputs, s: WorkspaceSettings["ypp"], override?: Partial<WorkspaceSettings["ypp"]> | null) {
  const full = { ...s.fullTier, ...(override?.fullTier ?? {}) };
  const lower = { ...s.lowerTier, ...(override?.lowerTier ?? {}) };
  const mk = (key: string, label: string, current: number | null, target: number, unit: string, source: string, rate: number | null = null): YppTarget => {
    const pct = current === null ? null : Math.min(100, (current / target) * 100);
    const remaining = current === null ? null : Math.max(0, target - current);
    const etaDays = remaining === null || !rate || rate <= 0 ? null : Math.ceil(remaining / rate);
    return { key, label, current, target, unit, source, pct, remaining, etaDays };
  };
  const earn = "Nhập tay từ YouTube Studio › Kiếm tiền";
  return {
    full: [
      mk("subs", "Subscribers", inp.subscribers, full.subscribers, "sub", inp.subscribersSource, inp.subsPerDay),
      mk("wh", "Giờ xem công khai hợp lệ (12 tháng)", inp.publicWatchHours, full.watchHours, "giờ", earn),
      mk("shorts", "Lượt xem Shorts hợp lệ (90 ngày)", inp.shortsViews90d, full.shortsViews90d, "views", earn),
    ],
    lower: [
      mk("subs", "Subscribers", inp.subscribers, lower.subscribers, "sub", inp.subscribersSource, inp.subsPerDay),
      mk("uploads", "Video công khai (90 ngày)", inp.publicUploads90d, lower.publicUploads90d, "video", "Đếm từ video đã đồng bộ / nhập tay"),
      mk("wh", "Giờ xem công khai hợp lệ (12 tháng)", inp.publicWatchHours, lower.watchHours, "giờ", earn),
      mk("shorts", "Lượt xem Shorts hợp lệ (90 ngày)", inp.shortsViews90d, lower.shortsViews90d, "views", earn),
    ],
  };
}

/** Điều kiện: subs đạt VÀ (giờ xem đạt HOẶC Shorts đạt) [+ uploads với tier thấp]. null nếu thiếu dữ liệu. */
export function tierMet(t: YppTarget[]): boolean | null {
  const get = (k: string) => t.find((x) => x.key === k);
  const ok = (x?: YppTarget) => (x ? (x.current === null ? null : x.current >= x.target) : true);
  const subs = ok(get("subs"));
  const up = ok(get("uploads"));
  const wh = ok(get("wh"));
  const sh = ok(get("shorts"));
  const alt = wh === true || sh === true ? true : wh === null || sh === null ? null : false;
  const all = [subs, up, alt];
  if (all.includes(false)) return false;
  if (all.includes(null)) return null;
  return true;
}
