"use client";
import * as React from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps,
} from "recharts";
import { Table2, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];

export interface SeriesDef { key: string; label: string; color?: string }

const axisProps = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;

function ChartTooltip({ active, payload, label, unit }: Partial<TooltipContentProps<number, string>> & { unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-surface px-2.5 py-1.5 text-xs shadow-lg">
      <div className="mb-1 font-medium">{label}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2">
          <span className="size-2 rounded-sm" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">{p.value}{unit ? ` ${unit}` : ""}</span>
        </div>
      ))}
    </div>
  );
}

/** Card wrapper with a chart / table toggle so data is never colour-only. */
export function ChartCard({
  title, description, data, xKey, series, children, empty, className,
}: {
  title: string; description?: string; data: Record<string, string | number>[]; xKey: string; series: SeriesDef[];
  children: React.ReactNode; empty?: boolean; className?: string;
}) {
  const [table, setTable] = React.useState(false);
  return (
    <section className={cn("rounded-lg border bg-surface shadow-card", className)}>
      <div className="flex items-start justify-between gap-2 px-4 pt-3">
        <div>
          <h3 className="text-sm font-medium">{title}</h3>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {!empty ? (
          <button onClick={() => setTable((t) => !t)} className="rounded p-1 text-muted-foreground hover:bg-muted cursor-pointer" aria-label={table ? "Show chart" : "Show table"}>
            {table ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
          </button>
        ) : null}
      </div>
      <div className="px-2 pb-3 pt-2">
        {empty ? (
          <div className="grid h-48 place-items-center text-xs text-muted-foreground">No data yet — it will appear as you log progress.</div>
        ) : table ? (
          <div className="max-h-60 overflow-auto px-2 scroll-thin">
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground"><tr><th className="py-1 font-medium">{xKey}</th>{series.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}</tr></thead>
              <tbody>{data.map((d, i) => <tr key={i} className="border-t"><td className="py-1">{d[xKey]}</td>{series.map((s) => <td key={s.key} className="py-1 text-right tabular-nums">{d[s.key]}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : children}
      </div>
    </section>
  );
}

export function SimpleBarChart({ data, xKey, series, height = 200, stacked, unit, horizontal, max }: {
  data: Record<string, string | number>[]; xKey: string; series: SeriesDef[]; height?: number; stacked?: boolean; unit?: string; horizontal?: boolean; max?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 4, right: 8, left: horizontal ? 8 : -16, bottom: 0 }} barCategoryGap="25%">
        <CartesianGrid stroke="var(--grid)" vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" {...axisProps} allowDecimals={false} domain={max ? [0, max] : undefined} />
            <YAxis type="category" dataKey={xKey} {...axisProps} width={140} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} {...axisProps} interval="preserveStartEnd" minTickGap={8} />
            <YAxis {...axisProps} allowDecimals={false} domain={max ? [0, max] : undefined} />
          </>
        )}
        <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltip unit={unit} />} />
        {series.length > 1 ? <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }} /> : null}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color ?? SERIES[i]} stackId={stacked ? "a" : undefined}
            stroke="var(--surface)" strokeWidth={stacked ? 1 : 0}
            radius={stacked ? (i === series.length - 1 ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0) : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={28} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleLineChart({ data, xKey, series, height = 200, unit, yDomain }: {
  data: Record<string, string | number>[]; xKey: string; series: SeriesDef[]; height?: number; unit?: string; yDomain?: [number, number];
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey={xKey} {...axisProps} interval="preserveStartEnd" minTickGap={12} />
        <YAxis {...axisProps} allowDecimals={false} domain={yDomain} />
        <Tooltip cursor={{ stroke: "var(--border-strong)" }} content={<ChartTooltip unit={unit} />} />
        {series.length > 1 ? <Legend iconType="plainline" iconSize={10} wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }} /> : null}
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES[i]} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Tiny horizontal segmented bar for difficulty mixes etc. */
export function SegmentBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div>
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
        {total > 0 ? parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />
        )) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: p.color }} />{p.label} <span className="tabular-nums text-foreground">{p.value}</span></span>
        ))}
      </div>
    </div>
  );
}
