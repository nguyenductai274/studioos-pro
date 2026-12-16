import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { tierMet, yppProgress, type YppTarget } from "@/lib/ypp";
import { MONETIZATION_LABEL } from "@/lib/channel-schema";
import { addDaysKey, dateKey, keyToDate, fmt } from "@/lib/time";
import { compact, num, pct } from "@/lib/format";
import { Badge, Card, ChannelDot, PageHeader, Progress } from "@/components/ui";
import { YppEntryForm } from "@/components/YppEntryForm";

function Row({ t, color }: { t: YppTarget; color: string }) {
  return (
    <div className="py-1.5">
      <div className="flex justify-between text-xs"><span>{t.label}</span><span className="font-mono">{t.pct === null ? "N/A" : pct(t.pct, 2)}</span></div>
      <div className="my-1"><Progress value={t.pct} color={color} /></div>
      <div className="flex justify-between font-mono text-[11px] text-muted">
        <span>{t.current === null ? "N/A" : t.unit === "views" ? compact(t.current) : num(t.current, 1)} / {t.unit === "views" ? compact(t.target) : num(t.target)} {t.unit}</span>
        <span>{t.remaining === null ? "Chưa có dữ liệu" : t.remaining === 0 ? "✓ Đạt" : `Còn thiếu ${t.unit === "views" ? compact(t.remaining) : num(t.remaining, 1)}`}{t.etaDays !== null && t.remaining ? ` · ETA ~${t.etaDays} ngày` : ""}</span>
      </div>
      <div className="text-[10px] text-muted">Nguồn: {t.source}</div>
    </div>
  );
}

export default async function YppPage() {
  const ctx = await requirePage();
  const settings = await getSettings(ctx.workspace.id);
  const channels = await loadChannels(ctx);
  const ids = channels.map((c) => c.id);
  const since = keyToDate(addDaysKey(dateKey(new Date()), -90));
  const [entries, snaps, uploads] = await Promise.all([
    prisma.yppEntry.findMany({ where: { channelId: { in: ids } }, orderBy: { recordedAt: "desc" } }),
    prisma.channelMetric.findMany({ where: { channelId: { in: ids }, date: { gte: keyToDate(addDaysKey(dateKey(new Date()), -14)) } }, orderBy: { date: "asc" } }),
    prisma.video.groupBy({ by: ["channelId"], where: { channelId: { in: ids }, publishedAt: { gte: since }, privacyStatus: "public" }, _count: true }),
  ]);
  return (
    <div>
      <PageHeader title="Tiến độ kiếm tiền YPP" subtitle="Tính riêng từng kênh — không cộng dồn giữa các kênh. Giờ xem công khai hợp lệ và lượt xem Shorts hợp lệ KHÔNG có trong API: nhập từ YouTube Studio › Kiếm tiền." />
      <Card className="mb-4 border-amber-500/30 text-xs text-amber-500/90">{settings.ypp.verifiedNote} Ngưỡng hiện dùng — Đầy đủ: {num(settings.ypp.fullTier.subscribers)} subs + ({num(settings.ypp.fullTier.watchHours)}h/12 tháng hoặc {compact(settings.ypp.fullTier.shortsViews90d)} Shorts views/90 ngày). Mở rộng: {num(settings.ypp.lowerTier.subscribers)} subs + {settings.ypp.lowerTier.publicUploads90d} video công khai/90 ngày + ({num(settings.ypp.lowerTier.watchHours)}h hoặc {compact(settings.ypp.lowerTier.shortsViews90d)} Shorts views); tùy quốc gia. Chỉnh trong Cài đặt.</Card>
      <div className="grid gap-4 xl:grid-cols-2">
        {channels.map((c) => {
          const e = entries.find((x) => x.channelId === c.id);
          const s = snaps.filter((x) => x.channelId === c.id && x.subscriberCount !== null);
          const rate = s.length >= 2 ? (s[s.length - 1].subscriberCount! - s[0].subscriberCount!) / Math.max(1, (s[s.length - 1].date.getTime() - s[0].date.getTime()) / 86400000) : null;
          const apiUploads = uploads.find((u) => u.channelId === c.id)?._count ?? null;
          const p = yppProgress({
            subscribers: e?.subscribers ?? c.raw.subscriberCount, subscribersSource: e?.subscribers != null ? `Tab Kiếm tiền (${fmt(e.recordedAt, settings.displayTimezone, "dd/MM")})` : c.raw.subscriberCount !== null ? "YouTube Data API" : "Chưa có",
            publicWatchHours: e?.publicWatchHours ?? null, shortsViews90d: e?.shortsViews90d ?? null, publicUploads90d: e?.publicUploads90d ?? apiUploads, subsPerDay: rate,
          }, settings.ypp, c.raw.yppTargets as never);
          const fullMet = tierMet(p.full), lowerMet = tierMet(p.lower);
          return (
            <Card key={c.id}>
              <div className="mb-2 flex items-center gap-2"><ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={30} /><b className="flex-1 truncate">{c.displayName}</b><Badge tone={c.raw.monetizationStatus === "MONETIZED" ? "green" : c.raw.monetizationStatus === "IN_REVIEW" ? "cyan" : "gray"}>{MONETIZATION_LABEL[c.raw.monetizationStatus]}</Badge></div>
              <div className="mb-1 flex gap-2 text-[11px]">
                <Badge tone={fullMet ? "green" : fullMet === null ? "gray" : "yellow"}>YPP đầy đủ: {fullMet ? "đạt ngưỡng tham khảo" : fullMet === null ? "thiếu dữ liệu" : "chưa đạt"}</Badge>
                <Badge tone={lowerMet ? "green" : lowerMet === null ? "gray" : "yellow"}>Mở rộng: {lowerMet ? "đạt ngưỡng tham khảo" : lowerMet === null ? "thiếu dữ liệu" : "chưa đạt"}</Badge>
                <span className="ml-auto text-muted">Tốc độ: {rate === null ? "N/A" : `${rate.toFixed(1)} sub/ngày`}</span>
              </div>
              <div className="grid gap-x-6 md:grid-cols-2">
                <div><div className="mt-2 text-xs font-semibold text-muted">YPP đầy đủ (chia sẻ doanh thu quảng cáo)</div>{p.full.map((t) => <Row key={t.key} t={t} color={c.color} />)}<div className="text-[10px] text-muted">Điều kiện: subs VÀ (giờ xem HOẶC Shorts)</div></div>
                <div><div className="mt-2 text-xs font-semibold text-muted">YPP mở rộng (fan funding…)</div>{p.lower.map((t) => <Row key={t.key} t={t} color={c.color} />)}</div>
              </div>
              <div className="mt-2 border-t border-line pt-2"><YppEntryForm channelId={c.id} />
                {entries.filter((x) => x.channelId === c.id).slice(0, 3).map((x) => <div key={x.id} className="mt-1 font-mono text-[10px] text-muted">{fmt(x.recordedAt, settings.displayTimezone)} · subs {x.subscribers ?? "—"} · {x.publicWatchHours ?? "—"}h · shorts {x.shortsViews90d ?? "—"} · {x.reviewStatus ?? ""} {x.note ?? ""}</div>)}
              </div>
            </Card>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted">“Đạt ngưỡng tham khảo” không đồng nghĩa được duyệt: YouTube còn xét chính sách kênh, nội dung (reused/AI content), quốc gia và các điều kiện khác.</p>
    </div>
  );
}
