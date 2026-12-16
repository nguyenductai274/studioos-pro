import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

// Bật/tắt phân công 1 user ↔ 1 kênh (giới hạn phạm vi kênh của các vai trò không phải Admin/Manager).
export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("users.manage");
  const b = z.object({ userId: z.string(), channelId: z.string(), on: z.boolean() }).parse(await req.json());
  const [u, c] = await Promise.all([
    prisma.user.findFirst({ where: { id: b.userId, workspaceId: ctx.workspace.id } }),
    prisma.channel.findFirst({ where: { id: b.channelId, workspaceId: ctx.workspace.id } }),
  ]);
  if (!u || !c) throw new HttpError(404, "Không tìm thấy user/kênh");
  if (b.on) await prisma.channelAssignment.upsert({ where: { userId_channelId: { userId: u.id, channelId: c.id } }, create: { userId: u.id, channelId: c.id }, update: {} });
  else await prisma.channelAssignment.deleteMany({ where: { userId: u.id, channelId: c.id } });
  await audit(ctx, b.on ? "team.assign" : "team.unassign", "Channel", c.id, { userId: u.id }, await clientIp());
  return NextResponse.json({ message: b.on ? `Đã phân công ${u.name} → #${c.code}` : `Đã bỏ phân công ${u.name} khỏi #${c.code}` });
});
