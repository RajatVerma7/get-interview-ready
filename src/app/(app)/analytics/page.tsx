"use client";
import * as React from "react";
import { useData, visibleProblems } from "@/lib/store";
import { useToday } from "@/lib/hooks";
import { addDays } from "@/lib/logic/dates";
import { streaks } from "@/lib/logic/plan";
import { revisionSuccessRate } from "@/lib/logic/revisions";
import { averageMinutesByDifficulty, dailySeries, difficultyStats, monthlySeries, platformStats, topicCompletion, weeklySeries } from "@/lib/logic/analytics";
import { itemStats } from "@/lib/logic/tracks";
import { TRACKS, itemsOfTrack } from "@/content";
import { PageHeader, Stat } from "@/components/app/page";
import { ChartCard, SimpleBarChart, SimpleLineChart } from "@/components/app/charts";
import { ITEM_STATUSES, ITEM_STATUS_LABEL } from "@/components/app/badges";
import { MockAnalytics } from "@/components/app/mock-analytics";
import { NativeSelect } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMinutes, pct } from "@/lib/utils";

export default function AnalyticsPage() {
  return (
    <div>
      <PageHeader title="Analytics" description="Every number here is computed from your saved progress — nothing is estimated or synced." />
      <Tabs defaultValue="dsa">
        <TabsList>
          <TabsTrigger value="dsa">DSA</TabsTrigger>
          {TRACKS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.short}</TabsTrigger>)}
          <TabsTrigger value="mocks">Mock interviews</TabsTrigger>
        </TabsList>
        <TabsContent value="dsa"><DsaAnalytics /></TabsContent>
        {TRACKS.map((t) => <TabsContent key={t.id} value={t.id}><TrackAnalytics trackId={t.id} /></TabsContent>)}
        <TabsContent value="mocks"><MockAnalytics /></TabsContent>
      </Tabs>
    </div>
  );
}

function DsaAnalytics() {
  const state = useData();
  const { activity, progress, topics, revisions } = state;
  const today = useToday();
  const [range, setRange] = React.useState(30);
  const problems = visibleProblems(state);
  const daily = dailySeries(activity, addDays(today, -(range - 1)), today);
  const weekly = weeklySeries(activity, today, 12);
  const monthly = monthlySeries(activity);
  const topicRows = topicCompletion(problems, progress, topics);
  const diff = difficultyStats(problems, progress);
  const plat = platformStats(problems, progress);
  const avgByDiff = averageMinutesByDifficulty(problems, progress);
  const dsaRevs = revisions.filter((r) => r.problem_id);
  const rev = revisionSuccessRate(dsaRevs);
  const st = streaks(activity, today);
  const solvedTimed = Object.values(progress).filter((p) => (p.status === "solved" || p.status === "mastered") && p.time_taken_minutes);
  const avg = solvedTimed.length ? Math.round(solvedTimed.reduce((s, p) => s + (p.time_taken_minutes ?? 0), 0) / solvedTimed.length) : 0;
  const totalMinutes = activity.reduce((s, a) => s + a.minutes_studied, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Current streak" value={`${st.current}d`} />
        <Stat label="Longest streak" value={`${st.longest}d`} />
        <Stat label="Avg time / problem" value={avg ? `${avg}m` : "—"} sub={`${solvedTimed.length} timed solves`} />
        <Stat label="Revision success" value={rev.passed + rev.failed ? `${rev.rate}%` : "—"} sub={`${rev.passed} passed · ${rev.failed} failed`} />
        <Stat label="DSA study time" value={formatMinutes(totalMinutes)} />
      </div>
      <div className="flex justify-end">
        <NativeSelect value={range} onChange={(e) => setRange(Number(e.target.value))} aria-label="Date range">
          <option value={14}>Last 14 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
        </NativeSelect>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Problems solved per day" data={daily} xKey="label" series={[{ key: "solved", label: "Solved" }, { key: "attempted", label: "Attempted" }]} empty={!daily.some((d) => d.solved || d.attempted)}>
          <SimpleBarChart data={daily} xKey="label" series={[{ key: "solved", label: "Solved" }, { key: "attempted", label: "Attempted" }]} stacked />
        </ChartCard>
        <ChartCard title="Weekly progress" description="Last 12 weeks" data={weekly} xKey="label" series={[{ key: "solved", label: "Solved" }, { key: "revisions", label: "Revisions" }]} empty={!weekly.some((w) => w.solved || w.revisions)}>
          <SimpleLineChart data={weekly} xKey="label" series={[{ key: "solved", label: "Solved" }, { key: "revisions", label: "Revisions" }]} />
        </ChartCard>
        <ChartCard title="Monthly progress" data={monthly} xKey="label" series={[{ key: "solved", label: "Solved" }, { key: "hours", label: "Hours" }]} empty={!monthly.length}>
          <SimpleBarChart data={monthly} xKey="label" series={[{ key: "solved", label: "Solved" }]} />
        </ChartCard>
        <ChartCard title="Topic-wise completion" data={topicRows.map((t) => ({ topic: t.name, solved: t.solved, total: t.total, percent: t.percent }))} xKey="topic" series={[{ key: "percent", label: "% solved" }, { key: "solved", label: "Solved" }, { key: "total", label: "Total" }]}>
          <SimpleBarChart horizontal height={320} data={topicRows.map((t) => ({ topic: t.name, percent: t.percent }))} xKey="topic" series={[{ key: "percent", label: "% solved" }]} unit="%" max={100} />
        </ChartCard>
        <ChartCard title="Difficulty-wise success rate" description="Solved ÷ problems you've tried" data={diff.map((d) => ({ difficulty: d.difficulty, rate: d.successRate, tried: d.tried, solved: d.solved }))} xKey="difficulty" series={[{ key: "rate", label: "Success %" }, { key: "tried", label: "Tried" }, { key: "solved", label: "Solved" }]} empty={!diff.some((d) => d.tried)}>
          <SimpleBarChart data={diff.map((d) => ({ difficulty: d.difficulty, rate: d.successRate }))} xKey="difficulty" series={[{ key: "rate", label: "Success %" }]} unit="%" max={100} />
        </ChartCard>
        <ChartCard title="LeetCode vs GeeksforGeeks" description="Solved by problem source" data={plat} xKey="source" series={[{ key: "solved", label: "Solved" }, { key: "total", label: "Total" }]}>
          <SimpleBarChart data={plat.map((p) => ({ source: p.source, solved: p.solved, remaining: p.total - p.solved }))} xKey="source" series={[{ key: "solved", label: "Solved" }, { key: "remaining", label: "Remaining", color: "var(--border-strong)" }]} stacked />
        </ChartCard>
        <ChartCard title="Average time per problem" description="Minutes, solved problems with a logged time" data={avgByDiff} xKey="difficulty" series={[{ key: "minutes", label: "Avg minutes" }, { key: "n", label: "Samples" }]} empty={!avgByDiff.some((d) => d.n)}>
          <SimpleBarChart data={avgByDiff} xKey="difficulty" series={[{ key: "minutes", label: "Avg minutes" }]} unit="min" />
        </ChartCard>
        <ChartCard title="Revision outcomes" data={[{ outcome: "Passed", count: rev.passed }, { outcome: "Failed", count: rev.failed }, { outcome: "Skipped", count: dsaRevs.filter((r) => r.outcome === "skipped").length }]} xKey="outcome" series={[{ key: "count", label: "Revisions" }]} empty={!(rev.passed + rev.failed)}>
          <SimpleBarChart data={[{ outcome: "Passed", count: rev.passed }, { outcome: "Failed", count: rev.failed }, { outcome: "Skipped", count: dsaRevs.filter((r) => r.outcome === "skipped").length }]} xKey="outcome" series={[{ key: "count", label: "Revisions" }]} />
        </ChartCard>
      </div>
    </div>
  );
}

function TrackAnalytics({ trackId }: { trackId: string }) {
  const { itemProgress, revisions, activity } = useData();
  const today = useToday();
  const track = TRACKS.find((t) => t.id === trackId)!;
  const items = itemsOfTrack(trackId);
  const stat = itemStats(items.map((i) => i.id), itemProgress);
  const byModule = track.modules.map((m) => {
    const s = itemStats(m.items.map((i) => i.id), itemProgress);
    return { module: m.name.replace(/^Phase \d+ · /, ""), completed: s.completed, remaining: s.total - s.completed, percent: s.percent };
  });
  const statusDist = ITEM_STATUSES.map((s) => ({ status: ITEM_STATUS_LABEL[s], count: items.filter((i) => (itemProgress[i.id]?.status ?? "not_started") === s).length }));
  const confDist = [1, 2, 3, 4, 5].map((c) => ({ confidence: `${c}`, count: items.filter((i) => itemProgress[i.id]?.confidence === c).length }));
  const ids = new Set(items.map((i) => i.id));
  const rev = revisionSuccessRate(revisions.filter((r) => r.item_id && ids.has(r.item_id)));
  // completions per week from completed_at
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const end = addDays(today, -7 * (11 - i));
    const start = addDays(end, -6);
    const n = items.filter((it) => { const c = itemProgress[it.id]?.completed_at?.slice(0, 10); return c && c >= start && c <= end; }).length;
    return { label: start.slice(5), completed: n };
  });
  const designHours = Math.round((activity.reduce((s, a) => s + a.design_minutes, 0) / 60) * 10) / 10;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Completed" value={`${stat.completed}/${stat.total}`} sub={`${stat.percent}%`} />
        <Stat label="In progress" value={stat.inProgress} />
        <Stat label="Needs revision" value={stat.needsRevision} tone={stat.needsRevision ? "warning" : undefined} />
        <Stat label="Time on this track" value={formatMinutes(stat.minutes)} sub={`${designHours}h design time overall`} />
        <Stat label="Avg confidence" value={stat.avgConfidence ?? "—"} sub={`revision success ${rev.passed + rev.failed ? `${rev.rate}%` : "—"}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Completion by module" data={byModule} xKey="module" series={[{ key: "completed", label: "Completed" }, { key: "remaining", label: "Remaining" }, { key: "percent", label: "%" }]}>
          <SimpleBarChart horizontal stacked height={Math.max(160, byModule.length * 44)} data={byModule} xKey="module" series={[{ key: "completed", label: "Completed" }, { key: "remaining", label: "Remaining", color: "var(--border-strong)" }]} />
        </ChartCard>
        <ChartCard title="Status distribution" data={statusDist} xKey="status" series={[{ key: "count", label: "Items" }]}>
          <SimpleBarChart data={statusDist} xKey="status" series={[{ key: "count", label: "Items" }]} />
        </ChartCard>
        <ChartCard title="Items completed per week" description="Last 12 weeks" data={weeks} xKey="label" series={[{ key: "completed", label: "Completed" }]} empty={!weeks.some((w) => w.completed)}>
          <SimpleBarChart data={weeks} xKey="label" series={[{ key: "completed", label: "Completed" }]} />
        </ChartCard>
        <ChartCard title="Confidence ratings" description="How sure you feel (1–5)" data={confDist} xKey="confidence" series={[{ key: "count", label: "Items" }]} empty={!confDist.some((c) => c.count)}>
          <SimpleBarChart data={confDist} xKey="confidence" series={[{ key: "count", label: "Items" }]} />
        </ChartCard>
      </div>
      <p className="text-xs text-muted-foreground">{pct(stat.mastered, stat.total)}% mastered. Low-confidence completed items are good candidates for early revision.</p>
    </div>
  );
}
