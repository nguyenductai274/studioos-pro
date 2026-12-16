import { prisma } from "./db";
import { HttpError, assertChannelAccess, type Ctx } from "./auth";

export async function loadComment(ctx: Ctx, id: string) {
  const c = await prisma.comment.findUnique({ where: { id }, include: { channel: { select: { id: true, workspaceId: true, youtubeChannelId: true, name: true, language: true, code: true } } } });
  if (!c || c.channel.workspaceId !== ctx.workspace.id) throw new HttpError(404, "Không tìm thấy bình luận");
  await assertChannelAccess(ctx, c.channelId);
  return c;
}
