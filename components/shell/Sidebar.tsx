"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { ChannelDot } from "@/components/ui";
import { cn, compact } from "@/lib/format";
import { NAV, type Lang } from "@/lib/i18n";

export type SideChannel = { id: string; code: string; name: string; color: string; avatarUrl: string | null; viewCount: number | null; subscriberCount: number | null; oauth: string; syncedAt: string | null };

export function Sidebar({ channels, lang, allowed, title, lastSync }: { channels: SideChannel[]; lang: Lang; allowed: string[]; title: string; lastSync: string | null }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem("sos_sidebar") === "1"), []);
  useEffect(() => setMobileOpen(false), [path]);
  const toggle = () => { localStorage.setItem("sos_sidebar", collapsed ? "0" : "1"); setCollapsed(!collapsed); };
  const items = NAV.filter((n) => allowed.includes(n.href));
  return (
    <>
      <button className="no-print fixed left-3 top-3 z-40 rounded-lg border border-line bg-panel p-2 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu"><Icons.Menu className="h-5 w-5" /></button>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={cn("no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line bg-panel transition-all md:sticky md:top-0 md:h-screen md:translate-x-0", collapsed ? "w-[68px]" : "w-64", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex items-center gap-2.5 border-b border-line p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white"><Icons.Play className="h-5 w-5 fill-white" /></div>
          {!collapsed && <div className="min-w-0"><div className="truncate text-sm font-bold">{title}</div><div className="truncate text-[10px] tracking-widest text-muted">MULTI-CHANNEL COMMAND</div></div>}
          <button onClick={toggle} className="ml-auto hidden rounded p-1 text-muted hover:bg-line md:block" title="Thu gọn / mở rộng">{collapsed ? <Icons.ChevronsRight className="h-4 w-4" /> : <Icons.ChevronsLeft className="h-4 w-4" />}</button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {items.map((n, i) => {
            const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[n.icon] ?? Icons.Circle;
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} title={n[lang]} className={cn("mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px]", active ? "bg-red-600/15 font-semibold text-red-500" : "text-fg/80 hover:bg-panel2")}>
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <><span className="w-5 font-mono text-[10px] text-muted">{String(NAV.indexOf(n) + 1).padStart(2, "0")}</span><span className="truncate">{n[lang]}</span></>}
                {collapsed && <span className="sr-only">{i}</span>}
              </Link>
            );
          })}
          {!collapsed && <div className="mb-1 mt-4 px-2 text-[10px] font-semibold tracking-widest text-muted">{lang === "vi" ? "KÊNH ĐANG HOẠT ĐỘNG" : "ACTIVE CHANNELS"}</div>}
          {channels.map((c) => (
            <Link key={c.id} href={`/channels/${c.id}`} title={c.name} className="mb-1 flex items-center gap-2 rounded-lg border border-line/60 bg-panel2/40 p-1.5 hover:bg-panel2">
              <ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={28} />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 truncate text-xs font-semibold">
                    {c.name}
                    <span title={`OAuth: ${c.oauth}`} className={cn("ml-auto h-1.5 w-1.5 shrink-0 rounded-full", c.oauth === "CONNECTED" ? "bg-green-500" : c.oauth === "NONE" ? "bg-slate-500" : "bg-amber-500")} />
                  </div>
                  <div className="truncate font-mono text-[10px] text-muted">{compact(c.viewCount)} views · {c.subscriberCount === null ? "N/A" : compact(c.subscriberCount)} sub</div>
                </div>
              )}
            </Link>
          ))}
        </nav>
        {!collapsed && (
          <div className="border-t border-line p-3 text-[10px] text-muted">
            <div className="flex items-center gap-1.5"><span className={cn("h-1.5 w-1.5 rounded-full", lastSync ? "bg-green-500" : "bg-slate-500")} />Đồng bộ gần nhất:</div>
            <div className="font-mono">{lastSync ? new Date(lastSync).toLocaleString("vi-VN") : "Chưa đồng bộ"}</div>
          </div>
        )}
      </aside>
    </>
  );
}
