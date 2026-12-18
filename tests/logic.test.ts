import { describe, expect, it } from "vitest";
import { gfgSlug, leetcodeSlug, normalizeTitle, problemKey } from "../src/lib/logic/normalize.ts";
import { planAfterFailure, revisionBucket, revisionsOnComplete, revisionsOnSolve, revisionSuccessRate } from "../src/lib/logic/revisions.ts";
import { currentWeek, generateDesignTasks, generatePlanTasks, preparationHealth, rescheduleUnfinished, streaks, weekStats } from "../src/lib/logic/plan.ts";
import type { DailyActivity, Problem, Revision, StudyPlanTask } from "../src/lib/types.ts";

const rev = (p: Partial<Revision>): Revision => ({
  id: crypto.randomUUID(), user_id: "u", problem_id: "p1", item_id: null, revision_number: 1, kind: "scheduled",
  due_date: "2027-01-02", outcome: "pending", completed_at: null, created_at: "", ...p,
});
const problem = (id: string, week: number, extra: Partial<Problem> = {}): Problem => ({
  id, owner_id: null, title: id, lc_title: null, gfg_title: null, topic_id: "arrays-strings", subtopic: "", difficulty: "Medium",
  source: "LeetCode", priority: "Core", week, leetcode_url: null, gfg_url: null, lc_url_is_search: false, gfg_url_is_search: false,
  dataset: "starter", lists: [], normalized_key: id, import_batch_id: null, created_at: "", ...extra,
});
const task = (id: string, problemId: string, date: string, week = 1): StudyPlanTask => ({
  id, plan_id: "plan", user_id: "u", track: "dsa", problem_id: problemId, item_id: null, week_number: week,
  original_date: date, scheduled_date: date, completed_at: null,
});

describe("normalize", () => {
  it("normalises titles across platforms", () => {
    expect(normalizeTitle("1. Two Sum")).toBe("two sum");
    expect(normalizeTitle("Linked List Cycle II")).toBe(normalizeTitle("linked-list-cycle 2"));
    expect(normalizeTitle("Kadane's Algorithm")).toBe("kadanes algorithm");
  });
  it("extracts slugs", () => {
    expect(leetcodeSlug("https://leetcode.com/problems/two-sum/description/")).toBe("two-sum");
    expect(gfgSlug("https://www.geeksforgeeks.org/problems/kadanes-algorithm-1587115620/1")).toBe("kadanes-algorithm");
    expect(leetcodeSlug("https://example.com")).toBeNull();
  });
  it("prefers LeetCode slug for keys", () => {
    expect(problemKey({ title: "Anything", leetcode_url: "https://leetcode.com/problems/3sum/" })).toBe("lc:3sum");
    expect(problemKey({ title: "Rat in a Maze" })).toBe("t:rat maze");
  });
});

describe("revisions", () => {
  it("schedules +1/+7/+21 on solve", () => {
    const r = revisionsOnSolve("p1", "2027-01-01", []);
    expect(r.map((x) => x.due_date)).toEqual(["2027-01-02", "2027-01-08", "2027-01-22"]);
    expect(r.map((x) => x.revision_number)).toEqual([1, 2, 3]);
  });
  it("schedules +1/+7/+21/+45 for design items", () => {
    const r = revisionsOnComplete({ problem_id: null, item_id: "x" }, "2027-01-01", [], [1, 7, 21, 45]);
    expect(r.at(-1)?.due_date).toBe("2027-02-15");
    expect(r.every((x) => x.item_id === "x" && x.problem_id === null)).toBe(true);
  });
  it("does not stack schedules when pending revisions exist", () => {
    expect(revisionsOnSolve("p1", "2027-01-05", [rev({})])).toEqual([]);
  });
  it("continues numbering after completed cycles", () => {
    const done = [rev({ outcome: "passed", revision_number: 3 })];
    expect(revisionsOnSolve("p1", "2027-02-01", done)[0].revision_number).toBe(4);
  });
  it("recommends a revisit tomorrow after failure and pushes later revisions", () => {
    const failed = rev({ outcome: "failed", revision_number: 1, due_date: "2027-01-02" });
    const later = rev({ revision_number: 2, due_date: "2027-01-08" });
    const plan = planAfterFailure(failed, [later], "2027-01-02");
    expect(plan.revisit.due_date).toBe("2027-01-03");
    expect(plan.revisit.kind).toBe("revisit");
    expect(plan.reschedule[0].due_date).toBe("2027-01-10");
  });
  it("buckets and success rate", () => {
    expect(revisionBucket("2027-01-01", "2027-01-03")).toBe("overdue");
    expect(revisionBucket("2027-01-04", "2027-01-03")).toBe("tomorrow");
    expect(revisionSuccessRate([rev({ outcome: "passed" }), rev({ outcome: "failed" }), rev({})]).rate).toBe(50);
  });
});

describe("plan", () => {
  it("assigns problems to their week and spreads over 6 days", () => {
    const ps = Array.from({ length: 12 }, (_, i) => problem(`p${i}`, 2));
    const tasks = generatePlanTasks(ps, "2027-01-01");
    expect(tasks).toHaveLength(12);
    const dates = [...new Set(tasks.map((t) => t.scheduled_date))].sort();
    expect(dates[0]).toBe("2027-01-08");
    expect(dates.at(-1)).toBe("2027-01-13"); // day 6 of week 2
  });
  it("design tasks never land in the past", () => {
    const t = generateDesignTasks([{ id: "a", week: 1 }], "2027-01-01", [], "2027-01-10");
    expect(t[0].scheduled_date).toBe("2027-01-10");
    expect(t[0].original_date).toBe("2027-01-01");
  });
  it("reschedules overdue tasks without changing week or original date", () => {
    const tasks = [task("t1", "a", "2027-01-01"), task("t2", "b", "2027-01-02"), task("t3", "c", "2027-01-03")];
    const moves = rescheduleUnfinished(tasks, (t) => t.problem_id === "c", "2027-01-05", 1);
    expect(moves).toEqual([{ id: "t1", scheduled_date: "2027-01-05" }, { id: "t2", scheduled_date: "2027-01-06" }]);
  });
  it("computes health from original dates", () => {
    const tasks = Array.from({ length: 10 }, (_, i) => task(`t${i}`, `p${i}`, `2027-01-0${(i % 5) + 1}`));
    const doneSet = new Set(["p0", "p1"]);
    expect(preparationHealth(tasks, (t) => doneSet.has(t.problem_id!), "2027-01-05").health).toBe("behind");
    const all = new Set(tasks.map((t) => t.problem_id));
    expect(preparationHealth(tasks, (t) => all.has(t.problem_id!), "2027-01-02").health).toBe("ahead");
    expect(preparationHealth([], () => false, "2027-01-02").health).toBe("not_started");
  });
  it("week stats count completion and marked weeks", () => {
    const tasks = [task("t1", "a", "2027-01-01"), task("t2", "b", "2027-01-02")];
    const s = weekStats(1, "2027-01-01", "2027-01-20", tasks, (t) => t.problem_id === "a", [], []);
    expect(s.percent).toBe(50);
    expect(s.status).toBe("behind");
    const marked = weekStats(1, "2027-01-01", "2027-01-20", tasks, () => false,
      [{ plan_id: "plan", user_id: "u", track: "dsa", week_number: 1, goals: "", completed_at: "x" }], []);
    expect(marked.status).toBe("completed");
  });
  it("current week clamps to 1..12", () => {
    expect(currentWeek("2027-01-01", "2026-12-01")).toBe(1);
    expect(currentWeek("2027-01-01", "2027-01-08")).toBe(2);
    expect(currentWeek("2027-01-01", "2027-12-01")).toBe(12);
  });
  it("streaks", () => {
    const a = (d: string, n = 1): DailyActivity => ({ user_id: "u", activity_date: d, problems_attempted: 0, problems_solved: n, revisions_done: 0, minutes_studied: 0, items_completed: 0, design_minutes: 0, log: "" });
    const s = streaks([a("2027-01-01"), a("2027-01-02"), a("2027-01-03"), a("2027-01-05"), a("2027-01-06")], "2027-01-06");
    expect(s).toEqual({ current: 2, longest: 3 });
    expect(streaks([a("2027-01-05")], "2027-01-06").current).toBe(1); // today not yet active
  });
});
