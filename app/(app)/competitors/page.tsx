import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { fmt } from "@/lib/time";
import { compact, duration, num } from "@/lib/format";
import { median, velocityPerHour, viewsPerDay } from "@/lib/competitors";
import { Badge, Card, Empty, PageHeader, SectionTitle, Table, Td, Th } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { ResourceManager } from "@/components/ResourceManager";

export default async function CompetitorsPage() {
  const ctx = await requirePage();
  const settings = await getSettings(ctx.workspace.id);
  const comps = await prisma.competitor.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "asc" }, include: { videos: { orderBy: { publishedAt: "desc" }, take: 25 }, metrics: { orderBy: { date: "desc" }, take: 8 } } });
  const canEdit = ctx.can("content.edit") && !ctx.workspace.isDemo;
  const hasKey = Boolean(env.youtubeApiKey);
  const allVideos = comps.flatMap((c) => c.videos.map((v) => ({ ...v, comp: c, vpd: viewsPerDay(v), vel: velocityPerHour(v) })));
  const viral = comps.flatMap((c) => {
    const med = median(c.videos.map((v) => viewsPerDay(v)).filter((x): x is number => x !== null));
    return c.videos.map((v) => ({ v, c, vpd: viewsPerDay(v), med })).filter((x) => x.med && x.vpd && x.vpd >= 3 * x.med && x.v.publishedAt && Date.now() - x.v.publishedAt.getTime() < 30 * 86400000);
  });
  return (
    <div>
      <PageHeader title="Theo dõi đối thủ" subtitle="Chỉ dùng dữ liệu công khai từ YouTube Data API. Không có (và không bịa) CTR, RPM, retention, doanh thu của đối thủ. Dùng để học xu hướng — không sao chép kịch bản/tài nguyên.">
        <div className="flex gap-2">
          {canEdit && hasKey && <ActionButton url="/api/competitors/sync" kind="primary">Đồng bộ tất cả</ActionButton>}
          {canEdit && <ActionButton url="/api/competitors/report" redirectTo="/ai">Tạo báo cáo thị trường (AI)</ActionButton>}
        </div>
      </PageHeader>
      {!hasKey && <Card className="mb-4 text-xs text-amber-500">Chưa cấu hình YOUTUBE_API_KEY trên server → chưa thể đồng bộ đối thủ. Xem API & OAuth.</Card>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {comps.map((c) => {
          const m = c.metrics;
          const d7 = m.length >= 2 && m[0].subscriberCount !== null && m[m.length - 1].subscriberCount !== null ? m[0].subscriberCount! - m[m.length - 1].subscriberCount! : null;
          return (
            <Card key={c.id}>
              <div className="flex items-center gap-2">
                {c.thumbnailUrl ? <img src={c.thumbnailUrl} alt="" className="h-9 w-9 rounded-full" /> : <div className="h-9 w-9 rounded-full bg-panel2" />}
                <div className="min-w-0 flex-1"><b className="block truncate">{c.name}</b><span className="text-xs text-muted">{c.handle ?? (c.youtubeChannelId ? "" : "Chưa có Channel ID")} {c.niche ? `· ${c.niche}` : ""}</span></div>
                {canEdit && hasKey && <ActionButton url="/api/competitors/sync" body={{ id: c.id }} className="text-xs">Sync</ActionButton>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center font-mono text-sm">
                <div><div>{c.hiddenSubscribers ? "Ẩn" : compact(c.subscriberCount)}</div><div className="text-[10px] text-muted">subs</div></div>
                <div><div>{compact(c.viewCount)}</div><div className="text-[10px] text-muted">views</div></div>
                <div><div>{num(c.videoCount)}</div><div className="text-[10px] text-muted">video</div></div>
              </div>
              <div className="mt-2 text-[11px] text-muted">
                {c.syncedAt ? `Đồng bộ: ${fmt(c.syncedAt, settings.displayTimezone)} · YouTube Data API` : "Chưa đồng bộ"}
                {d7 !== null && ` · Δsubs (${m.length} snapshot): ${d7 >= 0 ? "+" : ""}${num(d7)}`}
              </div>
              {c.lastError && <div className="mt-1 text-[11px] text-red-500">{c.lastError}</div>}
            </Card>
          );
        })}
      </div>
      <SectionTitle>Video đang tăng nhanh (≥3× trung vị views/ngày của kênh, đăng ≤30 ngày)</SectionTitle>
      {viral.length ? (
        <Table><thead><tr><Th>Kênh</Th><Th>Video</Th><Th className="text-right">Views</Th><Th className="text-right">Views/ngày</Th><Th className="text-right">× trung vị</Th></tr></thead>
          <tbody>{viral.map(({ v, c, vpd, med }) => <tr key={v.id}><Td>{c.name}</Td><Td><a className="hover:underline" target="_blank" rel="noreferrer" href={`https://www.youtube.com/watch?v=${v.youtubeVideoId}`}>{v.title}</a></Td><Td className="text-right font-mono">{compact(v.viewCount)}</Td><Td className="text-right font-mono">{compact(vpd)}</Td><Td className="text-right font-mono">{(vpd! / med!).toFixed(1)}×</Td></tr>)}</tbody></Table>
      ) : <Empty>Chưa phát hiện video tăng đột biến (hoặc chưa đồng bộ).</Empty>}
      <SectionTitle>Video mới nhất của đối thủ</SectionTitle>
      {allVideos.length ? (
        <Table><thead><tr><Th>Ngày đăng</Th><Th>Kênh</Th><Th>Tiêu đề</Th><Th className="text-right">Thời lượng</Th><Th className="text-right">Views</Th><Th className="text-right">Views/ngày</Th><Th className="text-right">Tốc độ (views/giờ)</Th></tr></thead>
          <tbody>{allVideos.sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)).slice(0, 60).map((v) => (
            <tr key={v.id}><Td className="whitespace-nowrap">{v.publishedAt ? fmt(v.publishedAt, settings.displayTimezone, "dd/MM/yyyy") : "—"}</Td><Td>{v.comp.name}</Td>
              <Td><a className="hover:underline" target="_blank" rel="noreferrer" href={`https://www.youtube.com/watch?v=${v.youtubeVideoId}`}>{v.title}</a> {v.durationSec !== null && v.durationSec <= 180 && <Badge>Shorts?</Badge>}</Td>
              <Td className="text-right font-mono">{duration(v.durationSec)}</Td><Td className="text-right font-mono">{compact(v.viewCount)}</Td><Td className="text-right font-mono">{compact(v.vpd)}</Td>
              <Td className="text-right font-mono">{v.vel === null ? <span className="text-muted" title="Cần ≥2 lần đồng bộ">N/A</span> : num(v.vel, 1)}</Td></tr>
          ))}</tbody></Table>
      ) : <Empty>Chưa có video. Đồng bộ để lấy 25 video gần nhất mỗi kênh.</Empty>}
      <SectionTitle>Danh sách đối thủ</SectionTitle>
      <ResourceManager resource="competitor" canWrite={ctx.can("content.edit")} createLabel="Thêm đối thủ" fields={[
        { name: "name", label: "Tên kênh", required: true }, { name: "url", label: "URL kênh", type: "url", help: "Dán https://www.youtube.com/@handle hoặc /channel/UC…" },
        { name: "youtubeChannelId", label: "Channel ID (UC…)" }, { name: "handle", label: "Handle (@…)" }, { name: "niche", label: "Ngách" }, { name: "notes", label: "Ghi chú", type: "textarea" },
      ]} />
    </div>
  );
}
