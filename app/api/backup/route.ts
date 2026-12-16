import { NextResponse } from "next/server";
import { handler, requireApi, clientIp } from "@/lib/auth";
import { exportWorkspace } from "@/lib/backup";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/auth";

// Tải backup JSON của workspace hiện tại (không gồm token OAuth).
export const GET = handler(async () => {
  const ctx = await requireApi("settings.manage");
  if (!rateLimit(`bk:${ctx.user.id}`, 10, 60 * 60_000)) throw new HttpError(429, "Quá nhiều lần tải backup");
  const data = await exportWorkspace(ctx.workspace.id);
  await audit(ctx, "backup.download", "Workspace", ctx.workspace.id, undefined, await clientIp());
  return new NextResponse(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="studioos-${data.workspace.slug}-${data.createdAt.slice(0, 10)}.json"`, "Cache-Control": "no-store" } });
});
