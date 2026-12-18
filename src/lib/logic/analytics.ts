import type { DailyActivity, Difficulty, Problem, Progress, Source } from "../types.ts";
import { addDays, dateRange, daysBetween, formatDate, type DateStr } from "./dates.ts";
import { isDone } from "./plan.ts";

export type DayPoint = { date: DateStr; label: string; solved: number; attempted: number; revisions: number; minutes: number; designMinutes: number; items: number };

export function dailySeries(activity: DailyActivity[], from: DateStr, to: DateStr): DayPoint[] {
  const byDate = new Map(activity.map((a) => [a.activity_date, a]));
  return dateRange(from, to).map((d) => {
    const a = byDate.get(d);
    return {
      date: d,
      label: formatDate(d, "d MMM"),
      solved: a?.problems_solved ?? 0,
      attempted: a?.problems_attempted ?? 0,
      revisions: a?.revisions_done ?? 0,
      minutes: a?.minutes_studied ?? 0,
      designMinutes: a?.design_minutes ?? 0,
      items: a?.items_completed ?? 0,
    };
  });
}

/** Sum daily points into consecutive 7-day buckets ending at `to`. */
export function weeklySeries(activity: DailyActivity[], to: DateStr, weeks: number) {
  const out: { label: string; solved: number; revisions: number; hours: number; items: number }[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const end = addDays(to, -7 * w);
    const start = addDays(end, -6);
    const days = dailySeries(activity, start, end);
    out.push({
      label: formatDate(start, "d MMM"),
      solved: days.reduce((s, d) => s + d.solved, 0),
      revisions: days.reduce((s, d) => s + d.revisions, 0),
      hours: Math.round((days.reduce((s, d) => s + d.minutes + d.designMinutes, 0) / 60) * 10) / 10,
      items: days.reduce((s, d) => s + d.items, 0),
    });
  }
  return out;
}

export function monthlySeries(activity: DailyActivity[]) {
  const map = new Map<string, { solved: number; hours: number; items: number }>();
  for (const a of activity) {
    const k = a.activity_date.slice(0, 7);
    const cur = map.get(k) ?? { solved: 0, hours: 0, items: 0 };
    cur.solved += a.problems_solved;
    cur.items += a.items_completed;
    cur.hours += (a.minutes_studied + a.design_minutes) / 60;
    map.set(k, cur);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ label: formatDate(`${k}-01`, "MMM yyyy"), solved: v.solved, items: v.items, hours: Math.round(v.hours * 10) / 10 }));
}

export function topicCompletion(problems: Problem[], progress: Record<string, Progress>, topics: { id: string; name: string }[]) {
  return topics.map((t) => {
    const ps = problems.filter((p) => p.topic_id === t.id);
    const solved = ps.filter((p) => isDone(progress[p.id]?.status)).length;
    const mastered = ps.filter((p) => progress[p.id]?.status === "mastered").length;
    const attempted = ps.filter((p) => progress[p.id]?.status === "attempted").length;
    return { id: t.id, name: t.name, total: ps.length, solved, mastered, attempted, percent: ps.length ? Math.round((solved / ps.length) * 100) : 0 };
  });
}

export function difficultyStats(problems: Problem[], progress: Record<string, Progress>) {
  const ds: Difficulty[] = ["Easy", "Medium", "Hard"];
  return ds.map((d) => {
    const ps = problems.filter((p) => p.difficulty === d);
    const touched = ps.filter((p) => progress[p.id] && progress[p.id].status !== "not_started");
    const solved = ps.filter((p) => isDone(progress[p.id]?.status)).length;
    // Success rate: of the problems you have tried, how many did you solve?
    return { difficulty: d, total: ps.length, solved, tried: touched.length, successRate: touched.length ? Math.round((solved / touched.length) * 100) : 0 };
  });
}

export function platformStats(problems: Problem[], progress: Record<string, Progress>) {
  const srcs: Source[] = ["LeetCode", "GeeksforGeeks", "Both"];
  return srcs.map((s) => {
    const ps = problems.filter((p) => p.source === s);
    return { source: s === "Both" ? "On both" : s, total: ps.length, solved: ps.filter((p) => isDone(progress[p.id]?.status)).length };
  });
}

export function averageMinutes(progress: Record<string, Progress>): { avg: number; n: number; byDifficulty: Record<Difficulty, number> } & { problems?: never } {
  const rows = Object.values(progress).filter((p) => isDone(p.status) && p.time_taken_minutes);
  const avg = rows.length ? Math.round(rows.reduce((s, p) => s + (p.time_taken_minutes ?? 0), 0) / rows.length) : 0;
  return { avg, n: rows.length, byDifficulty: { Easy: 0, Medium: 0, Hard: 0 } };
}

export function averageMinutesByDifficulty(problems: Problem[], progress: Record<string, Progress>) {
  const ds: Difficulty[] = ["Easy", "Medium", "Hard"];
  return ds.map((d) => {
    const rows = problems.filter((p) => p.difficulty === d).map((p) => progress[p.id]).filter((p) => p && isDone(p.status) && p.time_taken_minutes);
    return { difficulty: d, minutes: rows.length ? Math.round(rows.reduce((s, p) => s + (p!.time_taken_minutes ?? 0), 0) / rows.length) : 0, n: rows.length };
  });
}

export function rangeStart(today: DateStr, days: number, earliest?: DateStr): DateStr {
  const from = addDays(today, -(days - 1));
  return earliest && daysBetween(earliest, from) < 0 ? earliest : from;
}
