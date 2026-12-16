import type { Channel } from "@prisma/client";
import { prisma } from "./db";
import { generateSlotKeys, matchSlots, type FrequencyRule } from "./schedule-core";
import { addDaysKey, dateKey, localDateKey, todayKey, zonedToUtc } from "./time";
import { getSettings } from "./settings";

export function ruleOf(ch: Channel): FrequencyRule {
  const anchor = ch.startPostingDate ? dateKey(ch.startPostingDate) : null;
  if (ch.frequencyType === "EVERY_N_DAYS") return { type: "EVERY_N_DAYS", n: ch.frequencyEveryN ?? 2, anchor };
  if (ch.frequencyType === "WEEKDAYS") return { type: "WEEKDAYS", weekdays: ch.frequencyWeekdays, anchor };
  return { type: "MANUAL" };
}

/**
 * Tạo/cập nhật slot từ ngày bắt đầu đăng tới hôm nay + horizon.
 * Không ghi đè slot đã chỉnh tay (isManual) hoặc đã bỏ qua (SKIPPED). Slot thừa (đổi tần suất) chưa liên kết sẽ bị xóa nếu còn trong tương lai.
 */
export async function generateSchedule(channelId: string, horizonDays: number) {
  const ch = await prisma.channel.findUniqueOrThrow({ where: { id: channelId } });
  const settings = await getSettings(ch.workspaceId);
  const time = ch.publishTime ?? settings.defaultPublishTime;
  const today = todayKey(ch.timezone);
  const from = ch.startPostingDate ? dateKey(ch.startPostingDate) : today;
  const to = addDaysKey(today, horizonDays);
  const keys = generateSlotKeys(ruleOf(ch), from, to);
  const existing = await prisma.scheduleSlot.findMany({ where: { channelId } });
  const byKey = new Map(existing.map((s) => [s.slotKey, s]));
  let created = 0, updated = 0, removed = 0;
  for (const k of keys) {
    const at = zonedToUtc(k, time, ch.timezone);
    const ex = byKey.get(k);
    if (!ex) {
      await prisma.scheduleSlot.create({ data: { channelId, slotKey: k, scheduledAt: at } });
      created++;
    } else if (!ex.isManual && ex.scheduledAt.getTime() !== at.getTime()) {
      await prisma.scheduleSlot.update({ where: { id: ex.id }, data: { scheduledAt: at } });
      updated++;
    }
  }
  const keySet = new Set(keys);
  const stale = existing.filter((s) => !keySet.has(s.slotKey) && !s.isManual && !s.videoProjectId && !s.matchedVideoId && s.slotKey > today && !s.slotKey.startsWith("m-"));
  if (stale.length) {
    await prisma.scheduleSlot.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
    removed = stale.length;
  }
  await verifySchedule(channelId);
  return { created, updated, removed, total: keys.length };
}

export async function verifySchedule(channelId: string) {
  const ch = await prisma.channel.findUniqueOrThrow({ where: { id: channelId } });
  const countShorts = Boolean((ch.config as Record<string, unknown> | null)?.scheduleCountsShorts);
  const slots = await prisma.scheduleSlot.findMany({ where: { channelId } });
  const videos = await prisma.video.findMany({
    where: { channelId, publishedAt: { not: null }, ...(countShorts ? {} : { NOT: { isShort: true } }) },
  });
  const res = matchSlots(
    slots.map((s) => ({ id: s.id, dayKey: localDateKey(s.scheduledAt, ch.timezone), scheduledAt: s.scheduledAt, skipped: s.status === "SKIPPED" })),
    videos.map((v) => ({ id: v.id, publishedAt: v.publishedAt!, dayKey: localDateKey(v.publishedAt!, ch.timezone) })),
    { now: new Date(), lastSyncAt: ch.statsSyncedAt, todayKey: todayKey(ch.timezone) },
  );
  for (const r of res) {
    const s = slots.find((x) => x.id === r.slotId)!;
    if (s.verification !== r.verification || s.matchedVideoId !== r.videoId) {
      await prisma.scheduleSlot.update({ where: { id: s.id }, data: { verification: r.verification, matchedVideoId: r.videoId } });
    }
  }
  return res.length;
}

export async function generateAll(workspaceId: string, horizonDays?: number) {
  const s = await getSettings(workspaceId);
  const chans = await prisma.channel.findMany({ where: { workspaceId, status: { not: "ARCHIVED" } } });
  const out: Record<string, unknown> = {};
  for (const c of chans) out[c.name] = await generateSchedule(c.id, horizonDays ?? s.scheduleHorizonDays);
  return out;
}
