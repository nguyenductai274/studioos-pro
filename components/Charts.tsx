"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Table as TableIcon, BarChart3 } from "lucide-react";

export type Series = { key: string; name: string; color: string };

const axis = { stroke: "rgb(var(--muted))", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = { background: "rgb(var(--panel2))", border: "1px solid rgb(var(--line))", borderRadius: 8, fontSize: 12, color: "rgb(var(--fg))" };
const fmtNum = (v: unknown) => (typeof v === "number" ? v.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : String(v ?? "N/A"));

function Frame({ children, table, height }: { children: React.ReactNode; table: React.ReactNode; height: number }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setAsTable(!asTable)} className="absolute -top-8 right-0 rounded p-1 text-muted hover:bg-line" title={asTable ? "Xem biểu đồ" : "Xem bảng dữ liệu"}>
        {asTable ? <BarChart3 className="h-4 w-4" /> : <TableIcon className="h-4 w-4" />}
      </button>
      {asTable ? <div className="max-h-[320px] overflow-auto text-xs">{table}</div> : <div style={{ height }}>{children}</div>}
    </div>
  );
}

function DataTable({ data, xKey, series }: { data: Record<string, unknown>[]; xKey: string; series: Series[] }) {
  return (
    <table className="w-full">
      <thead><tr><th className="p-1 text-left text-muted">{xKey}</th>{series.map((s) => <th key={s.key} className="p-1 text-right text-muted">{s.name}</th>)}</tr></thead>
      <tbody>{data.map((r, i) => <tr key={i} className="border-t border-line/50"><td className="p-1">{String(r[xKey])}</td>{series.map((s) => <td key={s.key} className="p-1 text-right font-mono">{fmtNum(r[s.key])}</td>)}</tr>)}</tbody>
    </table>
  );
}

export function LineSeriesChart({ data, xKey = "date", series, height = 260 }: { data: Record<string, unknown>[]; xKey?: string; series: Series[]; height?: number }) {
  return (
    <Frame height={height} table={<DataTable data={data} xKey={xKey} series={series} />}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="0" vertical={false} strokeOpacity={0.5} />
          <XAxis dataKey={xKey} {...axis} tickFormatter={(v) => String(v).slice(5)} minTickGap={20} />
          <YAxis {...axis} width={48} tickFormatter={(v) => Intl.NumberFormat("en", { notation: "compact" }).format(v)} />
          <Tooltip contentStyle={tooltipStyle} formatter={fmtNum} cursor={{ stroke: "rgb(var(--muted))", strokeWidth: 1 }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} iconType="plainline" />}
          {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "rgb(var(--panel))" }} connectNulls />)}
        </LineChart>
      </ResponsiveContainer>
    </Frame>
  );
}

export function BarsChart({ data, xKey = "name", series, height = 260, stacked, colorByRow }: { data: Record<string, unknown>[]; xKey?: string; series: Series[]; height?: number; stacked?: boolean; colorByRow?: string }) {
  return (
    <Frame height={height} table={<DataTable data={data} xKey={xKey} series={series} />}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke="rgb(var(--line))" vertical={false} strokeOpacity={0.5} />
          <XAxis dataKey={xKey} {...axis} interval={0} tick={{ fontSize: 10 }} />
          <YAxis {...axis} width={48} tickFormatter={(v) => Intl.NumberFormat("en", { notation: "compact" }).format(v)} />
          <Tooltip contentStyle={tooltipStyle} formatter={fmtNum} cursor={{ fill: "rgb(var(--line))", fillOpacity: 0.3 }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={stacked ? "a" : undefined} radius={stacked ? 0 : [4, 4, 0, 0]} maxBarSize={36} stroke="rgb(var(--panel))" strokeWidth={stacked ? 2 : 0}>
              {colorByRow && data.map((r, i) => <Cell key={i} fill={String(r[colorByRow] ?? s.color)} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Frame>
  );
}

export function DonutChart({ data, height = 220 }: { data: { name: string; value: number; color: string }[]; height?: number }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <Frame height={height} table={<DataTable data={data} xKey="name" series={[{ key: "value", name: "Giá trị", color: "" }]} />}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={1} stroke="rgb(var(--panel))" strokeWidth={2}>
            {data.map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${fmtNum(v)} (${total ? ((v / total) * 100).toFixed(1) : 0}%)`} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </Frame>
  );
}
