"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Bell, EyeOff, Eye, Languages, LogOut, Moon, Plus, RefreshCw, Sun, FlaskConical } from "lucide-react";
import { api, setCookie, useToast } from "@/components/client";
import { bcls } from "@/components/ui";
import { cn } from "@/lib/format";
import { t, type Lang } from "@/lib/i18n";

export function TopBar({ stealth, lang, unread, userName, role, canSync, workspaces, currentWs, isDemo, initialDark }: {
  initialDark: boolean; stealth: boolean; lang: Lang; unread: number; userName: string; role: string; canSync: boolean;
  workspaces: { id: string; name: string; isDemo: boolean }[]; currentWs: string; isDemo: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [syncing, setSyncing] = useState(false);
  const [dark, setDark] = useState(initialDark);
  return (
    <>
      {isDemo && <div className="no-print bg-amber-500 px-4 py-1 text-center text-xs font-bold text-black">{t("demoBanner", lang)}</div>}
      <header className="no-print sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-line bg-bg/90 px-4 py-2 pl-14 backdrop-blur md:pl-4">
        {workspaces.length > 1 && (
          <select
            className="w-full rounded-lg border border-line bg-panel px-2 py-1.5 text-xs sm:w-auto sm:max-w-xs"
            value={currentWs}
            onChange={async (e) => { await api("/api/workspace/switch", "POST", { workspaceId: e.target.value }); window.location.href = "/"; }}
            title="Chuyển workspace (dữ liệu thật / Demo)"
          >
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.isDemo ? "🧪 " : ""}{w.name}</option>)}
          </select>
        )}
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <button
            className={bcls(stealth ? "green" : "ghost")}
            title="Stealth Mode: che tên kênh, avatar, ID, handle, link, Video ID, doanh thu trên mọi trang và file xuất"
            onClick={() => { setCookie("sos_stealth", stealth ? "0" : "1"); router.refresh(); }}
          >
            {stealth ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            <span className="hidden sm:inline">{stealth ? t("stealthOn", lang) : t("stealthOff", lang)}</span>
          </button>
          {canSync && (
            <button className={bcls("primary")} disabled={syncing} onClick={async () => {
              setSyncing(true);
              try {
                const r = await api<{ message: string }>("/api/sync", "POST", {});
                toast(r.message, "ok");
                router.refresh();
              } catch (e) { toast((e as Error).message, "err"); } finally { setSyncing(false); }
            }}>
              <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} /><span className="hidden sm:inline">{t("sync", lang)}</span>
            </button>
          )}
          <Link href="/content?new=1" className={bcls("purple")}><Plus className="h-4 w-4" /><span className="hidden sm:inline">{t("newProject", lang)}</span></Link>
          <Link href="/notifications" className="relative rounded-lg border border-line p-2 hover:bg-panel2" title="Thông báo">
            <Bell className="h-4 w-4" />
            {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
          </Link>
          <button className="rounded-lg border border-line p-2 hover:bg-panel2" title="Light/Dark" onClick={() => { setCookie("sos_theme", dark ? "light" : "dark"); document.documentElement.classList.toggle("dark", !dark); setDark(!dark); }}>
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button className="rounded-lg border border-line px-2 py-1.5 text-xs font-semibold hover:bg-panel2" title="Ngôn ngữ" onClick={() => { setCookie("sos_lang", lang === "vi" ? "en" : "vi"); router.refresh(); }}>
            <Languages className="mr-1 inline h-4 w-4" />{lang.toUpperCase()}
          </button>
          <div className="hidden text-right text-xs leading-tight lg:block"><div className="font-semibold">{userName}</div><div className="text-muted">{role}</div></div>
          <button className="rounded-lg border border-line p-2 hover:bg-panel2" title={t("logout", lang)} onClick={async () => { await api("/api/auth/logout", "POST"); window.location.href = "/login"; }}>
            <LogOut className="h-4 w-4" />
          </button>
          {isDemo && <FlaskConical className="h-4 w-4 text-amber-500" />}
        </div>
      </header>
    </>
  );
}
