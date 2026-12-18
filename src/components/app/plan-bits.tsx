"use client";
import * as React from "react";
import Link from "next/link";
import { CalendarClock, CalendarPlus } from "lucide-react";
import { useData, taskDone } from "@/lib/store";
import { act, useToday } from "@/lib/hooks";
import { formatDate, relativeDay, todayStr, type DateStr } from "@/lib/logic/dates";
import { preparationHealth, type Health, type WeekStatus } from "@/lib/logic/plan";
import type { PlanTrack, StudyPlanTask } from "@/lib/types";
import { ITEM_BY_ID } from "@/content";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { DifficultyBadge, LevelBadge } from "./badges";
import { ProblemLinks } from "./problem-bits";
import { cn } from "@/lib/utils";
import { CheckCircle2, Flag } from "lucide-react";

export const HEALTH_META: Record<Health, { label: string; tone: "success" | "warning" | "danger" | "accent" | "neutral"; text: string }> = {
  ahead: { label: "Ahead of schedule", tone: "accent", text: "You've completed more planned work than scheduled so far." },
  on_track: { label: "On track", tone: "success", text: "Completed work matches the plan." },
  behind: { label: "Falling behind", tone: "danger", text: "Planned work is piling up — reschedule or add a catch-up session." },
  not_started: { label: "No plan yet", tone: "neutral", text: "Create your 90-day plan to track schedule health." },
};

export function useHealth(track: PlanTrack) {
  const state = useData();
  const today = useToday();
  return React.useMemo(
    () => preparationHealth(state.tasks.filter((t) => t.track === track), (t) => taskDone(state, t), today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.tasks, state.progress, state.itemProgress, today, track],
  );
}

function MoveTaskDialog({ task, open, onOpenChange }: { task: StudyPlanTask; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [date, setDate] = React.useState<DateStr>(task.scheduled_date < todayStr() ? todayStr() : task.scheduled_date);
  const move = useData((s) => s.moveTask);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Reschedule task" description={`Originally planned for ${formatDate(task.original_date)}. Progress and week are kept.`}>
        <Label htmlFor="move-date">New date</Label>
        <Input id="move-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={async () => { if ((await act(() => move(task.id, date), "Task moved")) !== undefined) onOpenChange(false); }}>Move</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A single task row — DSA problem or design item. */
export function TaskRow({ task }: { task: StudyPlanTask }) {
  const state = useData();
  const today = useToday();
  const [moveOpen, setMoveOpen] = React.useState(false);
  const done = taskDone(state, task);
  const overdue = !done && task.scheduled_date < today;
  const problem = task.problem_id ? state.problems.find((p) => p.id === task.problem_id) : null;
  const item = task.item_id ? ITEM_BY_ID.get(task.item_id) : null;
  if (!problem && !item) return null;
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5">
      {done ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <span className="size-3.5 shrink-0 rounded-full border-[1.5px] border-muted-foreground/50" />}
      <Link href={problem ? `/problems/${problem.id}` : `/learn/${item!.id}`} className={cn("min-w-0 flex-1 truncate text-sm hover:text-accent", done && "text-muted-foreground line-through")}>
        {problem ? problem.title : item!.title}
      </Link>
      {problem ? <DifficultyBadge d={problem.difficulty} /> : <LevelBadge level={item!.level} />}
      {problem ? <ProblemLinks p={problem} compact /> : null}
      {overdue ? <Badge tone="warning"><CalendarClock className="size-3" />{relativeDay(task.scheduled_date, today)}</Badge> : null}
      {task.scheduled_date !== task.original_date ? <Badge tone="outline">moved</Badge> : null}
      {!done ? (
        <Button variant="ghost" size="icon-sm" onClick={() => setMoveOpen(true)} aria-label="Reschedule task"><CalendarPlus /></Button>
      ) : null}
      {moveOpen ? <MoveTaskDialog task={task} open={moveOpen} onOpenChange={setMoveOpen} /> : null}
    </li>
  );
}

/** Tasks of a week grouped by day. */
export function WeekTasks({ tasks }: { tasks: StudyPlanTask[] }) {
  const byDay = new Map<string, StudyPlanTask[]>();
  [...tasks].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)).forEach((t) => {
    if (!byDay.has(t.scheduled_date)) byDay.set(t.scheduled_date, []);
    byDay.get(t.scheduled_date)!.push(t);
  });
  if (!tasks.length) return <p className="text-xs text-muted-foreground">No planned items this week.</p>;
  return (
    <div className="space-y-3">
      {[...byDay.entries()].map(([d, ts]) => (
        <div key={d}>
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{formatDate(d, "EEE d MMM")} · {relativeDay(d)}</div>
          <ul className="divide-y">{ts.map((t) => <TaskRow key={t.id} task={t} />)}</ul>
        </div>
      ))}
    </div>
  );
}

export const WEEK_STATUS: Record<WeekStatus, { label: string; tone: "success" | "accent" | "warning" | "danger" | "outline" }> = {
  completed: { label: "Completed", tone: "success" },
  on_track: { label: "On track", tone: "accent" },
  in_progress: { label: "In progress", tone: "warning" },
  behind: { label: "Behind", tone: "danger" },
  upcoming: { label: "Upcoming", tone: "outline" },
};

export function CreatePlanCard({ description }: { description: string }) {
  const profile = useData((s) => s.profile);
  const createPlan = useData((s) => s.createPlan);
  const [start, setStart] = React.useState(profile?.start_date ?? todayStr());
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="mx-auto max-w-lg rounded-lg border bg-surface p-6 text-center shadow-card">
      <Flag className="mx-auto size-6 text-accent" />
      <h2 className="mt-3 text-base font-semibold">Start your 90-day plan</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <div className="mx-auto mt-5 flex max-w-xs items-end gap-2 text-left">
        <div className="flex-1 space-y-1">
          <Label htmlFor="plan-start">Start date</Label>
          <Input id="plan-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <Button disabled={busy || !start} onClick={async () => { setBusy(true); await act(() => createPlan(start), "Plan created"); setBusy(false); }}>
          {busy ? "Creating…" : "Create plan"}
        </Button>
      </div>
    </div>
  );
}

