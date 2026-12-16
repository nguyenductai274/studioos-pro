import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  const asTemplate = req.nextUrl.searchParams.get("template") === "1";
  const p = await prisma.videoProject.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!p) throw new HttpError(404, "Không tìm thấy");
  const { id: _i, createdAt: _c, updatedAt: _u, youtubeVideoId: _y, plannedPublishAt: _p, ...rest } = p;
  const copy = await prisma.videoProject.create({
    data: { ...rest, outputs: rest.outputs ?? undefined, checklist: undefined, title: asTemplate ? `[Template] ${p.title}` : p.isTemplate ? p.title.replace(/^\[Template\]\s*/, "") : `${p.title} (bản sao)`, isTemplate: asTemplate, stage: "IDEA" },
  });
  await audit(ctx, "project.duplicate", "VideoProject", copy.id, { from: id });
  return NextResponse.json({ id: copy.id, message: asTemplate ? "Đã lưu thành template" : "Đã sao chép dự án" });
});
