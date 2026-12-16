import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { fmt } from "@/lib/time";
import { money, num, pct } from "@/lib/format";
import { Badge, Card, ChannelDot, PageHeader, SectionTitle, Source, Stat, Table, Td, Th } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";
import { SettingField } from "@/components/SettingField";
import { BarsChart } from "@/components/Charts";

type Cur = "USD" | "VND";
const EXPENSE_CATS = [["PRODUCTION", "Sản xuất"], ["AI", "Công cụ AI"], ["STAFF", "Nhân sự"], ["ASSETS", "Tài nguyên/stock"], ["SOFTWARE", "Phần mềm"], ["OTHER", "Khác"]];

export default async function FinancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("revenue.view");
  const sp = await searchParams;
  const cur: Cur = sp.cur === "VND" ? "VND" : "USD";
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : "";
  const settings = await getSettings(ctx.workspace.id);
  const fx = settings.fxUsdVnd;
  const conv = (amount: number, from: Cur) => (from === cur ? amount : from === "USD" ? amount * fx : amount / fx);
  const channels = await loadChannels(ctx, true);
  const ids = channels.map((c) => c.id);
  const range = month ? { gte: new Date(`${month}-01T00:00:00Z`), lt: new Date(new Date(`${month}-01T00:00:00Z`).setUTCMonth(new Date(`${month}-01T00:00:00Z`).getUTCMonth() + 1)) } : undefined;
  const chFilter = ctx.channelScope ? { OR: [{ channelId: { in: ids } }, { channelId: null }] } : {};
  const [rev, exp, projects, analytic] = await Promise.all([
    prisma.revenue.findMany({ where: { workspaceId: ctx.workspace.id, ...chFilter, ...(range ? { date: range } : {}) } }),
    prisma.expense.findMany({ where: { workspaceId: ctx.workspace.id, ...chFilter, ...(range ? { date: range } : {}) } }),
    prisma.videoProject.findMany({ where: { channelId: { in: ids }, cost: { not: null }, isTemplate: false, ...(range ? { createdAt: range } : {}) }, select: { channelId: true, cost: true, costCurrency: true } }),
    prisma.analyticsDaily.groupBy({ by: ["channelId"], where: { channelId: { in: ids }, estimatedRevenue: { not: null }, ...(range ? { date: range } : {}) }, _sum: { estimatedRevenue: true } }),
  ]);
  const hide = ctx.stealthRevenue;
  const M = (v: number | null) => (hide ? "•••" : v === null ? "N/A" : money(v, cur));

  const rows = [...channels.map((c) => ({ id: c.id as string | null, c })), { id: null, c: null }].map(({ id, c }) => {
    const received = rev.filter((r) => r.channelId === id && r.kind === "RECEIVED").reduce((s, r) => s + conv(r.amount, r.currency), 0);
    const estManual = rev.filter((r) => r.channelId === id && r.kind === "ESTIMATED").reduce((s, r) => s + conv(r.amount, r.currency), 0);
    const estApiUsd = id ? analytic.find((a) => a.channelId === id)?._sum.estimatedRevenue ?? null : null;
    const estApi = estApiUsd === null ? null : conv(estApiUsd, "USD");
    const cost = exp.filter((e) => e.channelId === id).reduce((s, e) => s + conv(e.amount, e.currency), 0) + projects.filter((p) => p.channelId === id).reduce((s, p) => s + conv(p.cost ?? 0, p.costCurrency), 0);
    const profit = received - cost;
    const roi = cost > 0 ? profit / cost : null;
    return { id, c, received, estimated: estManual + (estApi ?? 0), estApi, cost, profit, roi, any: received || estManual || estApi || cost };
  }).filter((r) => r.c || r.any);
  const tot = rows.reduce((a, r) => ({ received: a.received + r.received, estimated: a.estimated + r.estimated, cost: a.cost + r.cost }), { received: 0, estimated: 0, cost: 0 });
  const totProfit = tot.received - tot.cost;
  const chOpts = channels.map((c) => ({ id: c.id, name: c.displayName, code: c.code, color: c.color }));
  const q = (o: Record<string, string>) => "?" + new URLSearchParams({ ...(month ? { month } : {}), cur, ...o }).toString();
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); return d.toISOString().slice(0, 7); });

  return (
    <div>
      <PageHeader title="Doanh thu & Chi phí" subtitle="Lợi nhuận = Doanh thu thực nhận − Chi phí. ROI = Lợi nhuận / Chi phí (N/A khi chi phí = 0). Doanh thu ước tính tách riêng, không cộng vào lợi nhuận." />
      <Card className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link className={`rounded-md border px-2 py-1 text-xs ${!month ? "border-red-500 bg-red-600 text-white" : "border-line"}`} href={"?" + new URLSearchParams({ cur })}>Toàn thời gian</Link>
        <select className="rounded-md border border-line bg-panel px-2 py-1 text-xs" defaultValue={month} form="mf" name="month">{["", ...months].map((m) => <option key={m} value={m}>{m || "Chọn tháng…"}</option>)}</select>
        <form id="mf" className="contents"><input type="hidden" name="cur" value={cur} /><button className="rounded-md border border-line px-2 py-1 text-xs">Xem</button></form>
        <span className="mx-2 h-5 w-px bg-line" />
        {(["USD", "VND"] as Cur[]).map((c) => <Link key={c} href={q({ cur: c })} className={`rounded-md border px-2 py-1 text-xs ${cur === c ? "border-red-500 bg-red-600 text-white" : "border-line"}`}>{c}</Link>)}
        <span className="ml-auto" />
        <SettingField k="fxUsdVnd" value={fx} type="number" label="Tỷ giá 1 USD =" disabled={!ctx.can("revenue.manage") || ctx.workspace.isDemo} />
        <span className="text-[11px] text-muted">VND · nhập tay{settings.fxUpdatedAt ? ` · cập nhật ${fmt(settings.fxUpdatedAt, settings.displayTimezone)}` : " · chưa cập nhật"}</span>
      </Card>
      {hide && <Card className="mb-4 text-xs text-amber-500">Stealth Mode đang ẩn số tiền. Tắt “Ẩn doanh thu” trong chế độ ẩn danh để xem.</Card>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Doanh thu thực nhận" value={M(tot.received)} source="Nhập tay (đã nhận)" accent="#00a888" />
        <Stat label="Doanh thu ước tính" value={M(tot.estimated)} source="Analytics API + nhập tay (ước tính)" accent="#338ced" />
        <Stat label="Tổng chi phí" value={M(tot.cost)} source="Chi phí + chi phí dự án video" accent="#e76624" />
        <Stat label="Lợi nhuận" value={M(totProfit)} source="Thực nhận − Chi phí" accent={totProfit >= 0 ? "#0aac23" : "#eb6263"} />
        <Stat label="ROI" value={hide ? "•••" : tot.cost > 0 ? pct((totProfit / tot.cost) * 100) : "N/A"} source={tot.cost > 0 ? "Lợi nhuận / Chi phí" : "Chi phí = 0 → N/A"} accent="#9887ef" />
      </div>
      <SectionTitle>Theo kênh</SectionTitle>
      <Table>
        <thead><tr><Th>Kênh</Th><Th className="text-right">Thực nhận</Th><Th className="text-right">Ước tính</Th><Th className="text-right">Chi phí</Th><Th className="text-right">Lợi nhuận</Th><Th className="text-right">ROI</Th><Th>Kiếm tiền</Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id ?? "none"}>
              <Td>{r.c ? <span className="flex items-center gap-2"><ChannelDot code={r.c.code} color={r.c.color} avatar={r.c.avatarUrl} size={20} />{r.c.displayName}</span> : <span className="text-muted">Chung (không gắn kênh)</span>}</Td>
              <Td className="text-right font-mono">{M(r.received)}</Td>
              <Td className="text-right font-mono">{r.estApi === null && !r.estimated ? <span className="text-muted">N/A</span> : M(r.estimated)}</Td>
              <Td className="text-right font-mono">{M(r.cost)}</Td>
              <Td className={`text-right font-mono ${!hide && r.profit < 0 ? "text-red-500" : ""}`}>{M(r.profit)}</Td>
              <Td className="text-right font-mono">{hide ? "•••" : r.roi === null ? "N/A" : pct(r.roi * 100)}</Td>
              <Td>{r.c ? <Badge tone={r.c.raw.monetizationStatus === "MONETIZED" ? "green" : "gray"}>{r.c.raw.monetizationStatus === "MONETIZED" ? "Đã bật" : "Chưa"}</Badge> : null}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {!hide && rows.some((r) => r.received || r.cost) && (
        <Card className="mt-4">
          <div className="mb-2 text-sm font-semibold">Thực nhận vs Chi phí theo kênh ({cur})</div>
          <BarsChart data={rows.filter((r) => r.c).map((r) => ({ name: r.c!.code, received: Math.round(r.received * 100) / 100, cost: Math.round(r.cost * 100) / 100 }))} xKey="name" series={[{ key: "received", name: "Thực nhận", color: "#00a888" }, { key: "cost", name: "Chi phí", color: "#e76624" }]} />
        </Card>
      )}
      <p className="mt-2 text-[11px] text-muted">Số liệu chỉ gồm những gì đã nhập hoặc đồng bộ — hệ thống không tự tạo doanh thu. Doanh thu ước tính từ YouTube Analytics (estimatedRevenue, USD) chỉ có khi kênh đã kết nối OAuth với quyền monetary. Tỷ giá quy đổi: 1 USD = {num(fx)} VND.</p>
      <Source>Ước tính ≠ thực nhận: AdSense thanh toán theo tháng sau khi trừ điều chỉnh.</Source>

      <SectionTitle>Doanh thu (nhập tay)</SectionTitle>
      <ResourceManager resource="revenue" channels={chOpts} canWrite={ctx.can("revenue.manage")} createLabel="Thêm doanh thu" filters={[{ name: "kind", label: "Loại", options: [{ value: "RECEIVED", label: "Thực nhận" }, { value: "ESTIMATED", label: "Ước tính" }] }]} fields={[
        { name: "date", label: "Ngày", type: "date", required: true },
        { name: "channelId", label: "Kênh", type: "channel" },
        { name: "kind", label: "Loại", type: "select", required: true, default: "RECEIVED", options: [{ value: "RECEIVED", label: "Thực nhận" }, { value: "ESTIMATED", label: "Ước tính" }] },
        { name: "amount", label: "Số tiền", type: "number", required: true },
        { name: "currency", label: "Tiền tệ", type: "select", default: "USD", options: [{ value: "USD", label: "USD" }, { value: "VND", label: "VND" }] },
        { name: "source", label: "Nguồn", placeholder: "AdSense, sponsor, affiliate…" },
        { name: "note", label: "Ghi chú", type: "textarea" },
      ]} />
      <SectionTitle>Chi phí</SectionTitle>
      <ResourceManager resource="expense" channels={chOpts} canWrite={ctx.can("revenue.manage")} createLabel="Thêm chi phí" filters={[{ name: "category", label: "Hạng mục", options: EXPENSE_CATS.map(([value, label]) => ({ value, label })) }]} fields={[
        { name: "date", label: "Ngày", type: "date", required: true },
        { name: "channelId", label: "Kênh", type: "channel" },
        { name: "category", label: "Hạng mục", type: "select", required: true, options: EXPENSE_CATS.map(([value, label]) => ({ value, label })) },
        { name: "amount", label: "Số tiền", type: "number", required: true },
        { name: "currency", label: "Tiền tệ", type: "select", default: "USD", options: [{ value: "USD", label: "USD" }, { value: "VND", label: "VND" }] },
        { name: "note", label: "Ghi chú", type: "textarea" },
      ]} />
    </div>
  );
}
