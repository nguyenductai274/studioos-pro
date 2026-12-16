import { cookies } from "next/headers";
import { requirePage, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NAV } from "@/lib/i18n";
import { viewChannel } from "@/lib/stealth";
import { Sidebar } from "@/components/shell/Sidebar";
import { TopBar } from "@/components/shell/TopBar";
import { ROLE_LABELS } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePage();
  const [channels, unread, demoWs, settings] = await Promise.all([
    prisma.channel.findMany({ where: channelWhere(ctx, { status: { not: "ARCHIVED" } }), orderBy: { sortOrder: "asc" }, include: { credential: { select: { status: true } } } }),
    prisma.notification.count({ where: { workspaceId: ctx.workspace.id, read: false } }),
    ctx.can("channels.manage") ? prisma.workspace.findMany({ where: { OR: [{ id: ctx.user.workspaceId }, { isDemo: true }] }, select: { id: true, name: true, isDemo: true } }) : Promise.resolve([]),
    getSettings(ctx.workspace.id),
  ]);
  const allowed = NAV.filter((n) => !("perm" in n) || ctx.can(n.perm)).map((n) => n.href) as string[];
  const lastSync = channels.map((c) => c.statsSyncedAt).filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null;
  return (
    <div className="flex min-h-screen">
      <Sidebar
        title={settings.workspaceTitle}
        lang={ctx.lang}
        allowed={allowed}
        lastSync={lastSync?.toISOString() ?? null}
        channels={channels.map((c) => {
          const v = viewChannel(c, ctx);
          return { id: c.id, code: c.code, name: v.displayName, color: c.color, avatarUrl: v.avatarUrl, viewCount: c.viewCount, subscriberCount: c.subscriberCount, oauth: c.credential?.status ?? "NONE", syncedAt: c.statsSyncedAt?.toISOString() ?? null };
        })}
      />
      <div className="min-w-0 flex-1">
        <TopBar
          initialDark={(await cookies()).get("sos_theme")?.value !== "light"}
          stealth={ctx.stealth}
          lang={ctx.lang}
          unread={unread}
          userName={ctx.stealth ? "••••" : ctx.user.name}
          role={ROLE_LABELS[ctx.role]}
          canSync={ctx.can("channels.manage")}
          workspaces={demoWs}
          currentWs={ctx.workspace.id}
          isDemo={ctx.workspace.isDemo}
        />
        <main className="mx-auto max-w-[1600px] p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
