import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { runAutomation } from "@/lib/automations";
import { rateLimit } from "@/lib/ratelimit";

export const maxDuration = 300;

// Chạy ngay (hoặc chạy thử dry-run) một automation.
export const POST = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await requireApi("automation.manage");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo không chạy tự động hóa");
  if (!rateLimit(`auto:${ctx.user.id}`, 30, 10 * 60_000)) throw new HttpError(429, "Quá nhiều lần chạy, thử lại sau");
  const a = await prisma.automation.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!a) throw new HttpError(404, "Không tìm thấy");
  const { dryRun } = z.object({ dryRun: z.boolean().default(false) }).parse(await req.json().catch(() => ({})));
  const r = await runAutomation(id, { dryRun, trigger: `manual:${ctx.user.name}` });
  await audit(ctx, dryRun ? "automation.test" : "automation.run", "Automation", id, { ok: r.ok }, await clientIp());
  if (!r.ok) throw new HttpError(502, r.message);
  return NextResponse.json({ message: `${dryRun ? "Chạy thử" : "Đã chạy"}: ${r.message}` });
});
