import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, assertChannelAccess } from "@/lib/auth";
import { syncAnalytics, syncChannel, syncWorkspace } from "@/lib/sync";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { generateSchedule } from "@/lib/schedule";

export const maxDuration = 300;

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("channels.manage");
  if (ctx.workspace.isDemo) throw new HttpError(400, "Demo Mode: dữ liệu giả lập, không đồng bộ YouTube");
  if (!rateLimit("sync:" + ctx.workspace.id, 6, 60_000)) throw new HttpError(429, "Đồng bộ quá nhiều lần, đợi 1 phút");
  const body = z.object({ channelId: z.string().optional() }).parse(await req.json().catch(() => ({})));
  if (body.channelId) {
    await assertChannelAccess(ctx, body.channelId);
    const r = await syncChannel(body.channelId);
    const a = await syncAnalytics(body.channelId).catch((e) => ({ ok: false, reason: (e as Error).message }));
    await audit(ctx, "sync.channel", "Channel", body.channelId, { r, a });
    return NextResponse.json({ message: `Đã đồng bộ: subs=${r.subs ?? "ẩn"}, views=${r.views}, ${r.videosSynced} video. Analytics: ${a.ok ? "OK" : "reason" in a ? a.reason : ""}` });
  }
  const results = await syncWorkspace(ctx.workspace.id);
  // cập nhật lịch sau khi có dữ liệu video
  const s = await getSettings(ctx.workspace.id);
  for (const c of await prisma.channel.findMany({ where: { workspaceId: ctx.workspace.id, status: { not: "ARCHIVED" } } })) await generateSchedule(c.id, s.scheduleHorizonDays);
  await audit(ctx, "sync.workspace", "Workspace", ctx.workspace.id, results);
  const ok = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  return NextResponse.json({ results, message: `Đồng bộ ${ok}/${results.length} kênh.${failed.length ? "\nLỗi: " + failed.map((f) => `${f.channel}: ${f.message}`).join("\n") : ""}` }, { status: ok === 0 && failed.length ? 502 : 200 });
});
