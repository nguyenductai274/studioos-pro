import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { requirePage, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { viewChannel, maskVideoId } from "@/lib/stealth";
import { lifecycleTimeline } from "@/lib/lifecycle";
import { CONFIG_FIELDS, MONETIZATION_LABEL } from "@/lib/channel-schema";
import { fmt, fmtDate, dateKey } from "@/lib/time";
import { duration, num } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { VERIFICATION_LABEL } from "@/lib/schedule-core";
import { Badge, bcls, Card, ChannelDot, Empty, PageHeader, Progress, SectionTitle, Stat, Table, Td, Th } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { ChannelForm } from "@/components/ChannelForm";
import { ProjectClock } from "@/components/ProjectClock";
import { LineSeriesChart } from "@/components/Charts";

export default async function ChannelDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage();
  const { id } = await params;
  const raw = await prisma.channel.findFirst({
    where: channelWhere(ctx, { id }),
    include: { credential: true, milestones: true, musicLibraries: { include: { musicLibrary: true } }, assignments: true, group: true, manager: true },
  });
  if (!raw) notFound();
  const c = viewChannel(raw, ctx);
  const settings = await getSettings(ctx.workspace.id);
  const tz = settings.displayTimezone;
  const [groups, users, music, videos, slots, metrics] = await Promise.all([
    prisma.channelGroup.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { workspaceId: ctx.workspace.id, active: true }, select: { id: true, name: true } }),
    prisma.musicLibrary.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true } }),
    prisma.video.findMany({ where: { channelId: id }, orderBy: { publishedAt: "desc" }, take: 20 }),
    prisma.scheduleSlot.findMany({ where: { channelId: id, scheduledAt: { gte: new Date(Date.now() - 7 * 86400000) } }, orderBy: { scheduledAt: "asc" }, take: 10, include: { videoProject: { select: { id: true, title: true } } } }),
    prisma.channelMetric.findMany({ where: { channelId: id }, orderBy: { date: "asc" }, take: 120 }),
  ]);
  const L = lifecycleTimeline(raw);
  const manage = ctx.can("channels.manage");
  const cfg = (raw.config ?? {}) as Record<string, unknown>;

  return (
    <div>
      <PageHeader title={c.displayName} subtitle={<span className="flex flex-wrap items-center gap-2"><ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={22} /><span className="font-mono">{c.youtubeChannelId}</span>{c.handle && <span>· {c.handle}</span>}{raw.languageNote && <Badge tone="yellow">{raw.languageNote}</Badge>}<Badge tone={raw.status === "ACTIVE" ? "green" : "gray"}>{raw.status}</Badge></span>}>
        <a href={c.link} target="_blank" rel="noreferrer" className={bcls("ghost")}>Kênh ↗</a>
        <a href={c.studio} target="_blank" rel="noreferrer" className={bcls("primary")}>YouTube Studio ↗</a>
        {manage && <ActionButton url="/api/sync" body={{ channelId: id }} kind="cyan">Sync kênh này</ActionButton>}
        {manage && <ActionButton url="/api/schedule/generate" body={{ channelId: id }}>Tạo lịch {settings.scheduleHorizonDays} ngày</ActionButton>}
        {manage && <Link href={`/integrations?connect=${id}`} className={bcls(raw.credential?.status === "CONNECTED" ? "ghost" : "green")}>{raw.credential?.status === "CONNECTED" ? "OAuth ✓" : "Kết nối OAuth"}</Link>}
      </PageHeader>
      {raw.lastSyncError && <Card className="mb-4 border-red-500/40 text-sm text-red-400">Lỗi đồng bộ gần nhất: {raw.lastSyncError}</Card>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Subscribers" value={raw.hiddenSubscribers ? "Ẩn" : num(raw.subscriberCount)} source={raw.statsSyncedAt ? `${raw.statsSource} · ${fmt(raw.statsSyncedAt, tz)}` : "Chưa đồng bộ"} accent={c.color} />
        <Stat label="Tổng lượt xem" value={num(raw.viewCount)} source={raw.statsSyncedAt ? raw.statsSource : "Chưa đồng bộ"} accent={c.color} />
        <Stat label="Số video" value={num(raw.videoCount)} source={raw.statsSyncedAt ? raw.statsSource : "Chưa đồng bộ"} accent={c.color} />
        <Stat label="Kiếm tiền" value={<span className="text-base">{MONETIZATION_LABEL[raw.monetizationStatus]}</span>} accent="#22c55e" href="/ypp" />
        <Stat label="OAuth" value={<span className="text-base">{raw.credential?.status ?? "Chưa kết nối"}</span>} sub={raw.credential?.lastError ?? (raw.credential?.verifiedChannelId ? "Đã xác minh Channel ID" : "")} accent="#06b6d4" href="/integrations" />
        <Stat label="Kho nhạc" value={<span className="text-sm">{raw.musicLibraries.map((m) => m.musicLibrary.url ? <a key={m.musicLibraryId} href={m.musicLibrary.url} target="_blank" rel="noreferrer" className="block text-cyan-500 hover:underline">{m.musicLibrary.name} ↗</a> : <span key={m.musicLibraryId} className="block">{m.musicLibrary.name}</span>)}{raw.musicLibraries.length === 0 && "—"}</span>} accent="#a855f7" />
      </div>

      <SectionTitle right={L.anchor?.source}>Vòng đời dự án</SectionTitle>
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <ProjectClock since={L.anchor?.at.toISOString() ?? null} />
          <div className="text-xs text-muted">Ngày tạo kênh: <b>{fmtDate(raw.createdDate)}</b> · Nhận kênh: <b>{fmtDate(raw.receivedDate)}</b> · Bắt đầu đăng: <b>{fmtDate(raw.startPostingDate)}</b> · Hồ sơ: <b>{raw.receiveProfile ?? "—"}</b> · Net: <b>{raw.netName ?? "—"}</b> · Thương hiệu: <b>{ctx.stealth ? "•••" : raw.brandName ?? "Chưa cập nhật"}</b></div>
        </div>
        <div className="mt-4"><Progress value={L.pct90} color={c.color} /></div>
        <div className="mt-2 grid grid-cols-5 text-[11px]">
          {L.checkpoints.map((k) => <div key={k.key} className={k.reached ? "text-green-500" : "text-muted"}>{k.reached ? "✓" : "○"} {k.label}<div className="font-mono">{k.at ? fmt(k.at, tz, "dd/MM/yy") : ""}</div></div>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {L.milestones.map((m) => (
            <div key={m.key} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs" title={m.source ?? ""}>
              {m.reached ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Circle className="h-4 w-4 text-muted" />}
              {m.label}{m.at && <span className="font-mono text-muted">· {fmt(m.at, tz, "dd/MM/yyyy")}</span>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">Mốc 90 ngày chỉ để theo dõi, không đồng nghĩa đạt YPP. Mốc subscribers được ghi theo ngày snapshot đầu tiên phát hiện.</p>
      </Card>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="mb-8 font-semibold">Lịch sử subscribers (snapshot)</div>
          {metrics.length > 1 ? <LineSeriesChart data={metrics.map((m) => ({ date: dateKey(m.date), subs: m.subscriberCount }))} series={[{ key: "subs", name: "Subscribers", color: c.color }]} height={220} /> : <Empty>Cần ít nhất 2 snapshot ngày.</Empty>}
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between font-semibold">Lịch đăng sắp tới <Link href={`/schedule?channel=${id}`} className="text-xs text-cyan-500">Mở lịch →</Link></div>
          {slots.length === 0 ? <Empty>Chưa có lịch. Bấm “Tạo lịch”.</Empty> : (
            <ul className="space-y-1.5 text-sm">{slots.map((s) => (
              <li key={s.id} className="flex items-center gap-2"><span className="w-36 font-mono text-xs">{fmt(s.scheduledAt, tz, "EEE dd/MM HH:mm")}</span><span className="flex-1 truncate">{s.videoProject ? <Link href={`/content/${s.videoProject.id}`} className="hover:underline">{s.videoProject.title}</Link> : <span className="text-muted">Chưa gắn dự án</span>}</span>{s.isManual && <Badge>Chỉnh tay</Badge>}<Badge tone={s.verification === "ON_TIME" ? "green" : s.verification === "MISSED" ? "red" : s.verification === "LATE" ? "yellow" : "gray"}>{VERIFICATION_LABEL[s.verification]}</Badge></li>
            ))}</ul>
          )}
        </Card>
      </div>

      <SectionTitle>Video gần đây (YouTube Data API)</SectionTitle>
      {videos.length === 0 ? <Empty>Chưa đồng bộ video.</Empty> : (
        <Table>
          <thead><tr><Th>Video</Th><Th>Video ID</Th><Th>Đăng lúc</Th><Th>Thời lượng</Th><Th>Loại</Th><Th>Views</Th><Th>Likes</Th><Th>Comments</Th></tr></thead>
          <tbody>{videos.map((v) => (
            <tr key={v.id}><Td className="max-w-md">{ctx.stealth ? "Video ẩn danh" : v.title}</Td><Td className="font-mono text-xs">{maskVideoId(v.youtubeVideoId, ctx.stealth)}</Td><Td className="whitespace-nowrap">{fmt(v.publishedAt, tz)}</Td><Td>{duration(v.durationSec)}</Td><Td>{v.isShort ? <Badge>Shorts*</Badge> : <Badge tone="blue">Long</Badge>}</Td><Td className="font-mono">{num(v.viewCount)}</Td><Td className="font-mono">{num(v.likeCount)}</Td><Td className="font-mono">{num(v.commentCount)}</Td></tr>
          ))}</tbody>
        </Table>
      )}

      <SectionTitle>Thông tin quản lý & cấu hình</SectionTitle>
      <Card>
        {manage && ctx.stealth ? (
          <p className="text-sm text-muted">Đang bật chế độ Ẩn danh — tắt Ẩn danh để xem/chỉnh sửa thông tin quản lý (tránh lộ tên, ID, thương hiệu khi chia sẻ màn hình).</p>
        ) : manage ? (
          <ChannelForm
            mode="edit"
            stealth={ctx.stealth}
            groups={groups}
            users={users}
            music={music}
            configFields={CONFIG_FIELDS}
            canAssign={ctx.can("users.manage")}
            initial={{
              ...raw,
              createdDate: raw.createdDate ? dateKey(raw.createdDate) : "",
              receivedDate: raw.receivedDate ? dateKey(raw.receivedDate) : "",
              startPostingDate: raw.startPostingDate ? dateKey(raw.startPostingDate) : "",
              createdAt: undefined, updatedAt: undefined, statsSyncedAt: undefined, credential: undefined, milestones: undefined, group: undefined, manager: undefined,
              musicLibraries: undefined, assignments: undefined,
              musicLibraryIds: raw.musicLibraries.map((m) => m.musicLibraryId),
              assigneeIds: raw.assignments.map((a) => a.userId),
              config: cfg,
            }}
          />
        ) : <p className="text-sm text-muted">Bạn chỉ có quyền xem.</p>}
      </Card>
      {ctx.can("settings.manage") && (
        <div className="mt-4 flex justify-end">
          <ActionButton url={`/api/channels/${id}`} method="DELETE" kind="danger" confirm="XÓA HẲN kênh và toàn bộ dữ liệu liên quan (video, lịch, snapshot)? Thao tác không thể hoàn tác. Nên dùng Lưu trữ." redirectTo="/channels">Xóa kênh</ActionButton>
        </div>
      )}
    </div>
  );
}
