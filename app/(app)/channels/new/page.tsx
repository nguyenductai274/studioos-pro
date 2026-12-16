import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CONFIG_FIELDS } from "@/lib/channel-schema";
import { Card, PageHeader } from "@/components/ui";
import { ChannelForm } from "@/components/ChannelForm";

export default async function NewChannel() {
  const ctx = await requirePage("channels.manage");
  const ws = ctx.workspace.id;
  const [groups, users, music] = await Promise.all([
    prisma.channelGroup.findMany({ where: { workspaceId: ws } }),
    prisma.user.findMany({ where: { workspaceId: ws, active: true }, select: { id: true, name: true } }),
    prisma.musicLibrary.findMany({ where: { workspaceId: ws }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Thêm kênh mới" subtitle="Không giới hạn số kênh. Số liệu YouTube sẽ được lấy khi đồng bộ — không nhập tay số liệu giả." />
      <Card><ChannelForm mode="create" groups={groups} users={users} music={music} configFields={CONFIG_FIELDS} canAssign={ctx.can("users.manage")} /></Card>
    </div>
  );
}
