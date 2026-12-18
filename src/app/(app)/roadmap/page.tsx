"use client";
import * as React from "react";
import { CalendarSync, CheckCheck, ChevronDown, RotateCcw, Undo2 } from "lucide-react";
import { useData, taskDone } from "@/lib/store";
import { act, useToday } from "@/lib/hooks";
import { MONTH_TITLES, ROADMAP } from "@/lib/constants";
import { currentWeek, dayOfPlan, weekStats } from "@/lib/logic/plan";
import { formatDate, todayStr } from "@/lib/logic/dates";
import { EmptyState, PageHeader, Stat } from "@/components/app/page";
import { CreatePlanCard, HEALTH_META, useHealth, WEEK_STATUS, WeekTasks } from "@/components/app/plan-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { ProgressBar } from "@/components/ui/progress";
import { ConfirmDialog } from "@/components/ui/dialog";
import { cn, plural } from "@/lib/utils";

export default function RoadmapPage() {
  const state = useData();
  const { plan, tasks, planWeeks, mocks, profile } = state;
  const today = useToday();
  const health = useHealth("dsa");
  const [open, setOpen] = React.useState<number | null>(null);
  const dsaTasks = React.useMemo(() => tasks.filter((t) => t.track === "dsa"), [tasks]);
  const done = React.useCallback((t: (typeof tasks)[number]) => taskDone(state, t), [state]);

  React.useEffect(() => { if (plan && open === null) setOpen(currentWeek(plan.start_date, today)); }, [plan, open, today]);

  if (!plan) {
    return (
      <div>
        <PageHeader title="90-Day Roadmap" description="12 weeks of DSA, from arrays to advanced DP, then Google-focused revision and mocks." />
        <CreatePlanCard description="Every problem in your bank is scheduled into its roadmap week and spread over six study days, with the seventh kept for revision. Problems you've already solved count as done." />
      </div>
    );
  }

  const cw = currentWeek(plan.start_date, today);
  const day = dayOfPlan(plan.start_date, today);
  const stats = ROADMAP.map((w) => weekStats(w.week, plan.start_date, today, dsaTasks, done, planWeeks, mocks, "dsa"));
  const overdue = dsaTasks.filter((t) => !done(t) && t.scheduled_date < today).length;
  const hm = HEALTH_META[health.health];

  return (
    <div>
      <PageHeader
        title="90-Day Roadmap"
        description={`Started ${formatDate(plan.start_date)} · ${day < 1 ? `starts in ${1 - day} days` : day > 90 ? "plan period finished" : `day ${day} of 90`}${profile?.target_date ? ` · interview target ${formatDate(profile.target_date)}` : ""}`}
        actions={
          <>
            <Button variant="secondary" disabled={!overdue} onClick={() => void act(async () => { const n = await state.rescheduleTasks("dsa"); return n; }, "Overdue tasks rescheduled from today")}>
              <CalendarSync /> Reschedule {overdue ? plural(overdue, "overdue task") : "overdue"}
            </Button>
            <ConfirmDialog
              trigger={<Button variant="ghost"><RotateCcw /> Restart plan</Button>}
              title="Restart the 90-day plan?"
              description="This creates a fresh schedule starting today. Your solved problems, notes and revisions are kept and count as done in the new plan; week completion marks and moved dates are reset."
              confirmLabel="Restart plan"
              destructive={false}
              onConfirm={async () => { await act(() => state.createPlan(todayStr()), "New plan created"); }}
            />
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Current week" value={`${cw}/12`} sub={ROADMAP[cw - 1]?.title} />
        <Stat label="Planned done" value={`${health.done}/${health.totalPlanned}`} sub={`${health.expected} due by today`} />
        <Stat label="Health" value={hm.label} tone={hm.tone === "neutral" ? undefined : hm.tone} sub={health.delta === 0 ? "exactly on schedule" : `${Math.abs(health.delta)} ${health.delta > 0 ? "ahead" : "behind"}`} />
        <Stat label="Overdue tasks" value={overdue} tone={overdue ? "warning" : undefined} sub="not yet rescheduled" />
      </div>

      {([1, 2, 3] as const).map((m) => (
        <section key={m} className="mb-6">
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{MONTH_TITLES[m]}</h2>
          <div className="space-y-2">
            {ROADMAP.filter((w) => w.month === m).map((w) => {
              const s = stats[w.week - 1];
              const ws = WEEK_STATUS[s.status];
              const isOpen = open === w.week;
              const weekTasks = dsaTasks.filter((t) => t.week_number === w.week);
              const unfinished = weekTasks.filter((t) => !done(t)).length;
              return (
                <div key={w.week} className={cn("rounded-lg border bg-surface shadow-card", w.week === cw && "border-accent/50")}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left cursor-pointer" onClick={() => setOpen(isOpen ? null : w.week)} aria-expanded={isOpen}>
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-md text-xs font-semibold tabular-nums", w.week === cw ? "bg-accent text-accent-foreground" : "bg-muted")}>W{w.week}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{w.title}</span>
                        <Badge tone={ws.tone}>{ws.label}</Badge>
                        {w.week === cw ? <Badge tone="accent">This week</Badge> : null}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{formatDate(s.start, "d MMM")} – {formatDate(s.end, "d MMM")} · {w.topics.join(" · ")}</span>
                    </span>
                    <span className="hidden w-40 shrink-0 sm:block">
                      <span className="mb-1 flex justify-between text-[11px] text-muted-foreground"><span>{s.completed}/{s.planned} problems{w.mockTarget ? ` · ${Math.min(s.mocksDone, w.mockTarget)}/${w.mockTarget} mocks` : ""}</span><span className="tabular-nums">{s.percent}%</span></span>
                      <ProgressBar value={s.percent} tone={s.status === "behind" ? "danger" : s.status === "completed" ? "success" : "accent"} />
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  </button>
                  {isOpen ? (
                    <div className="grid gap-4 border-t px-4 py-4 lg:grid-cols-3">
                      <div className="space-y-4">
                        <div className="sm:hidden">
                          <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>{s.completed}/{s.planned} problems</span><span>{s.percent}%</span></div>
                          <ProgressBar value={s.percent} />
                        </div>
                        <div>
                          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Weekly goals</div>
                          <ul className="list-disc space-y-1 pl-4 text-sm">{w.goals.map((g) => <li key={g}>{g}</li>)}</ul>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {s.markedComplete ? (
                            <Button size="sm" variant="secondary" onClick={() => void act(() => state.setWeekComplete("dsa", w.week, false), `Week ${w.week} reopened`)}><Undo2 /> Reopen week</Button>
                          ) : (
                            <Button size="sm" onClick={() => void act(() => state.setWeekComplete("dsa", w.week, true), `Week ${w.week} marked complete`)}><CheckCheck /> Mark week complete</Button>
                          )}
                          <Button size="sm" variant="secondary" disabled={!unfinished} onClick={() => void act(() => state.rescheduleTasks("dsa", { week: w.week }), "Unfinished tasks moved to upcoming days")}>
                            <CalendarSync /> Reschedule {unfinished || ""} unfinished
                          </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Rescheduling only moves dates — tasks keep their week, original date and your progress.</p>
                      </div>
                      <div className="lg:col-span-2">
                        {weekTasks.length ? <WeekTasks tasks={weekTasks} /> : <EmptyState title={w.mockTarget ? "Mock-interview & revision week" : "No problems planned"} description={w.mockTarget ? `Log ${w.mockTarget}+ mock interviews in Mock Interviews and clear your revision queue.` : "Import your workbook to fill this week."} />}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
