import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels, stageIndex } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { addDaysKey, keyToDate, localDateKey, todayKey, TIMEZONES, fmt } from "@/lib/time";
import { PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { ScheduleCalendar, type SlotDTO } from "@/components/ScheduleCalendar";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const settings = await getSettings(ctx.workspace.id);
  const tz = TIMEZONES.some((t) => t.id === sp.tz) ? sp.tz! : settings.displayTimezone;
  const view = (["month", "week", "day", "list", "channel", "assignee"].includes(sp.view ?? "") ? sp.view : "month") as string;
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : todayKey(tz);
  const channels = await loadChannels(ctx);
  const ids = channels.filter((c) => !sp.channel || c.id === sp.channel).map((c) => c.id);
  const from = addDaysKey(anchor.slice(0, 8) + "01", -7);
  const to = addDaysKey(anchor.slice(0, 8) + "01", 45);
  const [slots, projects, users] = await Promise.all([
    prisma.scheduleSlot.findMany({
      where: { channelId: { in: ids }, scheduledAt: { gte: keyToDate(view === "list" ? addDaysKey(anchor, -60) : from), lte: keyToDate(view === "list" ? addDaysKey(anchor, 60) : to) } },
      include: { videoProject: { select: { id: true, title: true, stage: true, thumbnailUrl: true, deadline: true, assigneeId: true } }, matchedVideo: { select: { title: true, publishedAt: true, youtubeVideoId: true } } },
      orderBy: { scheduledAt: "asc" },
    }),
    prisma.videoProject.findMany({ where: { workspaceId: ctx.workspace.id, isTemplate: false, stage: { notIn: ["PUBLISHED", "ANALYZE"] } }, select: { id: true, title: true, channelId: true }, orderBy: { updatedAt: "desc" } }),
    prisma.user.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true } }),
  ]);
  const now = Date.now();
  const dto: SlotDTO[] = slots
    .filter((s) => !sp.assignee || s.videoProject?.assigneeId === sp.assignee)
    .map((s) => {
      const ch = channels.find((c) => c.id === s.channelId)!;
      const warnings: string[] = [];
      const dayK = localDateKey(s.scheduledAt, ch.raw.timezone);
      if (slots.some((o) => o.id !== s.id && o.channelId === s.channelId && o.status !== "SKIPPED" && localDateKey(o.scheduledAt, ch.raw.timezone) === dayK)) warnings.push("Trùng lịch cùng ngày");
      const soon = s.scheduledAt.getTime() - now < 48 * 3600000 && s.scheduledAt.getTime() > now;
      if (s.status === "PLANNED" && s.scheduledAt.getTime() > now) {
        if (!s.videoProject && soon) warnings.push("Chưa gắn video (< 48h)");
        if (s.videoProject && stageIndex(s.videoProject.stage) < stageIndex("REVIEW") && soon) warnings.push("Video chưa hoàn thành");
        if (s.videoProject && !s.videoProject.thumbnailUrl) warnings.push("Thiếu thumbnail");
        if (s.videoProject?.deadline && s.videoProject.deadline.getTime() < now) warnings.push("Trễ deadline sản xuất");
      }
      return {
        id: s.id,
        channelId: s.channelId,
        code: ch.code,
        color: ch.color,
        channelName: ch.displayName,
        at: s.scheduledAt.toISOString(),
        localDate: localDateKey(s.scheduledAt, tz),
        localTime: fmt(s.scheduledAt, tz, "HH:mm"),
        channelTz: ch.raw.timezone,
        channelLocal: fmt(s.scheduledAt, ch.raw.timezone, "dd/MM HH:mm"),
        status: s.status,
        verification: s.verification,
        isManual: s.isManual,
        project: s.videoProject ? { id: s.videoProject.id, title: s.videoProject.title, stage: s.videoProject.stage } : null,
        assigneeId: s.videoProject?.assigneeId ?? null,
        matched: s.matchedVideo ? { title: ctx.stealth ? "Video ẩn danh" : s.matchedVideo.title, at: s.matchedVideo.publishedAt?.toISOString() ?? null } : null,
        note: s.note,
        warnings,
      };
    });

  return (
    <div>
      <PageHeader title="Lịch đăng video" subtitle={`Lưu UTC, hiển thị theo ${TIMEZONES.find((t) => t.id === tz)?.label} (có DST). Không mặc định video quá khứ đã xuất bản — trạng thái đối chiếu với dữ liệu YouTube.`}>
        {ctx.can("channels.manage") && [30, 60, 90].map((h) => <ActionButton key={h} url="/api/schedule/generate" body={{ horizon: h }} kind={h === settings.scheduleHorizonDays ? "primary" : "ghost"}>Tạo lịch {h} ngày</ActionButton>)}
      </PageHeader>
      <ScheduleCalendar
        slots={dto}
        tz={tz}
        view={view}
        anchor={anchor}
        today={todayKey(tz)}
        channels={channels.map((c) => ({ id: c.id, name: c.displayName, code: c.code, color: c.color, tz: c.raw.timezone, publishTime: c.raw.publishTime ?? settings.defaultPublishTime }))}
        projects={projects}
        users={users.map((u) => ({ id: u.id, name: ctx.stealth ? "••••" : u.name }))}
        filters={{ channel: sp.channel ?? "", assignee: sp.assignee ?? "", v: sp.v ?? "" }}
        canEdit={ctx.can("content.edit")}
      />
    </div>
  );
}
