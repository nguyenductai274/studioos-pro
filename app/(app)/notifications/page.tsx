import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fmt } from "@/lib/time";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/client";

const TONE = { INFO: "cyan", WARN: "yellow", ERROR: "red", SUCCESS: "green" } as const;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const settings = await getSettings(ctx.workspace.id);
  const rows = await prisma.notification.findMany({ where: { workspaceId: ctx.workspace.id, ...(sp.unread ? { read: false } : {}) }, orderBy: { createdAt: "desc" }, take: 200 });
  const unread = await prisma.notification.count({ where: { workspaceId: ctx.workspace.id, read: false } });
  return (
    <div>
      <PageHeader title="Thông báo" subtitle="Tạo bởi các job tự động hóa (trễ lịch, quota, OAuth, video tăng mạnh, báo cáo…).">
        {unread > 0 && <ActionButton url="/api/notifications" method="PATCH" body={{ all: true }}>Đánh dấu tất cả đã đọc ({unread})</ActionButton>}
      </PageHeader>
      <div className="mb-3 flex gap-2 text-xs"><Link className={`rounded-md border px-2 py-1 ${!sp.unread ? "border-red-500" : "border-line"}`} href="?">Tất cả</Link><Link className={`rounded-md border px-2 py-1 ${sp.unread ? "border-red-500" : "border-line"}`} href="?unread=1">Chưa đọc ({unread})</Link></div>
      {rows.length ? <div className="space-y-2">{rows.map((n) => (
        <Card key={n.id} className={`p-3 ${n.read ? "opacity-70" : ""}`}>
          <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[n.level as keyof typeof TONE] ?? "gray"}>{n.level}</Badge><b className="text-sm">{n.title}</b>{!n.read && <span className="h-2 w-2 rounded-full bg-red-500" />}<span className="ml-auto text-xs text-muted">{fmt(n.createdAt, settings.displayTimezone)}</span></div>
          {n.body && <p className="mt-1 whitespace-pre-wrap text-xs text-muted">{n.body}</p>}
          <div className="mt-1 flex gap-3 text-xs">{n.link && <Link className="text-cyan-500 hover:underline" href={n.link}>Mở →</Link>}{!n.read && <ActionButton url="/api/notifications" method="PATCH" body={{ id: n.id }} className="text-xs">Đã đọc</ActionButton>}</div>
        </Card>))}</div> : <Empty>Không có thông báo.</Empty>}
    </div>
  );
}
