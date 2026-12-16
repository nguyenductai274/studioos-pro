import { prisma } from "./db";
import { HttpError, assertChannelAccess, type Ctx } from "./auth";

export async function loadProject(ctx: Ctx, id: string) {
  const p = await prisma.videoProject.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!p) throw new HttpError(404, "Không tìm thấy dự án");
  if (p.channelId) await assertChannelAccess(ctx, p.channelId);
  return p;
}

