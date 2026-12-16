import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { addDaysKey, dateKey, keyToDate, todayKey, fmt } from "@/lib/time";
import { compact, duration, money, num } from "@/lib/format";
import { maskVideoId } from "@/lib/stealth";
import { Badge, Card, ChannelDot, Empty, PageHeader, SectionTitle, Stat, Table, Td, Th, selectCls, bcls } from "@/components/ui";
import { BarsChart, DonutChart, LineSeriesChart } from "@/components/Charts";
import { ActionButton } from "@/components/client";

const RANGES = [["1", "24 giờ"], ["2", "48 giờ"], ["7", "7 ngày"], ["28", "28 ngày"], ["90", "90 ngày"], ["365", "365 ngày"]];
const TRAFFIC: Record<string, string> = { YT_SEARCH: "Tìm kiếm YouTube", RELATED_VIDEO: "Video đề xuất", SUBSCRIBER: "Trang chủ/Đăng ký", EXT_URL: "Bên ngoài", BROWSE: "Duyệt/Trang chủ", SHORTS: "Shorts feed", NO_LINK_OTHER: "Trực tiếp/khác", PLAYLIST: "Playlist", NOTIFICATION: "Thông báo", YT_CHANNEL: "Trang kênh", END_SCREEN: "Màn hình kết thúc", YT_OTHER_PAGE: "Trang YouTube khác", HASHTAGS: "Hashtag" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const settings = await getSettings(ctx.workspace.id);
  const tz = settings.displayTimezone;
  const today = todayKey(tz);
  const custom = sp.from && sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) && /^\d{4}-\d{2}-\d{2}$/.test(sp.to);
  const days = custom ? null : Number(RANGES.some(([k]) => k === sp.range) ? sp.range : "28");
  const from = custom ? sp.from! : addDaysKey(today, -(days as number));
  const to = custom ? sp.to! : today;
  const channels = (await loadChannels(ctx)).filter((c) => !sp.channel || c.id === sp.channel);
  const ids = channels.map((c) => c.id);
  const [daily, breakdowns, videos, snapsFrom, snapsTo] = await Promise.all([
    prisma.analyticsDaily.findMany({ where: { channelId: { in: ids }, date: { gte: keyToDate(from), lte: keyToDate(to) } }, orderBy: { date: "asc" } }),
    prisma.analyticsBreakdown.findMany({ where: { channelId: { in: ids } }, orderBy: { fetchedAt: "desc" } }),
    prisma.video.findMany({ where: { channelId: { in: ids } }, include: { metrics: { where: { date: { gte: keyToDate(from) } }, orderBy: { date: "asc" } } } }),
    prisma.channelMetric.findMany({ where: { channelId: { in: ids }, date: { lte: keyToDate(from) } }, orderBy: { date: "desc" }, distinct: ["channelId"] }),
    prisma.channelMetric.findMany({ where: { channelId: { in: ids }, date: { lte: keyToDate(to) } }, orderBy: { date: "desc" }, distinct: ["channelId"] }),
  ]);
  const hideRev = ctx.stealthRevenue || !ctx.can("revenue.view");
  const has = daily.length > 0;
  const sumA = (f: (d: (typeof daily)[number]) => number | null) => (has ? daily.reduce((a, d) => a + (f(d) ?? 0), 0) : null);
  const revAvail = daily.some((d) => d.estimatedRevenue !== null);
  const byDate = new Map<string, Record<string, number | string>>();
  for (const d of daily) {
    const k = dateKey(d.date);
    const r = byDate.get(k) ?? { date: k, views: 0, watchH: 0, subs: 0, rev: 0 };
    r.views = (r.views as number) + (d.views ?? 0);
    r.watchH = (r.watchH as number) + (d.estimatedMinutesWatched ?? 0) / 60;
    r.subs = (r.subs as number) + (d.subscribersGained ?? 0) - (d.subscribersLost ?? 0);
    r.rev = (r.rev as number) + (d.estimatedRevenue ?? 0);
    byDate.set(k, r);
  }
  const series = [...byDate.values()];
  // Breakdown mới nhất mỗi kênh
  const latestBd = (kind: string) => {
    const agg = new Map<string, number>();
    for (const c of ids) {
      const rows = breakdowns.filter((b) => b.channelId === c && b.kind === kind);
      const end = rows[0]?.endDate.getTime();
      for (const r of rows.filter((x) => x.endDate.getTime() === end)) agg.set(r.key, (agg.get(r.key) ?? 0) + (r.views ?? 0));
    }
    return [...agg.entries()].sort((a, b) => b[1] - a[1]);
  };
  const countries = latestBd("COUNTRY");
  const traffic = latestBd("TRAFFIC_SOURCE");
  const PIE = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#64748b"];
  const pieOf = (rows: [string, number][], label?: Record<string, string>) => { const top = rows.slice(0, 7).map(([k, v], i) => ({ name: label?.[k] ?? k, value: v, color: PIE[i] })); const rest = rows.slice(7).reduce((a, [, v]) => a + v, 0); return rest ? [...top, { name: "Khác", value: rest, color: PIE[7] }] : top; };

  const fromTs = keyToDate(from).getTime();
  const vRows = videos.map((v) => {
    const first = v.metrics[0];
    const growth = first && v.viewCount !== null && first.viewCount !== null && v.metrics.length > 1 ? v.viewCount - first.viewCount : null;
    return { v, growth, ch: channels.find((c) => c.id === v.channelId)! };
  });
  const sortKey = sp.sort === "growth" ? "growth" : sp.sort === "likes" ? "likes" : "views";
  const ranked = [...vRows].sort((a, b) => sortKey === "growth" ? (b.growth ?? -1) - (a.growth ?? -1) : sortKey === "likes" ? (b.v.likeCount ?? 0) - (a.v.likeCount ?? 0) : (b.v.viewCount ?? 0) - (a.v.viewCount ?? 0)).slice(0, 25);
  const shorts = videos.filter((v) => v.isShort), longs = videos.filter((v) => v.isShort === false);
  const inRange = videos.filter((v) => v.publishedAt && v.publishedAt.getTime() >= fromTs);
  const topicAgg = new Map<string, { views: number; videos: number; channels: number }>();
  for (const c of channels) {
    const t = c.raw.topic ?? "Chưa cập nhật";
    const a = topicAgg.get(t) ?? { views: 0, videos: 0, channels: 0 };
    a.views += c.raw.viewCount ?? 0; a.videos += c.raw.videoCount ?? 0; a.channels++;
    topicAgg.set(t, a);
  }
  const subDelta = channels.map((c) => {
    const a = snapsFrom.find((s) => s.channelId === c.id), b = snapsTo.find((s) => s.channelId === c.id);
    return { c, views: a && b && a.viewCount !== null && b.viewCount !== null && a.id !== b.id ? b.viewCount - a.viewCount : null, subs: a && b && a.subscriberCount !== null && b.subscriberCount !== null && a.id !== b.id ? b.subscriberCount - a.subscriberCount : null };
  });
  const qs = (p: Record<string, string>) => "?" + new URLSearchParams({ ...(sp.range ? { range: sp.range } : {}), ...(sp.channel ? { channel: sp.channel } : {}), ...(sp.from ? { from: sp.from, to: sp.to ?? "" } : {}), ...p }).toString();

  const aiSummary = `Khoảng ${from} → ${to}. Kênh: ${channels.map((c) => c.displayName).join(", ")}.\nViews (Analytics): ${sumA((d) => d.views) ?? "N/A"}; watch hours: ${sumA((d) => (d.estimatedMinutesWatched ?? 0) / 60)?.toFixed(1) ?? "N/A"}; subs net: ${sumA((d) => (d.subscribersGained ?? 0) - (d.subscribersLost ?? 0)) ?? "N/A"}.\nDelta snapshot theo kênh: ${subDelta.map((x) => `${x.c.code}: views ${x.views ?? "N/A"}, subs ${x.subs ?? "N/A"}`).join("; ")}.\nTop video: ${ranked.slice(0, 5).map((r) => `${r.ch.code} "${ctx.stealth ? "ẩn" : r.v.title}" ${r.v.viewCount} views, tăng ${r.growth ?? "N/A"}`).join("; ")}.\nNguồn traffic: ${traffic.slice(0, 6).map(([k, v]) => `${k}=${v}`).join(", ") || "N/A"}. Quốc gia: ${countries.slice(0, 6).map(([k, v]) => `${k}=${v}`).join(", ") || "N/A"}.`;

  return (
    <div>
      <PageHeader title="Phân tích Analytics" subtitle={`${from.split("-").reverse().join("/")} → ${to.split("-").reverse().join("/")} · Dữ liệu thực tế từ YouTube Analytics API (OAuth) và snapshot Data API. Thiếu dữ liệu hiển thị N/A.`}>
        <ActionButton url="/api/ai/tasks" kind="purple" body={{ title: `Phân tích Analytics ${from}→${to}`, toolName: "Claude Max", prompt: "Phân tích số liệu YouTube dưới đây. Tách rõ 2 phần: (A) DỮ LIỆU THỰC TẾ — chỉ nêu lại số liệu được cung cấp; (B) NHẬN ĐỊNH SUY LUẬN — giả thuyết nguyên nhân, mức độ tự tin, cách kiểm chứng, và đề xuất hành động. Không bịa số liệu không có.", input: aiSummary }}>Tạo tác vụ AI phân tích nguyên nhân</ActionButton>
      </PageHeader>
      <form className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-3 text-sm" method="get">
        {RANGES.map(([k, l]) => <Link key={k} href={"/analytics?" + new URLSearchParams({ range: k, ...(sp.channel ? { channel: sp.channel } : {}) })} className={bcls(!custom && String(days) === k ? "primary" : "ghost", "px-2.5 py-1 text-xs")}>{l}</Link>)}
        <span className="text-xs text-muted">Tùy chỉnh:</span>
        <input type="date" name="from" defaultValue={sp.from} className={selectCls} /><input type="date" name="to" defaultValue={sp.to} className={selectCls} />
        <select name="channel" defaultValue={sp.channel ?? ""} className={selectCls}><option value="">Tất cả kênh</option>{(await loadChannels(ctx)).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.displayName}</option>)}</select>
        <button className={bcls("ghost")}>Áp dụng</button>
      </form>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Views (Analytics)" value={compact(sumA((d) => d.views))} source={`YouTube Analytics API · ${new Set(daily.map((d) => d.channelId)).size}/${channels.length} kênh`} accent="#ef4444" />
        <Stat label="Watch time (giờ)" value={has ? num(sumA((d) => (d.estimatedMinutesWatched ?? 0) / 60), 1) : "N/A"} sub="Tổng watch time ≠ giờ xem công khai hợp lệ YPP" source="YouTube Analytics API" accent="#06b6d4" />
        <Stat label="Avg view duration" value={has ? duration(daily.reduce((a, d) => a + (d.averageViewDuration ?? 0) * (d.views ?? 0), 0) / Math.max(1, sumA((d) => d.views) ?? 1)) : "N/A"} source="YouTube Analytics API (gia quyền theo views)" accent="#06b6d4" />
        <Stat label="Subscribers ròng" value={has ? num(sumA((d) => (d.subscribersGained ?? 0) - (d.subscribersLost ?? 0))) : "N/A"} source="YouTube Analytics API" accent="#f59e0b" />
        <Stat label="Likes / Comments" value={has ? `${compact(sumA((d) => d.likes))} / ${compact(sumA((d) => d.comments))}` : "N/A"} source="YouTube Analytics API" accent="#a855f7" />
        <Stat label="Estimated revenue" value={hideRev ? "•••" : revAvail ? money(sumA((d) => d.estimatedRevenue)) : "N/A"} sub={revAvail ? "Ước tính, chưa phải doanh thu thực nhận" : "Cần kênh đã kiếm tiền + quyền monetary"} source="YouTube Analytics API" accent="#22c55e" />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <Card><div className="mb-8 font-semibold">Views theo ngày</div>{series.length ? <LineSeriesChart data={series} series={[{ key: "views", name: "Views", color: "#338ced" }]} /> : <Empty>Chưa có dữ liệu Analytics (cần OAuth).</Empty>}</Card>
        <Card><div className="mb-8 font-semibold">Watch time (giờ) theo ngày</div>{series.length ? <LineSeriesChart data={series} series={[{ key: "watchH", name: "Giờ xem", color: "#00a888" }]} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
        <Card><div className="mb-8 font-semibold">Subscribers ròng theo ngày</div>{series.length ? <BarsChart data={series} xKey="date" series={[{ key: "subs", name: "Subs ròng", color: "#d28e05" }]} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
        <Card><div className="mb-8 font-semibold">Doanh thu ước tính theo ngày</div>{hideRev ? <Empty>Đã ẩn (Stealth/quyền).</Empty> : revAvail ? <LineSeriesChart data={series} series={[{ key: "rev", name: "USD", color: "#0aac23" }]} /> : <Empty>N/A — Analytics API chỉ trả doanh thu cho kênh đã kiếm tiền.</Empty>}</Card>
        <Card><div className="mb-8 font-semibold">Nguồn traffic (28 ngày gần nhất)</div>{traffic.length ? <DonutChart data={pieOf(traffic, TRAFFIC)} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
        <Card><div className="mb-8 font-semibold">Quốc gia người xem (28 ngày gần nhất)</div>{countries.length ? <DonutChart data={pieOf(countries)} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
      </div>

      <SectionTitle right="Delta giữa snapshot đầu & cuối kỳ (YouTube Data API)">Tăng trưởng theo kênh</SectionTitle>
      <Table>
        <thead><tr><Th>Kênh</Th><Th>Views tăng</Th><Th>Subs tăng</Th><Th>Tổng views</Th><Th>Subs</Th><Th>Video đăng trong kỳ</Th></tr></thead>
        <tbody>{subDelta.map(({ c, views, subs }) => (
          <tr key={c.id}><Td><span className="flex items-center gap-2"><ChannelDot code={c.code} color={c.color} size={20} />{c.displayName}</span></Td><Td className="font-mono">{views === null ? "N/A" : "+" + num(views)}</Td><Td className="font-mono">{subs === null ? "N/A" : num(subs)}</Td><Td className="font-mono">{num(c.raw.viewCount)}</Td><Td className="font-mono">{num(c.raw.subscriberCount)}</Td><Td>{inRange.filter((v) => v.channelId === c.id).length}</Td></tr>
        ))}</tbody>
      </Table>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="mb-3 font-semibold">Shorts vs Long (video đã đồng bộ)</div>
          {videos.length ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-panel2 p-3"><div className="text-xs text-muted">Long</div><div className="font-mono text-xl">{longs.length} video</div><div className="font-mono text-xs">{compact(longs.reduce((a, v) => a + (v.viewCount ?? 0), 0))} views</div></div>
              <div className="rounded-lg bg-panel2 p-3"><div className="text-xs text-muted">Shorts*</div><div className="font-mono text-xl">{shorts.length} video</div><div className="font-mono text-xs">{compact(shorts.reduce((a, v) => a + (v.viewCount ?? 0), 0))} views</div></div>
            </div>
          ) : <Empty>Chưa có video.</Empty>}
          <p className="mt-2 text-[10px] text-muted">* Ước tính theo thời lượng ≤ 3 phút.</p>
        </Card>
        <Card>
          <div className="mb-3 font-semibold">Hiệu suất theo chủ đề (cộng dồn số liệu công khai của các kênh cùng chủ đề)</div>
          <ul className="space-y-1 text-sm">{[...topicAgg.entries()].map(([t, a]) => <li key={t} className="flex justify-between"><span>{t} <span className="text-xs text-muted">({a.channels} kênh)</span></span><span className="font-mono">{compact(a.views)} views · {a.videos} video</span></li>)}</ul>
        </Card>
      </div>

      <SectionTitle right={<span className="flex gap-2">{[["views", "Lượt xem"], ["growth", "Tăng trưởng trong kỳ"], ["likes", "Likes"]].map(([k, l]) => <Link key={k} href={"/analytics" + qs({ sort: k })} className={sortKey === k ? "text-red-500" : "hover:underline"}>{l}</Link>)}</span>}>Bảng xếp hạng video nội bộ</SectionTitle>
      {ranked.length === 0 ? <Empty>Chưa có video đã đồng bộ.</Empty> : (
        <Table>
          <thead><tr><Th>#</Th><Th>Video</Th><Th>Kênh</Th><Th>Đăng</Th><Th>Loại</Th><Th>Views</Th><Th>Tăng trong kỳ</Th><Th>Likes</Th><Th>Comments</Th></tr></thead>
          <tbody>{ranked.map((r, i) => (
            <tr key={r.v.id}><Td className="font-mono">{i + 1}</Td><Td className="max-w-sm">{ctx.stealth ? `Video ${maskVideoId(r.v.youtubeVideoId, true)}` : r.v.title}</Td><Td><ChannelDot code={r.ch.code} color={r.ch.color} size={20} /></Td><Td className="whitespace-nowrap text-xs">{fmt(r.v.publishedAt, tz, "dd/MM/yy")}</Td><Td>{r.v.isShort ? <Badge>Shorts*</Badge> : <Badge tone="blue">Long</Badge>}</Td><Td className="font-mono">{num(r.v.viewCount)}</Td><Td className="font-mono">{r.growth === null ? "N/A" : "+" + num(r.growth)}</Td><Td className="font-mono">{num(r.v.likeCount)}</Td><Td className="font-mono">{num(r.v.commentCount)}</Td></tr>
          ))}</tbody>
        </Table>
      )}
      <p className="mt-2 text-[11px] text-muted">Retention, CTR hiển thị (impressions CTR) và subscribers mang về theo từng video cần truy vấn Analytics theo dimension video — sẽ hiển thị khi có OAuth và dữ liệu hợp lệ; hiện không tự suy diễn.</p>
    </div>
  );
}
