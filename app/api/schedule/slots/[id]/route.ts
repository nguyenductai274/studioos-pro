import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, assertChannelAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { zonedToUtc } from "@/lib/time";
import { verifySchedule } from "@/lib/schedule";
import { audit } from "@/lib/audit";

type P = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: NextRequest, { params }: P) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  const slot = await prisma.scheduleSlot.findUnique({ where: { id } });
  if (!slot) throw new HttpError(404, "Không tìm thấy slot");
  await assertChannelAccess(ctx, slot.channelId);
  const b = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    tz: z.string().optional(),
    status: z.enum(["PLANNED", "DONE", "SKIPPED"]).optional(),
    videoProjectId: z.string().nullable().optional(),
    note: z.string().max(2000).nullable().optional(),
  }).parse(await req.json());
  const data: Record<string, unknown> = {};
  if (b.date && b.time && b.tz) {
    data.scheduledAt = zonedToUtc(b.date, b.time, b.tz);
    data.isManual = true; // đánh dấu chỉnh tay => generator không ghi đè
  }
  if (b.status) data.status = b.status;
  if (b.videoProjectId !== undefined) {
    if (b.videoProjectId) {
      const p = await prisma.videoProject.findFirst({ where: { id: b.videoProjectId, workspaceId: ctx.workspace.id } });
      if (!p) throw new HttpError(404, "Dự án không tồn tại");
      if (p.channelId) await assertChannelAccess(ctx, p.channelId);
      if (data.scheduledAt || slot.scheduledAt) await prisma.videoProject.update({ where: { id: p.id }, data: { plannedPublishAt: (data.scheduledAt as Date) ?? slot.scheduledAt, channelId: p.channelId ?? slot.channelId } });
    }
    data.videoProjectId = b.videoProjectId;
  }
  if (b.note !== undefined) data.note = b.note;
  await prisma.scheduleSlot.update({ where: { id }, data });
  if (slot.videoProjectId && data.scheduledAt) await prisma.videoProject.update({ where: { id: slot.videoProjectId }, data: { plannedPublishAt: data.scheduledAt as Date } });
  await verifySchedule(slot.channelId);
  await audit(ctx, "slot.update", "ScheduleSlot", id, b);
  return NextResponse.json({ message: data.scheduledAt ? "Đã dời lịch (đánh dấu chỉnh tay)" : "Đã cập nhật slot" });
});

export const DELETE = handler(async (_req: NextRequest, { params }: P) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  const slot = await prisma.scheduleSlot.findUnique({ where: { id } });
  if (!slot) throw new HttpError(404, "Không tìm thấy slot");
  await assertChannelAccess(ctx, slot.channelId);
  // Slot sinh tự động: chuyển SKIPPED để generator không tạo lại. Slot thủ công: xóa.
  if (slot.slotKey.startsWith("m-")) await prisma.scheduleSlot.delete({ where: { id } });
  else await prisma.scheduleSlot.update({ where: { id }, data: { status: "SKIPPED" } });
  await audit(ctx, "slot.delete", "ScheduleSlot", id);
  return NextResponse.json({ message: slot.slotKey.startsWith("m-") ? "Đã xóa slot" : "Đã bỏ qua slot (không tạo lại)" });
});
