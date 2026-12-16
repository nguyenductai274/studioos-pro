import type { Channel, ChannelMilestone } from "@prisma/client";
import { dateKey } from "./time";

export const MILESTONE_LABEL: Record<string, string> = {
  FIRST_VIDEO: "Video đầu tiên",
  SUBS_100: "100 subscribers",
  SUBS_500: "500 subscribers",
  SUBS_1000: "1.000 subscribers",
  MONETIZED: "Bật kiếm tiền",
};

/** Mốc tính đồng hồ dự án: video đầu tiên thực tế (API) > ngày bắt đầu đăng (kế hoạch, 00:00 giờ VN) */
export function lifecycleAnchor(ch: Channel & { milestones: ChannelMilestone[] }) {
  const first = ch.milestones.find((m) => m.key === "FIRST_VIDEO");
  if (first) return { at: first.reachedAt, source: "Video đầu tiên (YouTube API)" };
  if (ch.startPostingDate) return { at: new Date(dateKey(ch.startPostingDate) + "T00:00:00+07:00"), source: "Ngày bắt đầu đăng (kế hoạch — chưa xác minh video)" };
  return null;
}

export function lifecycleTimeline(ch: Channel & { milestones: ChannelMilestone[] }, now = new Date()) {
  const a = lifecycleAnchor(ch);
  const elapsedDays = a ? (now.getTime() - a.at.getTime()) / 86400000 : null;
  const checkpoints = [1, 7, 30, 60, 90].map((d) => ({ key: `D${d}`, label: d === 1 ? "24 giờ đầu" : `${d} ngày`, days: d, reached: elapsedDays !== null && elapsedDays >= d, at: a ? new Date(a.at.getTime() + d * 86400000) : null }));
  const milestones = ["FIRST_VIDEO", "SUBS_100", "SUBS_500", "SUBS_1000", "MONETIZED"].map((k) => {
    const m = ch.milestones.find((x) => x.key === k);
    return { key: k, label: MILESTONE_LABEL[k], reached: Boolean(m), at: m?.reachedAt ?? null, source: m?.source ?? null };
  });
  return { anchor: a, elapsedDays, checkpoints, milestones, pct90: elapsedDays === null ? 0 : Math.min(100, Math.max(0, (elapsedDays / 90) * 100)) };
}
