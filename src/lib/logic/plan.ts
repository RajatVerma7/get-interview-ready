import { DIFFICULTY_RANK, PRIORITY_RANK, ROADMAP } from "../constants.ts";
import type { DailyActivity, ItemStatus, MockInterview, PlanTrack, Problem, ProblemStatus, StudyPlanTask, StudyPlanWeek } from "../types.ts";
import { addDays, daysBetween, type DateStr } from "./dates.ts";

export const PLAN_DAYS = 84; // 12 weeks; days 85–90 are buffer before the interview
export const STUDY_DAYS_PER_WEEK = 6; // day 7 of each week is kept for revision

export function weekStart(planStart: DateStr, week: number): DateStr {
  return addDays(planStart, (week - 1) * 7);
}

export function currentWeek(planStart: DateStr, today: DateStr): number {
  const d = daysBetween(planStart, today);
  if (d < 0) return 1;
  return Math.min(12, Math.floor(d / 7) + 1);
}

export function dayOfPlan(planStart: DateStr, today: DateStr): number {
  return daysBetween(planStart, today) + 1;
}

const sortForPlan = (a: Problem, b: Problem) =>
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
  DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty] ||
  a.title.localeCompare(b.title);

export interface NewTask {
  track: PlanTrack;
  problem_id: string | null;
  item_id: string | null;
  week_number: number;
  original_date: DateStr;
  scheduled_date: DateStr;
}

/**
 * Builds the day-by-day task list for a 12-week plan. Each problem goes into its
 * roadmap week; within a week problems are spread over the first 6 days
 * (Core before Advanced before Specialist, Easy before Hard).
 */
export function generatePlanTasks(problems: Problem[], planStart: DateStr): NewTask[] {
  const byWeek = new Map<number, Problem[]>();
  for (const p of problems) {
    const w = p.week ?? 11;
    if (!byWeek.has(w)) byWeek.set(w, []);
    byWeek.get(w)!.push(p);
  }
  const tasks: NewTask[] = [];
  for (const [week, list] of byWeek) {
    list.sort(sortForPlan);
    const start = weekStart(planStart, week);
    const perDay = Math.max(1, Math.ceil(list.length / STUDY_DAYS_PER_WEEK));
    list.forEach((p, i) => {
      const date = addDays(start, Math.min(STUDY_DAYS_PER_WEEK - 1, Math.floor(i / perDay)));
      tasks.push({ track: "dsa", problem_id: p.id, item_id: null, week_number: week, original_date: date, scheduled_date: date });
    });
  }
  return tasks;
}

/** Problems in the catalog that do not yet have a task in the plan (e.g. newly imported). */
export function tasksForNewProblems(
  problems: Problem[],
  existing: StudyPlanTask[],
  planStart: DateStr,
  today: DateStr,
): NewTask[] {
  const have = new Set(existing.map((t) => t.problem_id).filter(Boolean));
  const fresh = problems.filter((p) => !have.has(p.id));
  if (!fresh.length) return [];
  // Never schedule into the past: shift anything that would land before today to today.
  return generatePlanTasks(fresh, planStart).map((t) =>
    t.scheduled_date < today ? { ...t, scheduled_date: today } : t,
  );
}

/** Design-track items: one per item in its roadmap week, spread over 6 study days. */
export function generateDesignTasks(
  items: { id: string; week: number }[],
  planStart: DateStr,
  existing: StudyPlanTask[] = [],
  today?: DateStr,
): NewTask[] {
  const have = new Set(existing.map((t) => t.item_id).filter(Boolean));
  const byWeek = new Map<number, string[]>();
  for (const it of items) {
    if (have.has(it.id)) continue;
    if (!byWeek.has(it.week)) byWeek.set(it.week, []);
    byWeek.get(it.week)!.push(it.id);
  }
  const out: NewTask[] = [];
  for (const [week, ids] of byWeek) {
    const start = weekStart(planStart, week);
    const perDay = Math.max(1, Math.ceil(ids.length / STUDY_DAYS_PER_WEEK));
    ids.forEach((id, i) => {
      const date = addDays(start, Math.min(STUDY_DAYS_PER_WEEK - 1, Math.floor(i / perDay)));
      const scheduled = today && date < today ? today : date;
      out.push({ track: "design", problem_id: null, item_id: id, week_number: week, original_date: date, scheduled_date: scheduled });
    });
  }
  return out;
}

export const isDone = (s: ProblemStatus | undefined) => s === "solved" || s === "mastered";
export const isItemDone = (s: ItemStatus | undefined) => s === "completed" || s === "mastered";

/** Callback deciding if a plan task's target is finished (problem solved / item completed). */
export type TaskDone = (t: StudyPlanTask) => boolean;

/**
 * Spreads unfinished tasks over the coming days without losing progress:
 * week_number and original_date are kept; only scheduled_date moves.
 */
export function rescheduleUnfinished(
  tasks: StudyPlanTask[],
  done: TaskDone,
  today: DateStr,
  perDay: number,
  onlyOverdue = true,
): { id: string; scheduled_date: DateStr }[] {
  const pending = tasks
    .filter((t) => !done(t) && !t.completed_at)
    .filter((t) => (onlyOverdue ? t.scheduled_date < today : true))
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  // Capacity already used by tasks scheduled on upcoming days.
  const load = new Map<DateStr, number>();
  for (const t of tasks) {
    if (t.scheduled_date >= today && !done(t)) {
      load.set(t.scheduled_date, (load.get(t.scheduled_date) ?? 0) + 1);
    }
  }
  const moved = new Set(pending.map((t) => t.id));
  for (const t of tasks) if (moved.has(t.id) && t.scheduled_date >= today) load.set(t.scheduled_date, (load.get(t.scheduled_date) ?? 1) - 1);

  const out: { id: string; scheduled_date: DateStr }[] = [];
  let day = today;
  for (const t of pending) {
    let guard = 0;
    while ((load.get(day) ?? 0) >= Math.max(1, perDay) && guard++ < 365) day = addDays(day, 1);
    load.set(day, (load.get(day) ?? 0) + 1);
    out.push({ id: t.id, scheduled_date: day });
  }
  return out;
}

export type WeekStatus = "completed" | "on_track" | "in_progress" | "behind" | "upcoming";

export interface WeekStats {
  week: number;
  planned: number;
  completed: number;
  percent: number;
  status: WeekStatus;
  start: DateStr;
  end: DateStr;
  mocksDone: number;
  markedComplete: boolean;
}

export function weekStats(
  week: number,
  planStart: DateStr,
  today: DateStr,
  tasks: StudyPlanTask[],
  done: TaskDone,
  weeks: StudyPlanWeek[],
  mocks: MockInterview[],
  track: PlanTrack = "dsa",
): WeekStats {
  const start = weekStart(planStart, week);
  const end = addDays(start, 6);
  const wt = tasks.filter((t) => t.week_number === week && t.track === track);
  const completed = wt.filter(done).length;
  const mockTarget = track === "dsa" ? (ROADMAP[week - 1]?.mockTarget ?? 0) : week >= 11 ? 2 : 0;
  const relevantMocks = mocks.filter((m) => (track === "dsa" ? m.mode === "dsa" : m.mode !== "dsa"));
  const mocksDone = relevantMocks.filter((m) => m.interview_date >= start && m.interview_date <= end).length;
  const units = wt.length + mockTarget;
  const doneUnits = completed + Math.min(mocksDone, mockTarget);
  const percent = units ? Math.round((doneUnits / units) * 100) : 0;
  const markedComplete = weeks.some((w) => w.week_number === week && w.track === track && w.completed_at);

  let status: WeekStatus;
  if (markedComplete || (units > 0 && doneUnits === units)) status = "completed";
  else if (today < start) status = "upcoming";
  else if (today > end) status = "behind";
  else {
    // Inside the week: compare with the share of the week elapsed.
    const elapsed = (daysBetween(start, today) + 1) / 7;
    status = percent / 100 + 0.15 >= elapsed ? "on_track" : "in_progress";
  }
  return { week, planned: wt.length, completed, percent, status, start, end, mocksDone, markedComplete };
}

export type Health = "ahead" | "on_track" | "behind" | "not_started";

export interface HealthResult {
  health: Health;
  expected: number; // tasks that should be done by today
  done: number; // tasks completed (any date)
  delta: number; // done - expected
  totalPlanned: number;
}

/** Compares completed planned work against the schedule up to today. */
export function preparationHealth(
  tasks: StudyPlanTask[],
  isTaskDone: TaskDone,
  today: DateStr,
): HealthResult {
  // Use original_date so rescheduling does not hide that you fell behind.
  const expected = tasks.filter((t) => t.original_date <= today).length;
  const done = tasks.filter(isTaskDone).length;
  const delta = done - expected;
  let health: Health;
  if (!tasks.length) health = "not_started";
  else if (expected === 0) health = done > 0 ? "ahead" : "on_track";
  else if (delta >= Math.max(2, Math.ceil(expected * 0.1))) health = "ahead";
  else if (-delta >= Math.max(2, Math.ceil(expected * 0.15))) health = "behind";
  else health = "on_track";
  return { health, expected, done, delta, totalPlanned: tasks.length };
}

export function isActiveDay(a: DailyActivity): boolean {
  return a.problems_attempted + a.problems_solved + a.revisions_done > 0 || a.minutes_studied > 0;
}

export function streaks(activity: DailyActivity[], today: DateStr): { current: number; longest: number } {
  const active = new Set(activity.filter(isActiveDay).map((a) => a.activity_date));
  let current = 0;
  let day = active.has(today) ? today : addDays(today, -1);
  while (active.has(day)) {
    current++;
    day = addDays(day, -1);
  }
  const sorted = [...active].sort();
  let longest = 0;
  let run = 0;
  let prev: DateStr | null = null;
  for (const d of sorted) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, longest };
}
