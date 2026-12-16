import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { audit } from "@/lib/audit";

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi();
  const { workspaceId } = z.object({ workspaceId: z.string() }).parse(await req.json());
  const ws = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  if (!ws) throw new HttpError(404, "Workspace không tồn tại");
  const allowed = ws.id === ctx.user.workspaceId || (ws.isDemo && ctx.can("channels.manage"));
  if (!allowed) throw new HttpError(403, "Không có quyền");
  await audit(ctx, "workspace.switch", "Workspace", ws.id);
  const res = NextResponse.json({ message: `Đã chuyển sang ${ws.name}` });
  res.cookies.set(SESSION_COOKIE, await signSession({ uid: ctx.user.id, ws: ws.id }), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
});
