import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  const ctx = await requireApi();
  const rows = await prisma.aiTask.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 300, include: { videoProject: { select: { id: true, title: true } } } });
  return NextResponse.json({ rows });
});

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("content.edit");
  const b = z.object({ title: z.string().min(1).max(300), toolName: z.string().min(1), prompt: z.string().min(1).max(100000), input: z.string().max(100000).optional().nullable(), videoProjectId: z.string().optional().nullable(), cost: z.coerce.number().optional().nullable() }).parse(await req.json());
  const t = await prisma.aiTask.create({ data: { ...b, videoProjectId: b.videoProjectId || null, workspaceId: ctx.workspace.id, status: "QUEUED", history: [{ at: new Date().toISOString(), by: ctx.user.name, action: "create" }] } });
  await audit(ctx, "ai.task_create", "AiTask", t.id);
  return NextResponse.json({ id: t.id, message: "Đã thêm vào hàng đợi" });
});
