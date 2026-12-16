import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, requireApi, assertChannelAccess } from "@/lib/auth";
import { generateAll, generateSchedule } from "@/lib/schedule";
import { getSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("channels.manage");
  const b = z.object({ channelId: z.string().optional(), horizon: z.coerce.number().refine((n) => [30, 60, 90].includes(n)).optional() }).parse(await req.json().catch(() => ({})));
  const s = await getSettings(ctx.workspace.id);
  const horizon = b.horizon ?? s.scheduleHorizonDays;
  if (b.channelId) {
    await assertChannelAccess(ctx, b.channelId);
    const r = await generateSchedule(b.channelId, horizon);
    await audit(ctx, "schedule.generate", "Channel", b.channelId, r);
    return NextResponse.json({ message: `Lịch ${horizon} ngày: tạo ${r.created}, cập nhật giờ ${r.updated}, xóa ${r.removed} slot thừa. Slot chỉnh tay được giữ nguyên.` });
  }
  const r = await generateAll(ctx.workspace.id, horizon);
  await audit(ctx, "schedule.generate_all", "Workspace", ctx.workspace.id, r);
  const created = Object.values(r).reduce((a: number, x) => a + (x as { created: number }).created, 0);
  return NextResponse.json({ message: `Đã tạo lịch ${horizon} ngày cho ${Object.keys(r).length} kênh (+${created} slot mới, không ghi đè slot chỉnh tay).` });
});
