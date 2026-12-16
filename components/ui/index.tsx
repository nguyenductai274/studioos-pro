import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/format";

export function Card({ children, className, accent }: { children: ReactNode; className?: string; accent?: string }) {
  return (
    <div className={cn("rounded-xl border border-line bg-panel p-4 relative", className)} style={accent ? { borderTop: `2px solid ${accent}` } : undefined}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-6 flex items-center justify-between gap-2">
      <h2 className="text-base font-semibold">{children}</h2>
      {right && <div className="text-xs text-muted">{right}</div>}
    </div>
  );
}

const TONES: Record<string, string> = {
  gray: "bg-slate-500/15 text-slate-400 border-slate-500/30",
  green: "bg-green-500/15 text-green-500 border-green-500/30",
  yellow: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  red: "bg-red-500/15 text-red-500 border-red-500/30",
  cyan: "bg-cyan-500/15 text-cyan-500 border-cyan-500/30",
  purple: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  blue: "bg-blue-500/15 text-blue-400 border-blue-500/30",
};

export function Badge({ children, tone = "gray", className, title }: { children: ReactNode; tone?: keyof typeof TONES | string; className?: string; title?: string }) {
  return <span title={title} className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium", TONES[tone] ?? TONES.gray, className)}>{children}</span>;
}

export function Stat({ label, value, sub, source, accent, href }: { label: string; value: ReactNode; sub?: ReactNode; source?: ReactNode; accent?: string; href?: string }) {
  const body = (
    <Card accent={accent} className="h-full">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-2 font-mono text-2xl font-bold">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
      {source && <div className="mt-2 border-t border-line pt-1.5 text-[10px] text-muted">{source}</div>}
    </Card>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}

export function Progress({ value, color = "#ef4444", marker }: { value: number | null; color?: string; marker?: number }) {
  return (
    <div className="relative h-1.5 w-full overflow-visible rounded-full bg-line">
      <div className="h-full rounded-full" style={{ width: `${Math.max(value ?? 0, value ? 1.5 : 0)}%`, background: color }} />
      {marker !== undefined && <div className="absolute -top-1 h-3.5 w-0.5 bg-fg/50" style={{ left: `${marker}%` }} />}
    </div>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Source({ children }: { children: ReactNode }) {
  return <span className="text-[10px] text-muted">Nguồn: {children}</span>;
}

export function ChannelDot({ color, code, avatar, size = 32 }: { color: string; code: string; avatar?: string | null; size?: number }) {
  if (avatar)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatar} alt="" width={size} height={size} className="shrink-0 rounded-full border-2" style={{ borderColor: color, width: size, height: size }} />;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs font-bold" style={{ borderColor: color, color, width: size, height: size }}>
      {code}
    </span>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-x-auto rounded-xl border border-line", className)}><table className="w-full text-sm">{children}</table></div>;
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn("whitespace-nowrap border-b border-line bg-panel2 px-3 py-2 text-left text-xs font-semibold text-muted", className)}>{children}</th>;
}
export function Td({ children, className, colSpan, title }: { children?: ReactNode; className?: string; colSpan?: number; title?: string }) {
  return <td colSpan={colSpan} title={title} className={cn("border-b border-line/60 px-3 py-2 align-top", className)}>{children}</td>;
}

export const btn = {
  base: "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed",
  primary: "bg-red-600 text-white hover:bg-red-500",
  ghost: "border border-line bg-panel2 hover:bg-line",
  green: "bg-emerald-600 text-white hover:bg-emerald-500",
  purple: "bg-purple-600 text-white hover:bg-purple-500",
  cyan: "bg-cyan-600 text-white hover:bg-cyan-500",
  danger: "border border-red-500/40 text-red-500 hover:bg-red-500/10",
};
export function bcls(kind: keyof typeof btn = "ghost", extra?: string) {
  return cn(btn.base, btn[kind], extra);
}

export const inputCls = "w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-sm outline-none focus:border-red-500/60";
export const selectCls = "w-auto rounded-lg border border-line bg-bg px-2.5 py-1.5 text-sm outline-none focus:border-red-500/60";
