import Link from "next/link";
import { Plus } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels } from "@/lib/metrics";
import { fmtDate } from "@/lib/time";
import { num } from "@/lib/format";
import { MONETIZATION_LABEL } from "@/lib/channel-schema";
import { Badge, bcls, ChannelDot, PageHeader, SectionTitle, Table, Td, Th } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { ResourceManager } from "@/components/ResourceManager";

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const all = await loadChannels(ctx, true);
  const channels = all.filter((c) => (sp.archived ? c.raw.status === "ARCHIVED" : c.raw.status !== "ARCHIVED"));
  const groups = await prisma.channelGroup.findMany({ where: { workspaceId: ctx.workspace.id }, include: { _count: { select: { channels: true } } } });
  const manage = ctx.can("channels.manage");
  return (
    <div>
      <PageHeader title="Quản lý kênh" subtitle={`${channels.length} kênh ${sp.archived ? "đã lưu trữ" : "đang quản lý"} · Channel ID là khóa định danh duy nhất`}>
        <Link href={sp.archived ? "/channels" : "/channels?archived=1"} className={bcls("ghost")}>{sp.archived ? "Kênh đang hoạt động" : `Đã lưu trữ (${all.filter((c) => c.raw.status === "ARCHIVED").length})`}</Link>
        {manage && <Link href="/channels/new" className={bcls("primary")}><Plus className="h-4 w-4" />Thêm kênh</Link>}
      </PageHeader>
      <Table>
        <thead><tr><Th>Kênh</Th><Th>Channel ID</Th><Th>Net</Th><Th>Chủ đề / Nhóm</Th><Th>Tần suất</Th><Th>Bắt đầu đăng</Th><Th>Nhận kênh</Th><Th>Hồ sơ</Th><Th>Kho nhạc</Th><Th>Subs / Views</Th><Th>OAuth</Th><Th>Kiếm tiền</Th><Th /></tr></thead>
        <tbody>
          {channels.map((c) => (
            <tr key={c.id} className="hover:bg-panel2/50">
              <Td><Link href={`/channels/${c.id}`} className="flex items-center gap-2 font-medium hover:underline"><ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={26} />{c.displayName}</Link>{c.raw.languageNote && <div className="mt-0.5 text-[11px] text-amber-500">{c.raw.languageNote}</div>}</Td>
              <Td className="font-mono text-xs">{c.youtubeChannelId}</Td>
              <Td>{c.raw.netName ?? "—"}</Td>
              <Td>{c.raw.topic ?? "Chưa cập nhật"}{c.raw.group && <div><Badge className="mt-1">{c.raw.group.name}</Badge></div>}</Td>
              <Td className="whitespace-nowrap">{c.raw.frequencyLabel ?? c.raw.frequencyType}</Td>
              <Td className="whitespace-nowrap">{fmtDate(c.raw.startPostingDate)}</Td>
              <Td className="whitespace-nowrap">{fmtDate(c.raw.receivedDate)}</Td>
              <Td>{c.raw.receiveProfile ?? "—"}</Td>
              <Td>{c.raw.musicLibraries.map((m) => <Badge key={m.musicLibraryId} className="mr-1">{m.musicLibrary.name}</Badge>)}</Td>
              <Td className="whitespace-nowrap font-mono text-xs">{c.raw.hiddenSubscribers ? "ẩn" : num(c.raw.subscriberCount)} / {num(c.raw.viewCount)}</Td>
              <Td><Badge tone={c.raw.credential?.status === "CONNECTED" ? "green" : c.raw.credential ? "yellow" : "gray"}>{c.raw.credential?.status ?? "Chưa kết nối"}</Badge></Td>
              <Td><Badge tone={c.raw.monetizationStatus === "MONETIZED" ? "green" : "gray"}>{MONETIZATION_LABEL[c.raw.monetizationStatus]}</Badge></Td>
              <Td className="whitespace-nowrap">
                {manage && (c.raw.status === "ARCHIVED"
                  ? <ActionButton url={`/api/channels/${c.id}`} method="PATCH" body={{ status: "ACTIVE" }} className="px-2 py-1 text-xs">Khôi phục</ActionButton>
                  : <ActionButton url={`/api/channels/${c.id}`} method="PATCH" body={{ status: "ARCHIVED" }} confirm="Lưu trữ kênh này? Dữ liệu được giữ nguyên." className="px-2 py-1 text-xs">Lưu trữ</ActionButton>)}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <SectionTitle>Nhóm kênh</SectionTitle>
      <div className="mb-3 flex flex-wrap gap-2">{groups.map((g) => <Badge key={g.id} tone="blue">{g.name} · {g._count.channels} kênh</Badge>)}</div>
      <ResourceManager resource="channelGroup" canWrite={manage} createLabel="Thêm nhóm" fields={[{ name: "name", label: "Tên nhóm", required: true }, { name: "color", label: "Màu (#hex)" }]} />
    </div>
  );
}
