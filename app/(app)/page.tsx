import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, ImageOff } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dashboardData, STAGE_LABEL } from "@/lib/metrics";
import { lifecycleTimeline } from "@/lib/lifecycle";
import { yppProgress } from "@/lib/ypp";
import { compact, money, num, pct } from "@/lib/format";
import { fmt } from "@/lib/time";
import { maskVideoId } from "@/lib/stealth";
import { VERIFICATION_LABEL } from "@/lib/schedule-core";
import { Badge, Card, ChannelDot, Empty, PageHeader, Progress, SectionTitle, Stat, selectCls, bcls } from "@/components/ui";
import { BarsChart, LineSeriesChart } from "@/components/Charts";
import { ProjectClock } from "@/components/ProjectClock";

const VTONE: Record<string, string> = { ON_TIME: "green", LATE: "yellow", MISSED: "red", UNVERIFIED: "gray", PENDING: "cyan" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const D = await dashboardData(ctx, { channel: sp.channel, topic: sp.topic, manager: sp.manager, group: sp.group });
  const { totals: T, settings, tz } = D;
  const managers = await prisma.user.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true } });
  const groups = await prisma.channelGroup.findMany({ where: { workspaceId: ctx.workspace.id } });
  const topics = [...new Set(D.allChannels.map((c) => c.raw.topic).filter(Boolean))] as string[];
  const hideRev = ctx.stealthRevenue || !ctx.can("revenue.view");
  const src = (s: string) => ctx.workspace.isDemo ? "DEMO — số liệu giả lập" : `${s}${D.lastSync ? ` · cập nhật ${fmt(D.lastSync, tz)}` : ""}`;
  const latestYpp = await prisma.yppEntry.findMany({ where: { channelId: { in: D.channels.map((c) => c.id) } }, orderBy: { recordedAt: "desc" } });

  // Kênh dẫn đầu theo % subs tới mốc YPP đầy đủ
  const yppRows = D.channels.map((c) => {
    const e = latestYpp.find((x) => x.channelId === c.id);
    const p = yppProgress({
      subscribers: e?.subscribers ?? c.raw.subscriberCount, subscribersSource: e?.subscribers != null ? "Tab Kiếm tiền" : "API công khai",
      publicWatchHours: e?.publicWatchHours ?? null, shortsViews90d: e?.shortsViews90d ?? null, publicUploads90d: e?.publicUploads90d ?? null, subsPerDay: null,
    }, settings.ypp, c.raw.yppTargets as never);
    return { c, p };
  });

  const perf = [1, 2, 7, 28].map((w) => {
    const vals = D.channels.map((c) => D.deltas[c.id]?.[w]);
    const have = vals.filter((v) => v && v.views !== null);
    return { w, views: have.length ? have.reduce((a, v) => a + (v!.views ?? 0), 0) : null, subs: have.length ? have.reduce((a, v) => a + (v!.subs ?? 0), 0) : null, n: have.length, exact: have.every((v) => v!.exact) };
  });

  return (
    <div>
      <PageHeader
        title={`Tổng quan hệ thống ${T.channels} kênh`}
        subtitle={<>{ctx.workspace.name}{ctx.stealth && " · Stealth Mode: tên kênh, avatar, ID, handle, link, Video ID và doanh thu đã được che"}</>}
      />

      <form className="no-print mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-3 text-sm" method="get">
        <select name="channel" defaultValue={sp.channel ?? ""} className={selectCls}><option value="">Tất cả kênh</option>{D.allChannels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.displayName}</option>)}</select>
        <select name="topic" defaultValue={sp.topic ?? ""} className={selectCls}><option value="">Mọi chủ đề</option>{topics.map((t) => <option key={t}>{t}</option>)}</select>
        <select name="group" defaultValue={sp.group ?? ""} className={selectCls}><option value="">Mọi nhóm</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <select name="manager" defaultValue={sp.manager ?? ""} className={selectCls}><option value="">Mọi người quản lý</option>{managers.map((m) => <option key={m.id} value={m.id}>{ctx.stealth ? "••••" : m.name}</option>)}</select>
        <button className={bcls("ghost")}>Lọc</button>
        {(sp.channel || sp.topic || sp.manager || sp.group) && <Link href="/" className="text-xs text-muted hover:underline">Xóa lọc</Link>}
        <span className="ml-auto text-xs text-muted">Khoảng thời gian chi tiết: xem <Link className="text-cyan-500 hover:underline" href="/analytics">Analytics</Link></span>
      </form>

      {T.syncedChannels === 0 && (
        <Card className="mb-5 border-amber-500/40 bg-amber-500/5">
          <div className="flex items-start gap-3 text-sm">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div>
              <b>Chưa có số liệu YouTube.</b> Hệ thống không tự tạo số liệu views/subscribers/doanh thu. Cấu hình <code>YOUTUBE_API_KEY</code> (số liệu công khai) và/hoặc kết nối OAuth từng kênh tại <Link href="/integrations" className="text-cyan-500 hover:underline">API & OAuth</Link>, rồi bấm <b>Sync YouTube</b>.
            </div>
          </div>
        </Card>
      )}

      {/* Đồng hồ dự án từng kênh */}
      <Card className="mb-5" accent="#10b981">
        <div className="mb-3 text-xs font-bold tracking-wider text-emerald-500">THỜI GIAN DỰ ÁN · ĐẾM TỪ VIDEO ĐẦU TIÊN (hoặc ngày bắt đầu đăng nếu chưa xác minh)</div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {D.channels.map((c) => {
            const L = lifecycleTimeline(c.raw);
            return (
              <Link key={c.id} href={`/channels/${c.id}`} className="rounded-lg border border-line bg-panel2/50 p-2.5 hover:border-fg/30">
                <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold"><ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={22} /><span className="truncate">{c.displayName}</span></div>
                <div className="text-sm"><ProjectClock since={L.anchor?.at.toISOString() ?? null} compact /></div>
                <div className="my-1.5"><Progress value={L.pct90} color={c.color} /></div>
                <div className="flex justify-between text-[10px] text-muted"><span>{L.anchor?.source.startsWith("Video") ? "✓ video thật" : "kế hoạch"}</span><span>mốc theo dõi 90 ngày (không phải mốc YPP)</span></div>
              </Link>
            );
          })}
        </div>
      </Card>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Tổng số kênh" value={T.channels} sub={`${T.syncedChannels} kênh đã đồng bộ`} accent="#ef4444" href="/channels" />
        <Stat label="Tổng lượt xem" value={compact(T.views)} sub={T.views === null ? "Chưa có dữ liệu" : num(T.views)} source={src("YouTube Data API (công khai)")} accent="#ef4444" />
        <Stat label="Tổng subscribers" value={compact(T.subs)} sub="Mục tiêu YPP tính riêng từng kênh" source={src("YouTube Data API")} accent="#f59e0b" />
        <Stat label="Watch hours (28 ngày)" value={T.watchHours28 === null ? "N/A" : num(T.watchHours28, 1) + "h"} sub={`${T.analyticsChannels}/${T.channels} kênh có Analytics OAuth · tổng watch time ≠ giờ xem công khai hợp lệ YPP`} source="YouTube Analytics API" accent="#06b6d4" />
        <Stat label="Video đã xuất bản" value={num(T.videos)} sub={`${T.videosInDb} video đã đồng bộ chi tiết`} source={src("YouTube Data API")} accent="#22c55e" />
        <Stat label="Đang sản xuất" value={T.inProduction} sub={`${T.scheduledProjects} dự án ở bước Lên lịch`} accent="#a855f7" href="/content" />
        <Stat label="Slot sắp tới (30 ngày)" value={T.upcomingSlots} sub="Theo lịch đăng tự động" accent="#06b6d4" href="/schedule" />
        <Stat label="Trễ / không thấy video" value={<span className={T.late ? "text-red-500" : ""}>{T.late}</span>} sub={`${T.unverified} slot chưa xác minh`} accent="#ef4444" href="/schedule?view=list&v=late" />
        <Stat label="Thiếu thumbnail" value={<span className={T.missingThumb ? "text-amber-500" : ""}>{T.missingThumb}</span>} sub="Dự án từ bước Dựng trở đi" accent="#f59e0b" href="/content?view=table" />
        <Stat label="Doanh thu đã nhận" value={hideRev ? "•••" : money(T.revReceived)} sub={hideRev ? "Đã ẩn" : `Ước tính: nhập tay ${money(T.revEstimatedManual)} · API 28d ${T.revEstimatedApi === null ? "N/A" : money(T.revEstimatedApi)}`} source="Nhập tay / Analytics API" accent="#22c55e" href="/finance" />
        <Stat label="Tổng chi phí" value={hideRev ? "•••" : money(T.totalCost)} sub={`Quy đổi USD theo tỷ giá ${num(settings.fxUsdVnd)}`} accent="#f59e0b" href="/finance" />
        <Stat label="Lợi nhuận" value={hideRev ? "•••" : <span className={T.profit < 0 ? "text-red-500" : "text-green-500"}>{money(T.profit)}</span>} sub={hideRev ? "" : `ROI: ${T.totalCost > 0 ? pct((T.profit / T.totalCost) * 100) : "không áp dụng"}`} accent="#22c55e" />
      </div>

      {/* Hiệu suất cửa sổ */}
      <SectionTitle right="Delta giữa các snapshot ngày (cần đồng bộ hằng ngày để có số liệu)">Hiệu suất 24h · 48h · 7 ngày · 28 ngày</SectionTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {perf.map((p) => (
          <Card key={p.w}>
            <div className="text-xs text-muted">{p.w === 1 ? "24 giờ" : p.w === 2 ? "48 giờ" : `${p.w} ngày`}</div>
            <div className="mt-1 font-mono text-xl font-bold">{p.views === null ? "N/A" : "+" + compact(p.views)} <span className="text-xs font-normal text-muted">views</span></div>
            <div className="font-mono text-sm">{p.subs === null ? "N/A" : (p.subs >= 0 ? "+" : "") + num(p.subs)} <span className="text-xs text-muted">subs</span></div>
            <div className="mt-1 text-[10px] text-muted">{p.n ? `${p.n} kênh có snapshot${p.exact ? "" : " · mốc gần nhất"}` : "Chưa đủ snapshot"}</div>
          </Card>
        ))}
      </div>

      {/* YPP */}
      <SectionTitle right={<Link href="/ypp" className="text-cyan-500 hover:underline">Chi tiết YPP →</Link>}>Tiến độ bật kiếm tiền (YPP) — tính riêng từng kênh</SectionTitle>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {yppRows.map(({ c, p }) => {
          const subs = p.full[0];
          return (
            <Card key={c.id}>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold" style={{ color: c.color }}><span className="truncate">{c.code} · {c.displayName}</span><span className="font-mono">{subs.pct === null ? "N/A" : pct(subs.pct, 2)}</span></div>
              <Progress value={subs.pct} color={c.color} marker={50} />
              <div className="mt-1.5 font-mono text-[11px] text-muted">{subs.current === null ? "N/A" : num(subs.current)}/{num(subs.target)} sub · {p.full[1].current === null ? "N/A" : num(p.full[1].current, 1)}h · {p.full[2].current === null ? "N/A" : compact(p.full[2].current)} Shorts</div>
            </Card>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card>
          <div className="mb-3 flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4 text-cyan-500" />Video cần đăng hôm nay ({D.todaySlots.length})</div>
          {D.todaySlots.length === 0 ? <Empty>Không có slot hôm nay.</Empty> : (
            <ul className="space-y-2 text-sm">
              {D.todaySlots.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <ChannelDot code={s.ch.code} color={s.ch.color} size={22} />
                  <span className="flex-1 truncate">{s.videoProject?.title ?? <span className="text-amber-500">Chưa gắn dự án video</span>}</span>
                  <span className="font-mono text-xs">{fmt(s.scheduledAt, tz, "HH:mm")}</span>
                  <Badge tone={VTONE[s.verification]}>{VERIFICATION_LABEL[s.verification]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <div className="mb-3 flex items-center gap-2 font-semibold"><Clock className="h-4 w-4 text-purple-400" />Cần sản xuất / deadline hôm nay ({D.dueToday.length}) · quá hạn {D.overdueProjects.length}</div>
          {D.dueToday.length + D.overdueProjects.length === 0 ? <Empty>Không có việc đến hạn.</Empty> : (
            <ul className="space-y-2 text-sm">
              {[...D.overdueProjects, ...D.dueToday.filter((p) => !D.overdueProjects.includes(p))].slice(0, 10).map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <Link href={`/content/${p.id}`} className="flex-1 truncate hover:underline">{p.title}</Link>
                  <Badge tone="purple">{STAGE_LABEL[p.stage]}</Badge>
                  {p.deadline && p.deadline < new Date() && <Badge tone="red">Quá hạn</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <div className="mb-3 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-red-500" />Trễ lịch & thiếu thumbnail</div>
          {D.lateSlots.length + D.missingThumb.length === 0 ? <Empty><CheckCircle2 className="mx-auto mb-1 h-5 w-5 text-green-500" />Không có cảnh báo (chỉ tính slot đã xác minh với dữ liệu YouTube).</Empty> : (
            <ul className="space-y-2 text-sm">
              {D.lateSlots.slice(-6).reverse().map((s) => (
                <li key={s.id} className="flex items-center gap-2"><ChannelDot code={s.ch.code} color={s.ch.color} size={22} /><span className="flex-1">{fmt(s.scheduledAt, tz, "dd/MM HH:mm")}</span><Badge tone={VTONE[s.verification]}>{VERIFICATION_LABEL[s.verification]}</Badge></li>
              ))}
              {D.missingThumb.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center gap-2"><ImageOff className="h-4 w-4 text-amber-500" /><Link href={`/content/${p.id}`} className="flex-1 truncate hover:underline">{p.title}</Link><Badge tone="yellow">Thiếu thumbnail</Badge></li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="mb-8 font-semibold">So sánh tăng trưởng lượt xem 7 ngày giữa các kênh</div>
          {D.channels.some((c) => D.deltas[c.id]?.[7]?.views !== null) ? (
            <BarsChart data={D.channels.map((c) => ({ name: c.code, views: D.deltas[c.id]?.[7]?.views ?? 0, color: c.color }))} series={[{ key: "views", name: "Views +7d", color: "#06b6d4" }]} colorByRow="color" />
          ) : <Empty>Chưa đủ snapshot 7 ngày. Bật automation “Đồng bộ YouTube định kỳ”.</Empty>}
          <div className="mt-2"><span className="text-[10px] text-muted">Nguồn: snapshot ChannelMetric (YouTube Data API)</span></div>
        </Card>
        <Card>
          <div className="mb-8 font-semibold">Lượt xem theo ngày (28 ngày)</div>
          {D.dailySeries.length ? (
            <LineSeriesChart data={D.dailySeries} series={D.channels.map((c) => ({ key: c.id, name: c.code + " " + c.displayName, color: c.color }))} />
          ) : <Empty>Cần kết nối OAuth (YouTube Analytics API) để có số liệu theo ngày.</Empty>}
        </Card>
      </div>

      <SectionTitle right="Theo lượt xem công khai hiện tại">Top video hiệu suất tốt</SectionTitle>
      {D.topVideos.length === 0 ? <Empty>Chưa có video đã đồng bộ.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {D.topVideos.map((v, i) => (
            <Card key={v.id} className="p-3">
              {!ctx.stealth && v.thumbnailUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={v.thumbnailUrl} alt="" className="mb-2 aspect-video w-full rounded-md object-cover" />}
              <div className="flex items-center gap-1.5 text-[10px] text-muted"><span className="font-mono">#{i + 1}</span><ChannelDot code={v.channel.code} color={v.channel.color} size={16} />{maskVideoId(v.youtubeVideoId, ctx.stealth)}{v.isShort && <Badge>Shorts*</Badge>}</div>
              <div className="mt-1 line-clamp-2 text-sm font-medium">{ctx.stealth ? "Video ẩn danh" : v.title}</div>
              <div className="mt-1 font-mono text-sm">{num(v.viewCount)} views</div>
            </Card>
          ))}
        </div>
      )}
      <p className="mt-2 text-[10px] text-muted">* Shorts được ước tính theo thời lượng ≤ 3 phút (YouTube API không có cờ Shorts chính thức).</p>

      <SectionTitle>Sức khỏe các kênh</SectionTitle>
      <div className="grid gap-3 md:grid-cols-2">
        {D.channels.map((c) => (
          <Card key={c.id}>
            <div className="flex items-center gap-3">
              <ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><Badge tone="red">{c.code}</Badge><Link href={`/channels/${c.id}`} className="truncate font-semibold hover:underline">{c.displayName}</Link></div>
                <div className="truncate text-xs text-muted">{c.handle ?? "handle: chưa đồng bộ"} · {c.raw.topic ?? "Chưa cập nhật"} · {c.raw.frequencyLabel ?? ""}</div>
              </div>
              <Badge tone={c.raw.credential?.status === "CONNECTED" ? "cyan" : "gray"}>{c.raw.credential?.status === "CONNECTED" ? "OAuth Analytics" : "Chưa OAuth"}</Badge>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-panel2/60 p-2.5 text-sm">
              <div><div className="text-[11px] text-muted">Views</div><div className="font-mono">{num(c.raw.viewCount)}</div></div>
              <div><div className="text-[11px] text-muted">Subs</div><div className="font-mono">{c.raw.hiddenSubscribers ? "Ẩn" : num(c.raw.subscriberCount)}</div></div>
              <div><div className="text-[11px] text-muted">Videos</div><div className="font-mono">{num(c.raw.videoCount)}</div></div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{c.raw.statsSyncedAt ? `Sync ${fmt(c.raw.statsSyncedAt, tz)} (${c.raw.statsSource})` : "Chưa đồng bộ"}</span>
              {c.raw.lastSyncError && <Badge tone="red" title={c.raw.lastSyncError}>Lỗi sync</Badge>}
              <span className="ml-auto flex gap-2">
                <a className={bcls("ghost", "px-2 py-1 text-xs")} href={c.link} target="_blank" rel="noreferrer">Kênh ↗</a>
                <a className={bcls("primary", "px-2 py-1 text-xs")} href={c.studio} target="_blank" rel="noreferrer">YouTube Studio ↗</a>
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
