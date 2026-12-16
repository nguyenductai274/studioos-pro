import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { syncCompetitor } from "@/lib/sync";
import { rateLimit } from "@/lib/ratelimit";

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("content.edit");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo không gọi YouTube API");
  if (!rateLimit(`comp:${ctx.workspace.id}`, 20, 10 * 60_000)) throw new HttpError(429, "Đồng bộ quá nhiều lần, thử lại sau");
  const { id } = z.object({ id: z.string().optional() }).parse(await req.json().catch(() => ({})));
  const list = await prisma.competitor.findMany({ where: { workspaceId: ctx.workspace.id, ...(id ? { id } : {}) }, select: { id: true, name: true } });
  if (id && !list.length) throw new HttpError(404, "Không tìm thấy đối thủ");
  const errs: string[] = [];
  for (const c of list) {
    try { await syncCompetitor(c.id); } catch (e) { errs.push(`${c.name}: ${(e as Error).message}`); }
  }
  if (errs.length === list.length && list.length) throw new HttpError(502, errs.join(" · ").slice(0, 500));
  return NextResponse.json({ message: `Đã đồng bộ ${list.length - errs.length}/${list.length}${errs.length ? ` · Lỗi: ${errs.join(" · ")}` : ""}`.slice(0, 600) });
});
