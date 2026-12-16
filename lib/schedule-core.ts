// Logic lịch đăng thuần (không phụ thuộc DB) — có unit test trong tests/schedule.test.ts
import { addDaysKey, diffDaysKey, weekdayOfKey } from "./time";

export type FrequencyRule =
  | { type: "EVERY_N_DAYS"; n: number; anchor: string | null }
  | { type: "WEEKDAYS"; weekdays: number[]; anchor: string | null }
  | { type: "MANUAL" };

/**
 * Sinh danh sách ngày slot (YYYY-MM-DD) trong khoảng [from, to].
 * - EVERY_N_DAYS: anchor (ngày bắt đầu đăng) + k*n.
 * - WEEKDAYS: ngày anchor (mốc khởi tạo lịch sử) + mọi ngày đúng thứ sau anchor.
 */
export function generateSlotKeys(rule: FrequencyRule, from: string, to: string): string[] {
  if (rule.type === "MANUAL") return [];
  const out: string[] = [];
  if (rule.type === "EVERY_N_DAYS") {
    const n = Math.max(1, rule.n || 1);
    const anchor = rule.anchor ?? from;
    let k = Math.max(0, Math.ceil(diffDaysKey(from, anchor) / n));
    for (let d = addDaysKey(anchor, k * n); d <= to; d = addDaysKey(anchor, ++k * n)) {
      if (d >= from) out.push(d);
    }
    return out;
  }
  const set = new Set(rule.weekdays);
  if (set.size === 0) return [];
  const start = rule.anchor && rule.anchor > from ? rule.anchor : from;
  for (let d = start; d <= to; d = addDaysKey(d, 1)) {
    if (rule.anchor && d === rule.anchor) out.push(d);
    else if (set.has(weekdayOfKey(d))) out.push(d);
  }
  return out;
}

export type SlotForMatch = { id: string; dayKey: string; scheduledAt: Date; skipped: boolean };
export type VideoForMatch = { id: string; publishedAt: Date; dayKey: string };
export type MatchResult = { slotId: string; videoId: string | null; verification: "PENDING" | "ON_TIME" | "LATE" | "UNVERIFIED" | "MISSED" };

/**
 * Đối chiếu slot với video thực tế đã đồng bộ từ YouTube.
 * - Video đăng cùng ngày lịch với slot (theo timezone kênh) => ON_TIME
 * - Video đăng sau ngày slot nhưng trước ngày slot kế tiếp => LATE
 * - Slot quá hạn, kênh chưa từng đồng bộ hoặc dữ liệu đồng bộ cũ hơn slot => UNVERIFIED
 * - Slot quá hạn, đã đồng bộ sau thời điểm slot mà không có video => MISSED
 * - Slot tương lai => PENDING
 */
export function matchSlots(
  slots: SlotForMatch[],
  videos: VideoForMatch[],
  opts: { now: Date; lastSyncAt: Date | null; todayKey: string },
): MatchResult[] {
  const sorted = [...slots].filter((s) => !s.skipped).sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  const vids = [...videos].sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
  const used = new Set<string>();
  const res: MatchResult[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const nextDay = sorted[i + 1]?.dayKey ?? "9999-12-31";
    const v = vids.find((v) => !used.has(v.id) && v.dayKey >= s.dayKey && v.dayKey < nextDay);
    if (v) {
      used.add(v.id);
      res.push({ slotId: s.id, videoId: v.id, verification: v.dayKey === s.dayKey ? "ON_TIME" : "LATE" });
      continue;
    }
    if (s.dayKey > opts.todayKey || (s.dayKey === opts.todayKey && s.scheduledAt > opts.now)) {
      res.push({ slotId: s.id, videoId: null, verification: "PENDING" });
    } else if (!opts.lastSyncAt || opts.lastSyncAt < s.scheduledAt) {
      res.push({ slotId: s.id, videoId: null, verification: "UNVERIFIED" });
    } else if (s.dayKey === opts.todayKey) {
      // hôm nay đã qua giờ đăng nhưng vẫn còn trong ngày: chưa kết luận trễ
      res.push({ slotId: s.id, videoId: null, verification: "UNVERIFIED" });
    } else {
      res.push({ slotId: s.id, videoId: null, verification: "MISSED" });
    }
  }
  return res;
}

export const VERIFICATION_LABEL: Record<string, string> = {
  PENDING: "Đã lên lịch",
  ON_TIME: "Đúng hạn",
  LATE: "Trễ hạn",
  UNVERIFIED: "Chưa xác minh",
  MISSED: "Không thấy video",
};
