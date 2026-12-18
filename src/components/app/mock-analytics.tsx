"use client";
import { useData } from "@/lib/store";
import { formatDate } from "@/lib/logic/dates";
import type { MockMode, MockResult } from "@/lib/types";
import { Stat } from "./page";
import { ChartCard, SimpleBarChart, SimpleLineChart } from "./charts";
import { pct } from "@/lib/utils";

export const RESULT_SCORE: Record<MockResult, number> = { "Strong Pass": 4, Pass: 3, Borderline: 2, Fail: 1 };
const MODES: { id: MockMode; label: string }[] = [{ id: "dsa", label: "DSA" }, { id: "lld", label: "LLD" }, { id: "hld", label: "HLD" }];

export function MockAnalytics() {
  const mocks = useData((s) => s.mocks);
  const passed = mocks.filter((m) => m.result === "Pass" || m.result === "Strong Pass").length;
  const timed = mocks.filter((m) => m.time_taken_minutes);
  const avgTime = timed.length ? Math.round(timed.reduce((s, m) => s + (m.time_taken_minutes ?? 0), 0) / timed.length) : 0;
  const trend = mocks.map((m, i) => ({ label: `${formatDate(m.interview_date, "d MMM")} #${i + 1}`, score: RESULT_SCORE[m.result], self: m.self_score ?? 0 }));
  const byMode = MODES.map((md) => {
    const ms = mocks.filter((m) => m.mode === md.id);
    return { mode: md.label, total: ms.length, passed: ms.filter((m) => m.result === "Pass" || m.result === "Strong Pass").length, rate: ms.length ? pct(ms.filter((m) => m.result === "Pass" || m.result === "Strong Pass").length, ms.length) : 0 };
  });
  const results = (["Strong Pass", "Pass", "Borderline", "Fail"] as MockResult[]).map((r) => ({ result: r, count: mocks.filter((m) => m.result === r).length }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Mock interviews" value={mocks.length} />
        <Stat label="Pass rate" value={mocks.length ? `${pct(passed, mocks.length)}%` : "—"} />
        <Stat label="Avg time" value={avgTime ? `${avgTime}m` : "—"} />
        <Stat label="Last 3 avg" value={mocks.length ? (mocks.slice(-3).reduce((s, m) => s + RESULT_SCORE[m.result], 0) / Math.min(3, mocks.length)).toFixed(1) : "—"} sub="1 = Fail … 4 = Strong Pass" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Performance trend" description="Result score per interview (1 Fail – 4 Strong Pass)" data={trend} xKey="label" series={[{ key: "score", label: "Result" }, { key: "self", label: "Self-score" }]} empty={!trend.length}>
          <SimpleLineChart data={trend} xKey="label" series={[{ key: "score", label: "Result" }]} yDomain={[0, 4]} />
        </ChartCard>
        <ChartCard title="By interview type" data={byMode} xKey="mode" series={[{ key: "passed", label: "Passed" }, { key: "total", label: "Total" }, { key: "rate", label: "Pass %" }]} empty={!mocks.length}>
          <SimpleBarChart data={byMode.map((b) => ({ mode: b.mode, passed: b.passed, other: b.total - b.passed }))} xKey="mode" series={[{ key: "passed", label: "Passed" }, { key: "other", label: "Not passed", color: "var(--border-strong)" }]} stacked />
        </ChartCard>
        <ChartCard title="Result distribution" data={results} xKey="result" series={[{ key: "count", label: "Interviews" }]} empty={!mocks.length}>
          <SimpleBarChart data={results} xKey="result" series={[{ key: "count", label: "Interviews" }]} />
        </ChartCard>
      </div>
    </div>
  );
}
