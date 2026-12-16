import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { restoreWorkspace } from "@/lib/backup";
import { audit } from "@/lib/audit";

export const maxDuration = 300;

// Khôi phục gộp từ file backup (chỉ chèn bản ghi thiếu). ?dryRun=1 để xem trước.
export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("settings.manage");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo chỉ đọc");
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 200 * 1024 * 1024) throw new HttpError(413, "File quá lớn (>200MB)");
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  let body: unknown;
  try { body = await req.json(); } catch { throw new HttpError(400, "File không phải JSON hợp lệ"); }
  try {
    const r = await restoreWorkspace(ctx.workspace.id, body, dryRun);
    const inserted = Object.values(r).reduce((s, x) => s + x.inserted, 0);
    const total = Object.values(r).reduce((s, x) => s + x.inFile, 0);
    if (!dryRun) await audit(ctx, "backup.restore", "Workspace", ctx.workspace.id, { inserted }, await clientIp());
    return NextResponse.json({ result: r, message: dryRun ? `Kiểm tra OK: file có ${total} bản ghi hợp lệ` : `Đã khôi phục ${inserted} bản ghi còn thiếu (giữ nguyên ${total - inserted} bản ghi đã tồn tại)` });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, (e as Error).message.slice(0, 300));
  }
});
