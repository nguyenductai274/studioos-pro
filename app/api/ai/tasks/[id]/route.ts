import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";

type P = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: NextRequest, { params }: P) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  const t = await prisma.aiTask.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!t) throw new HttpError(404, "Không tìm thấy");
  const b = z.object({ output: z.string().max(200000).optional(), status: z.enum(["QUEUED", "RUNNING", "WAITING_PASTE", "DONE", "FAILED"]).optional(), prompt: z.string().max(100000).optional(), cost: z.coerce.number().optional().nullable(), durationMs: z.coerce.number().optional().nullable() }).parse(await req.json());
  const history = [...((t.history as unknown[]) ?? []), { at: new Date().toISOString(), by: ctx.user.name, action: b.output !== undefined ? "paste_output" : "update", prevOutput: b.output !== undefined && t.output ? t.output.slice(0, 2000) : undefined }];
  await prisma.aiTask.update({ where: { id }, data: { ...b, ...(b.output !== undefined && !b.status ? { status: "DONE" } : {}), history: history as object[] } });
  return NextResponse.json({ message: "Đã lưu" });
});

export const DELETE = handler(async (_req: NextRequest, { params }: P) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  await prisma.aiTask.deleteMany({ where: { id, workspaceId: ctx.workspace.id } });
  return NextResponse.json({ message: "Đã xóa" });
});
