import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import cron from "node-cron";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

export const PATCH = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await requireApi("automation.manage");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo chỉ đọc");
  const a = await prisma.automation.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!a) throw new HttpError(404, "Không tìm thấy");
  const b = z.object({ enabled: z.boolean().optional(), cron: z.string().trim().max(100).optional(), maxRetries: z.coerce.number().int().min(0).max(5).optional(), condition: z.string().max(500).optional().nullable(), config: z.record(z.unknown()).optional() }).parse(await req.json());
  if (b.cron && !cron.validate(b.cron)) throw new HttpError(400, "Biểu thức cron không hợp lệ (5 trường: phút giờ ngày tháng thứ)");
  await prisma.automation.update({ where: { id }, data: { ...b, config: b.config as object | undefined } });
  await audit(ctx, "automation.update", "Automation", id, b, await clientIp());
  return NextResponse.json({ message: b.enabled === true ? "Đã bật — worker sẽ nạp trong ≤1 phút" : b.enabled === false ? "Đã tắt" : "Đã lưu" });
});
