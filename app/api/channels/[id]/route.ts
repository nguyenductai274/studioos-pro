import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, assertChannelAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { channelSchema } from "@/lib/channel-schema";
import { audit } from "@/lib/audit";
import { generateSchedule } from "@/lib/schedule";
import { getSettings } from "@/lib/settings";

type P = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: NextRequest, { params }: P) => {
  const ctx = await requireApi("channels.manage");
  const { id } = await params;
  const ch = await assertChannelAccess(ctx, id);
  const body = await req.json();
  const data = channelSchema.partial().parse(body);
  if (data.youtubeChannelId && data.youtubeChannelId !== ch.youtubeChannelId) {
    const dup = await prisma.channel.findUnique({ where: { youtubeChannelId: data.youtubeChannelId } });
    if (dup) throw new HttpError(409, "Channel ID đã tồn tại");
  }
  const musicIds = z.array(z.string()).optional().parse(body.musicLibraryIds);
  const assignees = z.array(z.string()).optional().parse(body.assigneeIds);
  await prisma.channel.update({ where: { id }, data: { ...data, config: data.config ?? undefined } });
  if (musicIds) {
    await prisma.channelMusicLibrary.deleteMany({ where: { channelId: id } });
    if (musicIds.length) await prisma.channelMusicLibrary.createMany({ data: musicIds.map((m) => ({ channelId: id, musicLibraryId: m })) });
  }
  if (assignees && ctx.can("users.manage")) {
    await prisma.channelAssignment.deleteMany({ where: { channelId: id } });
    if (assignees.length) await prisma.channelAssignment.createMany({ data: assignees.map((u) => ({ channelId: id, userId: u })) });
  }
  const schedChanged = ["frequencyType", "frequencyEveryN", "frequencyWeekdays", "publishTime", "timezone", "startPostingDate"].some((k) => k in data);
  let sched = "";
  if (schedChanged) {
    const s = await getSettings(ctx.workspace.id);
    const r = await generateSchedule(id, s.scheduleHorizonDays);
    sched = ` · Lịch: +${r.created}, cập nhật ${r.updated}, xóa ${r.removed} (giữ nguyên slot chỉnh tay)`;
  }
  await audit(ctx, "channel.update", "Channel", id, { fields: Object.keys(data) });
  return NextResponse.json({ message: "Đã lưu kênh" + sched });
});

export const DELETE = handler(async (_req: NextRequest, { params }: P) => {
  const ctx = await requireApi("channels.manage");
  const { id } = await params;
  const ch = await assertChannelAccess(ctx, id);
  if (!ctx.can("settings.manage")) throw new HttpError(403, "Chỉ Super Admin được xóa hẳn kênh — hãy dùng Lưu trữ");
  await prisma.channel.delete({ where: { id } });
  await audit(ctx, "channel.delete", "Channel", id, { name: ch.name, youtubeChannelId: ch.youtubeChannelId });
  return NextResponse.json({ message: "Đã xóa kênh và dữ liệu liên quan" });
});
