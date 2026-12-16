import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { buildDailyReport, reportRows, reportText } from "@/lib/report";
import { getSettings } from "@/lib/settings";
import { todayKey } from "@/lib/time";
import { toCsv } from "@/lib/csv";
import { toXlsx, xlsxResponse } from "@/lib/excel";

export const GET = handler(async (req: NextRequest) => {
  const ctx = await requireApi();
  const sp = req.nextUrl.searchParams;
  const settings = await getSettings(ctx.workspace.id);
  const day = sp.get("date") ?? todayKey(settings.displayTimezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, "Ngày không hợp lệ");
  const r = await buildDailyReport(ctx, day);
  const fmt = sp.get("format") ?? "json";
  if (fmt === "txt") return new NextResponse(reportText(r), { headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="bao-cao-${day}.txt"` } });
  if (fmt === "csv") return new NextResponse(toCsv(reportRows(r)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bao-cao-${day}.csv"` } });
  if (fmt === "xlsx") {
    const s = r.summary;
    const buf = await toXlsx([
      { name: "Tổng quan", rows: [{ "Chỉ số": "Slot hôm nay", "Giá trị": s.slotsToday }, { "Chỉ số": "Đã xác minh", "Giá trị": s.slotsVerified }, { "Chỉ số": "Trễ/không thấy", "Giá trị": s.slotsLate }, { "Chỉ số": "Chưa xác minh", "Giá trị": s.slotsUnverified }, { "Chỉ số": "Video đăng", "Giá trị": s.videosPublished }, { "Chỉ số": "Task hoàn thành", "Giá trị": s.tasksDone }, { "Chỉ số": "Task quá hạn", "Giá trị": s.tasksOverdue }, { "Chỉ số": "Tác vụ AI xong", "Giá trị": s.aiTasksDone }, { "Chỉ số": "Bình luận mới", "Giá trị": s.newComments }] },
      { name: "Theo kênh", rows: reportRows(r) },
      { name: "Ưu tiên ngày mai", rows: r.priorities.map((p) => ({ "Ưu tiên": p })) },
      { name: "Cần kiểm tra", rows: r.needsCheck.map((c) => ({ "Kênh": c.label, "Vấn đề": c.issues.join("; ") })) },
    ]);
    return xlsxResponse(buf, `bao-cao-${day}.xlsx`);
  }
  return NextResponse.json({ report: r, text: reportText(r) });
});
