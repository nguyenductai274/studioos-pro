import { NextResponse, type NextRequest } from "next/server";
import { handler, requireApi, assertChannelAccess, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectSchema } from "@/lib/project-schema";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: NextRequest) => {
  const ctx = await requireApi();
  const ids = (await prisma.channel.findMany({ where: channelWhere(ctx), select: { id: true } })).map((c) => c.id);
  const tpl = req.nextUrl.searchParams.get("templates") === "1";
  const rows = await prisma.videoProject.findMany({ where: { workspaceId: ctx.workspace.id, isTemplate: tpl, OR: [{ channelId: { in: ids } }, { channelId: null }] }, orderBy: [{ sortIndex: "asc" }, { updatedAt: "desc" }] });
  return NextResponse.json({ rows });
});

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("content.edit");
  const data = projectSchema.parse(await req.json());
  if (data.channelId) await assertChannelAccess(ctx, data.channelId);
  const p = await prisma.videoProject.create({ data: { ...data, workspaceId: ctx.workspace.id } });
  await audit(ctx, "project.create", "VideoProject", p.id);
  return NextResponse.json({ id: p.id, message: "Đã tạo dự án" });
});
