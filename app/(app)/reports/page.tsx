import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { addDaysKey, todayKey } from "@/lib/time";
import { buildDailyReport, reportText } from "@/lib/report";
import { num } from "@/lib/format";
import { Badge, Card, PageHeader, SectionTitle, Stat, Table, Td, Th } from "@/components/ui";
import { ReportActions } from "@/components/ReportActions";

const sign = (n: number | null) => (n === null ? "N/A" : (n >= 0 ? "+" : "") + num(n));

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const settings = await getSettings(ctx.workspace.id);
  const today = todayKey(settings.displayTimezone);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const r = await buildDailyReport(ctx, day);
  const text = reportText(r);
  const s = r.summary;
  const [y, m, d] = day.split("-");
  return (
    <div>
      <PageHeader title={`Báo cáo công việc ngày ${d}/${m}/${y}`} subtitle={`Tổng hợp tự động từ lịch đăng, dự án, công việc và snapshot YouTube (${r.tz}). Không có số liệu nào được ước đoán.`}>
        <ReportActions text={text} day={day} />
      </PageHeader>
      <Card className="mb-4 flex flex-wrap items-center gap-2 text-xs print:hidden">
        <a className="rounded-md border border-line px-2 py-1" href={`?date=${addDaysKey(day, -1)}`}>← Hôm trước</a>
        <form className="flex items-center gap-2"><input type="date" name="date" defaultValue={day} className="rounded-md border border-line bg-panel px-2 py-1" /><button className="rounded-md border border-line px-2 py-1">Xem</button></form>
        {day !== today && <a className="rounded-md border border-line px-2 py-1" href="?">Hôm nay</a>}
        <a className="rounded-md border border-line px-2 py-1" href={`?date=${addDaysKey(day, 1)}`}>Hôm sau →</a>
      </Card>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Slot hôm nay" value={s.slotsToday} source="Lịch đăng" />
        <Stat label="Đã xác minh" value={s.slotsVerified} accent="#0aac23" source="Đối chiếu video YouTube" />
        <Stat label="Trễ / không thấy" value={s.slotsLate} accent={s.slotsLate ? "#eb6263" : undefined} source="Đối chiếu video YouTube" />
        <Stat label="Chưa xác minh" value={s.slotsUnverified} accent={s.slotsUnverified ? "#d28e05" : undefined} source="Chưa sync được" />
        <Stat label="Task hoàn thành" value={s.tasksDone} sub={`${s.tasksOverdue} quá hạn`} source="Công việc" />
        <Stat label="Tác vụ AI xong" value={s.aiTasksDone} sub={`${s.newComments} bình luận mới`} source="AI Command Center" />
      </div>
      <SectionTitle>Theo kênh</SectionTitle>
      <Table>
        <thead><tr><Th>Kênh</Th><Th className="text-right">Subs (24h)</Th><Th className="text-right">Views (24h)</Th><Th>Lịch đăng hôm nay</Th><Th>Cần kiểm tra</Th></tr></thead>
        <tbody>{r.perChannel.map((c) => (
          <tr key={c.id}><Td className="whitespace-nowrap">{c.label}</Td>
            <Td className="text-right font-mono">{c.subs === null ? "N/A" : num(c.subs)} <span className="text-muted">({sign(c.subsDelta24h)})</span></Td>
            <Td className="text-right font-mono">{c.views === null ? "N/A" : num(c.views)} <span className="text-muted">({sign(c.viewsDelta24h)})</span></Td>
            <Td className="text-xs">{c.slots.length ? c.slots.map((x, i) => <div key={i}>{x.time} <Badge tone={x.verification === "Đúng hạn" ? "green" : x.verification === "Trễ hạn" || x.verification === "Không thấy video" ? "red" : x.verification === "Chưa xác minh" ? "yellow" : "gray"}>{x.verification}</Badge> {x.project ?? <span className="text-amber-500">chưa gắn dự án</span>}</div>) : <span className="text-muted">Không có lịch</span>}</Td>
            <Td className="text-xs text-red-500">{c.issues.join(" · ")}</Td></tr>
        ))}</tbody>
      </Table>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card><div className="mb-2 text-sm font-semibold">Kênh nổi bật (views 24h)</div>{r.standout.length ? r.standout.map((c) => <div key={c.id} className="text-sm">{c.label}: <b className="font-mono">{sign(c.viewsDelta24h)}</b></div>) : <div className="text-xs text-muted">Chưa đủ snapshot để so sánh (cần ≥2 ngày đồng bộ).</div>}</Card>
        <Card><div className="mb-2 text-sm font-semibold">Cần kiểm tra</div>{r.needsCheck.length ? r.needsCheck.map((c) => <div key={c.id} className="text-xs"><b>{c.label}</b>: {c.issues.join("; ")}</div>) : <div className="text-xs text-muted">Không có.</div>}</Card>
        <Card><div className="mb-2 text-sm font-semibold">Ưu tiên ngày mai</div>{r.priorities.length ? <ul className="list-disc space-y-1 pl-4 text-xs">{r.priorities.map((p, i) => <li key={i}>{p}</li>)}</ul> : <div className="text-xs text-muted">Không có lịch/công việc.</div>}</Card>
      </div>
      <SectionTitle>Bản văn bản</SectionTitle>
      <Card><pre className="whitespace-pre-wrap font-mono text-xs">{text}</pre></Card>
    </div>
  );
}
