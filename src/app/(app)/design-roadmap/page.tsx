"use client";
import * as React from "react";
import { CalendarSync, CheckCheck, ChevronDown, Undo2 } from "lucide-react";
import { useData, taskDone } from "@/lib/store";
import { act, useToday } from "@/lib/hooks";
import { DESIGN_ROADMAP } from "@/content";
import { currentWeek, weekStats } from "@/lib/logic/plan";
import { formatDate } from "@/lib/logic/dates";
import { PageHeader, Stat } from "@/components/app/page";
import { CreatePlanCard, HEALTH_META, useHealth, WEEK_STATUS, WeekTasks } from "@/components/app/plan-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { cn, plural } from "@/lib/utils";

export default function DesignRoadmapPage() {
  const state = useData();
  const { plan, tasks, planWeeks, mocks } = state;
  const today = useToday();
  const health = useHealth("design");
  const [open, setOpen] = React.useState<number | null>(null);
  const designTasks = React.useMemo(() => tasks.filter((t) => t.track === "design"), [tasks]);
  const done = React.useCallback((t: (typeof tasks)[number]) => taskDone(state, t), [state]);
  React.useEffect(() => { if (plan && open === null) setOpen(currentWeek(plan.start_date, today)); }, [plan, open, today]);

  if (!plan) {
    return (
      <div>
        <PageHeader title="Design Roadmap" description="12 weeks of LLD, HLD and system design that run alongside the DSA roadmap." />
        <CreatePlanCard description="Creates the shared 90-day plan: DSA problems and every LLD / HLD / system design topic are scheduled into their weeks." />
      </div>
    );
  }
  const cw = currentWeek(plan.start_date, today);
  const overdue = designTasks.filter((t) => !done(t) && t.scheduled_date < today).length;
  const hm = HEALTH_META[health.health];
  return (
    <div>
      <PageHeader
        title="Design Roadmap"
        description="LLD + HLD + System Design, week by week. Reschedule freely — progress is never lost."
        actions={<Button variant="secondary" disabled={!overdue} onClick={() => void act(() => state.rescheduleTasks("design"), "Overdue design topics rescheduled")}><CalendarSync /> Reschedule {overdue ? plural(overdue, "overdue topic") : "overdue"}</Button>}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Current week" value={`${cw}/12`} sub={DESIGN_ROADMAP[cw - 1]?.title} />
        <Stat label="Topics done" value={`${health.done}/${health.totalPlanned}`} sub={`${health.expected} due by today`} />
        <Stat label="Health" value={hm.label} tone={hm.tone === "neutral" ? undefined : hm.tone} />
        <Stat label="Overdue" value={overdue} tone={overdue ? "warning" : undefined} />
      </div>
      <div className="space-y-2">
        {DESIGN_ROADMAP.map((w) => {
          const s = weekStats(w.week, plan.start_date, today, designTasks, done, planWeeks, mocks, "design");
          const ws = WEEK_STATUS[s.status];
          const isOpen = open === w.week;
          const weekTasks = designTasks.filter((t) => t.week_number === w.week);
          const unfinished = weekTasks.filter((t) => !done(t)).length;
          return (
            <div key={w.week} className={cn("rounded-lg border bg-surface shadow-card", w.week === cw && "border-accent/50")}>
              <button className="flex w-full items-center gap-3 px-4 py-3 text-left cursor-pointer" onClick={() => setOpen(isOpen ? null : w.week)} aria-expanded={isOpen}>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-md text-xs font-semibold", w.week === cw ? "bg-accent text-accent-foreground" : "bg-muted")}>W{w.week}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{w.title}</span><Badge tone={ws.tone}>{ws.label}</Badge></span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{formatDate(s.start, "d MMM")} – {formatDate(s.end, "d MMM")} · {w.focus.join(" · ")}</span>
                </span>
                <span className="hidden w-40 shrink-0 sm:block">
                  <span className="mb-1 flex justify-between text-[11px] text-muted-foreground"><span>{s.completed}/{s.planned} topics{w.week >= 11 ? ` · ${Math.min(s.mocksDone, 2)}/2 mocks` : ""}</span><span>{s.percent}%</span></span>
                  <ProgressBar value={s.percent} tone={s.status === "behind" ? "danger" : s.status === "completed" ? "success" : "accent"} />
                </span>
                <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
              </button>
              {isOpen ? (
                <div className="grid gap-4 border-t px-4 py-4 lg:grid-cols-3">
                  <div className="space-y-3">
                    <div className="text-xs font-medium text-muted-foreground">Weekly goals</div>
                    <ul className="list-disc space-y-1 pl-4 text-sm">{w.focus.map((f) => <li key={f}>{f}</li>)}{w.week >= 11 ? <li>At least 2 timed LLD/HLD mock interviews</li> : null}</ul>
                    <div className="flex flex-wrap gap-2">
                      {s.markedComplete ? (
                        <Button size="sm" variant="secondary" onClick={() => void act(() => state.setWeekComplete("design", w.week, false), "Week reopened")}><Undo2 /> Reopen week</Button>
                      ) : (
                        <Button size="sm" onClick={() => void act(() => state.setWeekComplete("design", w.week, true), `Design week ${w.week} complete`)}><CheckCheck /> Mark week complete</Button>
                      )}
                      <Button size="sm" variant="secondary" disabled={!unfinished} onClick={() => void act(() => state.rescheduleTasks("design", { week: w.week }), "Unfinished topics moved to upcoming days")}><CalendarSync /> Reschedule unfinished</Button>
                    </div>
                  </div>
                  <div className="lg:col-span-2"><WeekTasks tasks={weekTasks} /></div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
