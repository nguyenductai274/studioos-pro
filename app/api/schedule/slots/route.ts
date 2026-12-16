import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { randomUUID } from "crypto";
import { handler, requireApi, assertChannelAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { zonedToUtc } from "@/lib/time";
import { audit } from "@/lib/audit";

/** Tạo slot thủ công (ngoài tần suất) */
export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("content.edit");
  const b = z.object({ channelId: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/), tz: z.string(), videoProjectId: z.string().optional().nullable(), note: z.string().optional() }).parse(await req.json());
  await assertChannelAccess(ctx, b.channelId);
  const s = await prisma.scheduleSlot.create({ data: { channelId: b.channelId, slotKey: "m-" + randomUUID(), scheduledAt: zonedToUtc(b.date, b.time, b.tz), isManual: true, videoProjectId: b.videoProjectId || null, note: b.note } });
  await audit(ctx, "slot.create", "ScheduleSlot", s.id);
  return NextResponse.json({ id: s.id, message: "Đã thêm slot" });
});
