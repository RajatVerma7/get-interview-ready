import type { ItemProgress } from "../types.ts";
import { isItemDone } from "./plan.ts";

export interface TrackStat { total: number; completed: number; mastered: number; inProgress: number; needsRevision: number; percent: number; minutes: number; avgConfidence: number | null }

/** Progress of a set of design-track items, computed from saved progress only. */
export function itemStats(itemIds: string[], progress: Record<string, ItemProgress>): TrackStat {
  let completed = 0, mastered = 0, inProgress = 0, needsRevision = 0, minutes = 0, confSum = 0, confN = 0;
  for (const id of itemIds) {
    const p = progress[id];
    if (!p) continue;
    if (isItemDone(p.status)) completed++;
    if (p.status === "mastered") mastered++;
    if (p.status === "learning" || p.status === "practising") inProgress++;
    if (p.status === "needs_revision") needsRevision++;
    minutes += p.time_spent_minutes ?? 0;
    if (p.confidence) { confSum += p.confidence; confN++; }
  }
  return {
    total: itemIds.length, completed, mastered, inProgress, needsRevision, minutes,
    percent: itemIds.length ? Math.round((completed / itemIds.length) * 100) : 0,
    avgConfidence: confN ? Math.round((confSum / confN) * 10) / 10 : null,
  };
}
