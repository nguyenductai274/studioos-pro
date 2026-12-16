import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { channelSchema } from "@/lib/channel-schema";
import { audit } from "@/lib/audit";

const PALETTE = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("channels.manage");
  const data = channelSchema.parse(await req.json());
  const dup = await prisma.channel.findUnique({ where: { youtubeChannelId: data.youtubeChannelId } });
  if (dup) throw new HttpError(409, "Channel ID đã tồn tại trong hệ thống");
  const count = await prisma.channel.count({ where: { workspaceId: ctx.workspace.id } });
  const maxOrder = await prisma.channel.aggregate({ where: { workspaceId: ctx.workspace.id }, _max: { sortOrder: true } });
  const order = (maxOrder._max.sortOrder ?? 0) + 1;
  const ch = await prisma.channel.create({
    data: {
      ...data,
      config: data.config ?? undefined,
      workspaceId: ctx.workspace.id,
      code: data.code || String(order).padStart(2, "0"),
      sortOrder: order,
      color: data.color ?? PALETTE[count % PALETTE.length],
      frequencyWeekdays: data.frequencyWeekdays ?? [],
    },
  });
  await audit(ctx, "channel.create", "Channel", ch.id);
  return NextResponse.json({ id: ch.id, message: "Đã thêm kênh" });
});
