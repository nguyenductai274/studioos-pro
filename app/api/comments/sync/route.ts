import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, assertChannelAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { syncComments } from "@/lib/sync";
import { rateLimit } from "@/lib/ratelimit";

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("comments.reply");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo không gọi YouTube API");
  if (!rateLimit(`csync:${ctx.workspace.id}`, 10, 10 * 60_000)) throw new HttpError(429, "Đồng bộ bình luận quá nhiều lần, thử lại sau 10 phút");
  const { channelId } = z.object({ channelId: z.string().optional() }).parse(await req.json().catch(() => ({})));
  if (channelId) await assertChannelAccess(ctx, channelId);
  const chans = await prisma.channel.findMany({ where: { workspaceId: ctx.workspace.id, status: { not: "ARCHIVED" }, ...(channelId ? { id: channelId } : ctx.channelScope ? { id: { in: ctx.channelScope } } : {}) }, select: { id: true, code: true } });
  const results: string[] = [];
  let ok = 0;
  for (const c of chans) {
    try { const r = await syncComments(c.id); ok++; results.push(`#${c.code}: ${r.count} bình luận`); } catch (e) { results.push(`#${c.code}: lỗi — ${(e as Error).message}`); }
  }
  return NextResponse.json({ message: `Đồng bộ bình luận: ${ok}/${chans.length} kênh thành công. ${results.join(" · ")}`.slice(0, 600) });
});
