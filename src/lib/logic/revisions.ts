import { REVISION_OFFSETS } from "../constants.ts";
import type { Revision } from "../types.ts";
import { addDays, daysBetween, type DateStr } from "./dates.ts";

export interface RevisionTarget {
  problem_id: string | null;
  item_id: string | null;
}

export const sameTarget = (r: RevisionTarget, t: RevisionTarget) =>
  (t.problem_id !== null && r.problem_id === t.problem_id) || (t.item_id !== null && r.item_id === t.item_id);

export interface NewRevision extends RevisionTarget {
  revision_number: number;
  kind: "scheduled" | "revisit";
  due_date: DateStr;
}

/**
 * Revisions to create when a problem is solved / an item is completed.
 * DSA uses +1, +7, +21 days; design tracks pass +1, +7, +21, +45.
 * If the target already has pending revisions, nothing new is scheduled
 * (re-marking it done must not stack duplicate schedules).
 */
export function revisionsOnComplete(
  target: RevisionTarget,
  doneOn: DateStr,
  existing: Revision[],
  offsets: readonly number[] = REVISION_OFFSETS,
): NewRevision[] {
  const mine = existing.filter((r) => sameTarget(r, target));
  if (mine.some((r) => r.outcome === "pending")) return [];
  const maxNumber = mine.reduce((m, r) => Math.max(m, r.revision_number), 0);
  return offsets.map((offset, i) => ({
    problem_id: target.problem_id,
    item_id: target.item_id,
    revision_number: maxNumber + i + 1,
    kind: "scheduled" as const,
    due_date: addDays(doneOn, offset),
  }));
}

/** Backwards-compatible DSA helper. */
export function revisionsOnSolve(problemId: string, solvedOn: DateStr, existing: Revision[]): NewRevision[] {
  return revisionsOnComplete({ problem_id: problemId, item_id: null }, solvedOn, existing);
}

/**
 * After a failed revision: recommend revisiting the problem tomorrow, and push
 * the remaining pending revisions so they restart the 1/7/21 cadence from the revisit.
 */
export function planAfterFailure(
  failed: Revision,
  pendingForProblem: Revision[],
  today: DateStr,
  offsets: readonly number[] = REVISION_OFFSETS,
): { revisit: NewRevision; reschedule: { id: string; due_date: DateStr }[] } {
  const revisitDate = addDays(today, 1);
  const maxNumber = Math.max(failed.revision_number, ...pendingForProblem.map((r) => r.revision_number));
  const sorted = [...pendingForProblem].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const reschedule = sorted.map((r, i) => {
    const offset = offsets[Math.min(i + 1, offsets.length - 1)];
    const due = addDays(revisitDate, offset);
    return { id: r.id, due_date: due > r.due_date ? due : r.due_date };
  });
  return {
    revisit: { problem_id: failed.problem_id, item_id: failed.item_id, revision_number: maxNumber + 1, kind: "revisit", due_date: revisitDate },
    reschedule,
  };
}

export type RevisionBucket = "overdue" | "today" | "tomorrow" | "week" | "later";

export function revisionBucket(due: DateStr, today: DateStr): RevisionBucket {
  const d = daysBetween(today, due);
  if (d < 0) return "overdue";
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d <= 7) return "week";
  return "later";
}

export function isDue(r: Revision, today: DateStr): boolean {
  return r.outcome === "pending" && r.due_date <= today;
}

/** Share of completed revisions that were passed. */
export function revisionSuccessRate(revisions: Revision[]): { passed: number; failed: number; rate: number } {
  const passed = revisions.filter((r) => r.outcome === "passed").length;
  const failed = revisions.filter((r) => r.outcome === "failed").length;
  const total = passed + failed;
  return { passed, failed, rate: total ? Math.round((passed / total) * 100) : 0 };
}
