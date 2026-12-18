"use client";
import * as React from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { useData, visibleProblems } from "./store";
import { todayStr } from "./logic/dates";
import { errorMessage } from "./utils";
import type { ProblemView, Revision } from "./types";

export function useToday() {
  // Recompute when the tab regains focus (crossing midnight).
  const [today, setToday] = React.useState(todayStr());
  React.useEffect(() => {
    const f = () => setToday(todayStr());
    window.addEventListener("focus", f);
    return () => window.removeEventListener("focus", f);
  }, []);
  return today;
}

/** Problems joined with the current user's state. */
export function useProblemViews(): ProblemView[] {
  const { problems, profile, progress, bookmarks, revisions } = useData(
    useShallow((s) => ({ problems: s.problems, profile: s.profile, progress: s.progress, bookmarks: s.bookmarks, revisions: s.revisions })),
  );
  const today = useToday();
  return React.useMemo(() => {
    const bm = new Set(bookmarks.map((b) => b.problem_id).filter(Boolean) as string[]);
    const nextRev = new Map<string, Revision>();
    for (const r of revisions) {
      if (!r.problem_id || r.outcome !== "pending") continue;
      const cur = nextRev.get(r.problem_id);
      if (!cur || r.due_date < cur.due_date) nextRev.set(r.problem_id, r);
    }
    return visibleProblems({ problems, profile }).map((p) => {
      const pr = progress[p.id] ?? null;
      const nr = nextRev.get(p.id) ?? null;
      return {
        ...p,
        status: pr?.status ?? "not_started",
        progress: pr,
        bookmarked: bm.has(p.id),
        nextRevision: nr,
        revisionDue: !!nr && nr.due_date <= today,
      };
    });
  }, [problems, profile, progress, bookmarks, revisions, today]);
}

/** Runs an async action with toast feedback; returns [run, busy]. */
export function useAction() {
  const [busy, setBusy] = React.useState(false);
  const run = React.useCallback(async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setBusy(true);
    try {
      const r = await fn();
      if (success) toast.success(success);
      return r;
    } catch (e) {
      toast.error(errorMessage(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return [run, busy] as const;
}

export async function act<T>(fn: () => Promise<T>, success?: string): Promise<T | undefined> {
  try {
    const r = await fn();
    if (success) toast.success(success);
    return r;
  } catch (e) {
    toast.error(errorMessage(e));
    return undefined;
  }
}
