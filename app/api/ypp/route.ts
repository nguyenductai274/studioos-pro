import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, requireApi, assertChannelAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

const n = z.union([z.literal("").transform(() => null), z.null(), z.coerce.number().min(0)]).optional();

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("channels.manage");
  const b = z.object({ channelId: z.string(), subscribers: n, publicWatchHours: n, shortsViews90d: n, publicUploads90d: n, eligibility: z.string().optional().nullable(), reviewStatus: z.string().optional().nullable(), note: z.string().max(2000).optional().nullable() }).parse(await req.json());
  await assertChannelAccess(ctx, b.channelId);
  const e = await prisma.yppEntry.create({ data: { ...b, subscribers: b.subscribers === null || b.subscribers === undefined ? null : Math.round(b.subscribers), shortsViews90d: b.shortsViews90d == null ? null : Math.round(b.shortsViews90d), publicUploads90d: b.publicUploads90d == null ? null : Math.round(b.publicUploads90d), source: "MANUAL_EARN_TAB" } });
  if (b.reviewStatus === "MONETIZED") {
    await prisma.channel.update({ where: { id: b.channelId }, data: { monetizationStatus: "MONETIZED" } });
    await prisma.channelMilestone.upsert({ where: { channelId_key: { channelId: b.channelId, key: "MONETIZED" } }, create: { channelId: b.channelId, key: "MONETIZED", reachedAt: new Date(), source: "Nhập tay" }, update: {} });
  } else if (b.reviewStatus && ["IN_REVIEW", "ELIGIBLE", "REJECTED", "NOT_ELIGIBLE"].includes(b.reviewStatus)) {
    await prisma.channel.update({ where: { id: b.channelId }, data: { monetizationStatus: b.reviewStatus as "IN_REVIEW" } });
  }
  await audit(ctx, "ypp.entry", "Channel", b.channelId, b);
  return NextResponse.json({ id: e.id, message: "Đã ghi nhận số liệu tab Kiếm tiền" });
});
