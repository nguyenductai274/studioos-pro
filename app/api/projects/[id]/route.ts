import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi, assertChannelAccess } from "@/lib/auth";
import { loadProject } from "@/lib/project-access";
import { prisma } from "@/lib/db";
import { projectSchema } from "@/lib/project-schema";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/settings";

type P = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: NextRequest, { params }: P) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  const old = await loadProject(ctx, id);
  const data = projectSchema.partial().parse(await req.json());
  if (data.channelId) await assertChannelAccess(ctx, data.channelId);
  // Checklist: ghi người & thời điểm tick
  if (data.checklist) {
    const prev = (old.checklist ?? {}) as Record<string, { done: boolean }>;
    for (const [k, v] of Object.entries(data.checklist)) if (v.done && !prev[k]?.done) data.checklist[k] = { ...v, by: ctx.user.name, at: new Date().toISOString() };
    if (data.checklist.approved?.done && (await getSettings(ctx.workspace.id)).approval.requireApprovalForMetadata && !["SUPER_ADMIN", "MANAGER", "REVIEWER"].includes(ctx.role)) throw new HttpError(403, "Chỉ Manager/Reviewer được phê duyệt");
  }
  if (data.outputs) data.outputs = { ...((old.outputs ?? {}) as Record<string, string>), ...data.outputs };
  await prisma.videoProject.update({ where: { id }, data });
  await audit(ctx, "project.update", "VideoProject", id, { fields: Object.keys(data), stage: data.stage });
  return NextResponse.json({ message: "Đã lưu" });
});

export const DELETE = handler(async (_req: NextRequest, { params }: P) => {
  const ctx = await requireApi("content.edit");
  const { id } = await params;
  await loadProject(ctx, id);
  await prisma.videoProject.delete({ where: { id } });
  await audit(ctx, "project.delete", "VideoProject", id);
  return NextResponse.json({ message: "Đã xóa dự án" });
});
