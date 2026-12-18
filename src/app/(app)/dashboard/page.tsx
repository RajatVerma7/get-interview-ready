"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, Clock, Flame, Gauge, ListTodo, Mic, Target, TriangleAlert } from "lucide-react";
import { useData, taskDone, visibleProblems } from "@/lib/store";
import { useProblemViews, useToday } from "@/lib/hooks";
import { ROADMAP, TOPIC_NAME } from "@/lib/constants";
import { addDays, formatDate, relativeDay } from "@/lib/logic/dates";
import { currentWeek, isDone, streaks } from "@/lib/logic/plan";
import { dailySeries, difficultyStats, topicCompletion, weeklySeries } from "@/lib/logic/analytics";
import { itemStats } from "@/lib/logic/tracks";
import { ITEM_BY_ID, TRACKS, itemsOfTrack, DESIGN_ROADMAP } from "@/content";
import { PageHeader, Section, Stat } from "@/components/app/page";
import { ChartCard, SimpleBarChart, SegmentBar } from "@/components/app/charts";
import { HEALTH_META, TaskRow, useHealth } from "@/components/app/plan-bits";
import { LogTimeButton } from "@/components/app/log-time";
import { DifficultyBadge, LevelBadge } from "@/components/app/badges";
import { ProblemLinks } from "@/components/app/problem-bits";
import { TRACK_ICON } from "@/components/app/nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { formatMinutes, pct } from "@/lib/utils";

export default function DashboardPage() {
  const state = useData();
  const { profile, plan, tasks, activity, revisions, itemProgress, mocks, weakTopics, topics, progress } = state;
  const views = useProblemViews();
  const today = useToday();
  const dsaHealth = useHealth("dsa");
  const designHealth = useHealth("design");

  const problems = visibleProblems(state);
  const solved = views.filter((v) => isDone(v.status)).length;
  const mastered = views.filter((v) => v.status === "mastered").length;
  const attempted = views.filter((v) => v.status === "attempted").length;
  const pending = views.length - solved - attempted;

  const todayAct = activity.find((a) => a.activity_date === today);
  const todayMinutes = (todayAct?.minutes_studied ?? 0) + (todayAct?.design_minutes ?? 0);
  const streak = streaks(activity, today);
  const todayTasks = tasks.filter((t) => t.scheduled_date === today);
  const todayDone = todayTasks.filter((t) => taskDone(state, t)).length;
  const overdueTasks = tasks.filter((t) => t.scheduled_date < today && !taskDone(state, t));

  const pendingRevs = revisions.filter((r) => r.outcome === "pending");
  const revToday = pendingRevs.filter((r) => r.due_date <= today);
  const revTomorrow = pendingRevs.filter((r) => r.due_date === addDays(today, 1));
  const revWeek = pendingRevs.filter((r) => r.due_date > addDays(today, 1) && r.due_date <= addDays(today, 7));

  const cw = plan ? currentWeek(plan.start_date, today) : 1;
  const nextDsa = tasks
    .filter((t) => t.track === "dsa" && !taskDone(state, t))
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
  const nextProblem = nextDsa ? problems.find((p) => p.id === nextDsa.problem_id) : views.filter((v) => !isDone(v.status)).sort((a, b) => (a.week ?? 99) - (b.week ?? 99))[0];
  const nextDesign = tasks.filter((t) => t.track === "design" && !taskDone(state, t)).sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
  const nextItem = nextDesign?.item_id ? ITEM_BY_ID.get(nextDesign.item_id) : undefined;

  const from30 = addDays(today, -29);
  const daily = dailySeries(activity, from30, today);
  const weekly = weeklySeries(activity, today, 8);
  const topicRows = topicCompletion(problems, progress, topics);
  const diff = difficultyStats(problems, progress);

  const trackRows = TRACKS.map((t) => ({ track: t, stat: itemStats(itemsOfTrack(t.id).map((i) => i.id), itemProgress) }));
  const designDone = trackRows.reduce((s, r) => s + r.stat.completed, 0);
  const designTotal = trackRows.reduce((s, r) => s + r.stat.total, 0);
  const overall = pct(solved + designDone, views.length + designTotal);
  const designProblemsDone = [...ITEM_BY_ID.values()].filter((i) => i.kind === "design_problem" && (itemProgress[i.id]?.status === "completed" || itemProgress[i.id]?.status === "mastered")).length;
  const designProblemsTotal = [...ITEM_BY_ID.values()].filter((i) => i.kind === "design_problem").length;
  const recentMocks = mocks.slice(-5);
  const passRate = mocks.length ? pct(mocks.filter((m) => m.result === "Pass" || m.result === "Strong Pass").length, mocks.length) : 0;

  const hm = HEALTH_META[dsaHealth.health];
  const hmd = HEALTH_META[designHealth.health];
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greet}${profile?.display_name ? `, ${profile.display_name}` : ""}`}
        description={plan ? `Week ${cw} of 12 · ${ROADMAP[cw - 1]?.title}` : "Create your 90-day plan to get a daily schedule."}
        actions={<><LogTimeButton />{!plan ? <Button asChild><Link href="/roadmap">Create plan <ArrowRight /></Link></Button> : null}</>}
      />

      {/* Today */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Today's plan" value={`${todayDone}/${todayTasks.length}`} sub={overdueTasks.length ? `${overdueTasks.length} overdue from earlier` : "planned items done"} icon={<ListTodo />} tone={todayTasks.length && todayDone === todayTasks.length ? "success" : undefined} />
        <Stat label="Studied today" value={formatMinutes(todayMinutes)} sub={`goal ${formatMinutes(profile?.daily_minutes_goal ?? 150)}`} icon={<Clock />} />
        <Stat label="Current streak" value={`${streak.current}d`} sub={`longest ${streak.longest}d`} icon={<Flame />} tone={streak.current ? "accent" : undefined} />
        <Stat label="Revisions due" value={revToday.length} sub={`${revTomorrow.length} tomorrow`} icon={<CalendarClock />} tone={revToday.length ? "warning" : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Continue learning */}
        <Section title="Continue learning" description={plan ? `Week ${cw}: ${ROADMAP[cw - 1]?.topics.join(", ")}` : undefined} className="lg:col-span-2">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-md border bg-surface-2 p-3">
              <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Next DSA problem</div>
              {nextProblem ? (
                <>
                  <Link href={`/problems/${nextProblem.id}`} className="text-sm font-medium hover:text-accent">{nextProblem.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <DifficultyBadge d={nextProblem.difficulty} />{TOPIC_NAME[nextProblem.topic_id]}
                    {nextDsa ? <span>· {relativeDay(nextDsa.scheduled_date, today)}</span> : null}
                  </div>
                  <div className="mt-2"><ProblemLinks p={nextProblem} /></div>
                </>
              ) : <p className="text-sm text-muted-foreground">Everything planned is solved. 🎉</p>}
            </div>
            <div className="rounded-md border bg-surface-2 p-3">
              <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Next design topic</div>
              {nextItem ? (
                <>
                  <Link href={`/learn/${nextItem.id}`} className="text-sm font-medium hover:text-accent">{nextItem.title}</Link>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><LevelBadge level={nextItem.level} />{TRACKS.find((t) => t.id === nextItem.trackId)?.short} · design week {nextItem.week}</div>
                  <p className="mt-2 text-xs text-muted-foreground">{DESIGN_ROADMAP[nextItem.week - 1]?.title}</p>
                </>
              ) : <p className="text-sm text-muted-foreground">{plan ? "All design topics completed." : "Create a plan to schedule design topics."}</p>}
            </div>
          </div>
          {todayTasks.length ? (
            <div className="mt-4">
              <div className="mb-1 text-xs font-medium text-muted-foreground">Today&apos;s schedule</div>
              <ul className="divide-y">{todayTasks.slice(0, 8).map((t) => <TaskRow key={t.id} task={t} />)}</ul>
              {todayTasks.length > 8 ? <Link href="/roadmap" className="text-xs text-accent hover:underline">+{todayTasks.length - 8} more</Link> : null}
            </div>
          ) : null}
        </Section>

        {/* Health */}
        <Section title="Preparation health" description="Completed planned work vs. the schedule up to today.">
          <div className="space-y-4">
            {[{ label: "DSA", h: dsaHealth, m: hm }, { label: "Design tracks", h: designHealth, m: hmd }].map(({ label, h, m }) => (
              <div key={label}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{label}</span>
                  <Badge tone={m.tone === "neutral" ? "neutral" : m.tone}><Gauge className="size-3" />{m.label}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {h.health === "not_started" ? m.text : `${h.done} done vs ${h.expected} scheduled so far (${h.delta >= 0 ? "+" : ""}${h.delta}).`}
                </p>
                {h.totalPlanned ? <ProgressBar value={pct(h.done, h.totalPlanned)} className="mt-2" tone={h.health === "behind" ? "danger" : "accent"} /> : null}
              </div>
            ))}
            {overdueTasks.length ? (
              <Button asChild size="sm" variant="secondary" className="w-full"><Link href="/roadmap"><TriangleAlert /> Reschedule {overdueTasks.length} overdue</Link></Button>
            ) : null}
          </div>
        </Section>
      </div>

      {/* Overview */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="DSA progress" description={`${views.length} problems in your bank`}>
          <div className="text-3xl font-semibold tabular-nums">{pct(solved, views.length)}%</div>
          <ProgressBar value={pct(solved, views.length)} className="mt-2" />
          <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Solved</dt><dd className="text-right tabular-nums">{solved}</dd>
            <dt className="text-muted-foreground">Mastered</dt><dd className="text-right tabular-nums">{mastered}</dd>
            <dt className="text-muted-foreground">Attempted</dt><dd className="text-right tabular-nums">{attempted}</dd>
            <dt className="text-muted-foreground">Pending</dt><dd className="text-right tabular-nums">{pending}</dd>
          </dl>
          <div className="mt-4">
            <SegmentBar parts={diff.map((d) => ({ label: `${d.difficulty} solved`, value: d.solved, color: `var(--${d.difficulty.toLowerCase()})` }))} />
          </div>
        </Section>
        <Section title="All tracks" description={`Overall preparation ${overall}% (DSA + design items)`} className="lg:col-span-2">
          <div className="space-y-2.5">
            <TrackLine href="/problems" label="DSA" icon={<Target className="size-3.5" />} done={solved} total={views.length} />
            {trackRows.map(({ track, stat }) => {
              const Icon = TRACK_ICON[track.id];
              return <TrackLine key={track.id} href={`/tracks/${track.id}`} label={track.name} icon={Icon ? <Icon className="size-3.5" /> : null} done={stat.completed} total={stat.total} />;
            })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-md border p-2"><div className="text-muted-foreground">Design problems done</div><div className="text-base font-semibold tabular-nums">{designProblemsDone}/{designProblemsTotal}</div></div>
            <div className="rounded-md border p-2"><div className="text-muted-foreground">Mock pass rate</div><div className="text-base font-semibold tabular-nums">{mocks.length ? `${passRate}%` : "—"}</div></div>
            <div className="rounded-md border p-2"><div className="text-muted-foreground">Weak topics</div><div className="text-base font-semibold tabular-nums">{weakTopics.length}</div></div>
          </div>
        </Section>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Problems solved per day" description="Last 30 days" data={daily} xKey="label" series={[{ key: "solved", label: "Solved" }]} empty={!daily.some((d) => d.solved)}>
          <SimpleBarChart data={daily} xKey="label" series={[{ key: "solved", label: "Solved" }]} />
        </ChartCard>
        <ChartCard title="Weekly completion" description="Last 8 weeks" data={weekly} xKey="label" series={[{ key: "solved", label: "DSA solved" }, { key: "items", label: "Design items" }]} empty={!weekly.some((w) => w.solved || w.items)}>
          <SimpleBarChart data={weekly} xKey="label" series={[{ key: "solved", label: "DSA solved" }, { key: "items", label: "Design items" }]} />
        </ChartCard>
        <ChartCard title="Topic-wise completion" description="% of each sheet solved" data={topicRows.map((t) => ({ topic: t.name, percent: t.percent }))} xKey="topic" series={[{ key: "percent", label: "% solved" }]} empty={!topicRows.length}>
          <SimpleBarChart horizontal height={300} data={topicRows.map((t) => ({ topic: t.name, percent: t.percent }))} xKey="topic" series={[{ key: "percent", label: "% solved" }]} unit="%" max={100} />
        </ChartCard>
        <ChartCard title="Easy / Medium / Hard" description="Solved vs. total by difficulty" data={diff.map((d) => ({ difficulty: d.difficulty, solved: d.solved, remaining: d.total - d.solved }))} xKey="difficulty" series={[{ key: "solved", label: "Solved" }, { key: "remaining", label: "Remaining" }]}>
          <SimpleBarChart stacked data={diff.map((d) => ({ difficulty: d.difficulty, solved: d.solved, remaining: d.total - d.solved }))} xKey="difficulty" series={[{ key: "solved", label: "Solved" }, { key: "remaining", label: "Remaining", color: "var(--border-strong)" }]} />
        </ChartCard>
      </div>

      {/* Revisions + mocks */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Upcoming revisions" actions={<Button asChild size="sm" variant="ghost"><Link href="/revisions">Open <ArrowRight /></Link></Button>} className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            {[{ label: "Due today", rows: revToday }, { label: "Tomorrow", rows: revTomorrow }, { label: "Next 7 days", rows: revWeek }].map((g) => (
              <div key={g.label}>
                <div className="mb-1.5 flex items-center justify-between text-xs"><span className="font-medium text-muted-foreground">{g.label}</span><span className="tabular-nums">{g.rows.length}</span></div>
                <ul className="space-y-1">
                  {g.rows.slice(0, 6).map((r) => {
                    const p = r.problem_id ? problems.find((x) => x.id === r.problem_id) : null;
                    const it = r.item_id ? ITEM_BY_ID.get(r.item_id) : null;
                    if (!p && !it) return null;
                    return (
                      <li key={r.id} className="truncate text-sm">
                        <Link href={p ? `/problems/${p.id}` : `/learn/${it!.id}`} className="hover:text-accent">{p ? p.title : it!.title}</Link>
                        <span className="ml-1 text-[11px] text-muted-foreground">{p ? "" : "· design"}{r.due_date < today ? ` · ${relativeDay(r.due_date, today)}` : ""}</span>
                      </li>
                    );
                  })}
                  {g.rows.length === 0 ? <li className="text-xs text-muted-foreground">Nothing scheduled</li> : null}
                  {g.rows.length > 6 ? <li className="text-xs text-muted-foreground">+{g.rows.length - 6} more</li> : null}
                </ul>
              </div>
            ))}
          </div>
        </Section>
        <Section title="Mock interviews" actions={<Button asChild size="sm" variant="ghost"><Link href="/mocks">Open <ArrowRight /></Link></Button>}>
          {recentMocks.length === 0 ? (
            <p className="text-sm text-muted-foreground"><Mic className="mr-1 inline size-4" />No mock interviews logged yet. Weeks 11–12 target 6+.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {[...recentMocks].reverse().map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{m.problem_name} <span className="text-[11px] text-muted-foreground">· {m.mode.toUpperCase()} · {formatDate(m.interview_date, "d MMM")}</span></span>
                  <Badge tone={m.result === "Fail" ? "danger" : m.result === "Borderline" ? "warning" : "success"}>{m.result}</Badge>
                </li>
              ))}
            </ul>
          )}
          {weakTopics.length ? (
            <div className="mt-4">
              <div className="mb-1 text-xs font-medium text-muted-foreground">Weak topics</div>
              <div className="flex flex-wrap gap-1">{weakTopics.map((w) => <Link key={w.topic_id} href={`/topics/${w.topic_id}`}><Badge tone="danger">{TOPIC_NAME[w.topic_id]}</Badge></Link>)}</div>
            </div>
          ) : null}
        </Section>
      </div>
      <p className="text-center text-[11px] text-muted-foreground"><CheckCircle2 className="mr-1 inline size-3" />All numbers are calculated from your saved progress. Nothing is synced from LeetCode or GfG — mark problems here as you solve them.</p>
    </div>
  );
}

function TrackLine({ href, label, icon, done, total }: { href: string; label: string; icon: React.ReactNode; done: number; total: number }) {
  return (
    <Link href={href} className="group grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[200px_1fr_auto]">
      <span className="flex items-center gap-2 text-sm group-hover:text-accent">{icon}{label}</span>
      <ProgressBar value={pct(done, total)} className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" />
      <span className="text-right text-xs tabular-nums text-muted-foreground">{done}/{total} · {pct(done, total)}%</span>
    </Link>
  );
}
