"use client";

import { create } from "zustand";
import { getSupabase } from "./supabase/client";
import type {
  Bookmark,
  DailyActivity,
  ItemProgress,
  ItemStatus,
  MockInterview,
  PlanTrack,
  Problem,
  ProblemNotes,
  ProblemStatus,
  Profile,
  Progress,
  Revision,
  StudyPlan,
  StudyPlanTask,
  StudyPlanWeek,
  Topic,
  WeakTopic,
} from "./types";
import { todayStr, type DateStr } from "./logic/dates";
import { planAfterFailure, revisionsOnComplete, sameTarget, type NewRevision, type RevisionTarget } from "./logic/revisions";
import { generateDesignTasks, generatePlanTasks, isDone, isItemDone, rescheduleUnfinished, tasksForNewProblems, type NewTask } from "./logic/plan";
import { ALL_ITEMS, DESIGN_REVISION_OFFSETS, ITEM_BY_ID } from "@/content";

type Status = "idle" | "loading" | "ready" | "error";

export interface DataState {
  status: Status;
  error: string | null;
  userId: string | null;
  profile: Profile | null;
  topics: Topic[];
  problems: Problem[];
  progress: Record<string, Progress>;
  notes: Record<string, ProblemNotes>;
  revisions: Revision[];
  bookmarks: Bookmark[];
  weakTopics: WeakTopic[];
  plan: StudyPlan | null;
  planWeeks: StudyPlanWeek[];
  tasks: StudyPlanTask[];
  activity: DailyActivity[];
  mocks: MockInterview[];
  itemProgress: Record<string, ItemProgress>;
}

interface Actions {
  load: (userId: string) => Promise<void>;
  reset: () => void;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;

  setProblemStatus: (problemId: string, status: ProblemStatus) => Promise<void>;
  updateProgress: (problemId: string, patch: Partial<Pick<Progress, "time_taken_minutes" | "time_complexity" | "space_complexity" | "needs_practice">>) => Promise<void>;
  saveNotes: (problemId: string, patch: Partial<ProblemNotes>) => Promise<void>;
  toggleBookmark: (target: RevisionTarget) => Promise<void>;
  toggleWeakTopic: (topicId: string, on?: boolean) => Promise<void>;

  scheduleRevision: (target: RevisionTarget, due: DateStr) => Promise<void>;
  completeRevision: (revisionId: string, outcome: "passed" | "failed") => Promise<void>;
  rescheduleRevision: (revisionId: string, due: DateStr) => Promise<void>;
  skipRevision: (revisionId: string) => Promise<void>;

  createPlan: (startDate: DateStr) => Promise<void>;
  syncPlan: () => Promise<number>;
  setWeekComplete: (track: PlanTrack, week: number, complete: boolean) => Promise<void>;
  rescheduleTasks: (track: PlanTrack, opts?: { week?: number }) => Promise<number>;
  moveTask: (taskId: string, date: DateStr) => Promise<void>;

  logMinutes: (minutes: number, design?: boolean) => Promise<void>;
  saveDailyLog: (date: DateStr, log: string) => Promise<void>;

  saveMock: (mock: Partial<MockInterview> & Pick<MockInterview, "interview_date" | "company" | "problem_name" | "difficulty" | "result">) => Promise<MockInterview>;
  deleteMock: (id: string) => Promise<void>;

  setItemStatus: (itemId: string, status: ItemStatus) => Promise<void>;
  updateItem: (itemId: string, patch: Partial<Pick<ItemProgress, "notes" | "solution" | "workspace" | "confidence">> & { addMinutes?: number; addAttempt?: boolean }) => Promise<void>;

  addImportedProblems: (problems: Problem[]) => void;
  deleteProblem: (problemId: string) => Promise<void>;
  resetProgress: () => Promise<void>;
}

const initial: DataState = {
  status: "idle",
  error: null,
  userId: null,
  profile: null,
  topics: [],
  problems: [],
  progress: {},
  notes: {},
  revisions: [],
  bookmarks: [],
  weakTopics: [],
  plan: null,
  planWeeks: [],
  tasks: [],
  activity: [],
  mocks: [],
  itemProgress: {},
};

const db = () => getSupabase();

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** Fetch every row (PostgREST caps responses at 1000 rows by default). */
async function fetchAll<T>(table: string, order: string, eq?: [string, string]): Promise<T[]> {
  const out: T[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    let q = db().from(table).select("*");
    if (eq) q = q.eq(eq[0], eq[1]);
    const rows = check(await q.order(order).range(from, from + page - 1)) as T[];
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

const byKey = <T,>(rows: T[], key: (r: T) => string) => Object.fromEntries(rows.map((r) => [key(r), r]));

export const useData = create<DataState & Actions>()((set, get) => {
  const uid = () => {
    const id = get().userId;
    if (!id) throw new Error("Not signed in");
    return id;
  };

  async function bump(fields: { attempted?: number; solved?: number; revisions?: number; minutes?: number; items?: number; designMinutes?: number }) {
    const row = check(
      await db().rpc("bump_activity", {
        p_date: todayStr(),
        p_attempted: fields.attempted ?? 0,
        p_solved: fields.solved ?? 0,
        p_revisions: fields.revisions ?? 0,
        p_minutes: fields.minutes ?? 0,
        p_items: fields.items ?? 0,
        p_design_minutes: fields.designMinutes ?? 0,
      }),
    ) as DailyActivity;
    set((s) => ({ activity: [...s.activity.filter((a) => a.activity_date !== row.activity_date), row] }));
  }

  async function insertRevisions(revs: NewRevision[]) {
    if (!revs.length) return;
    const rows = check(await db().from("problem_revisions").insert(revs.map((r) => ({ ...r, user_id: uid() }))).select()) as Revision[];
    set((s) => ({ revisions: [...s.revisions, ...rows] }));
  }

  async function insertTasks(planId: string, tasks: NewTask[]) {
    const inserted: StudyPlanTask[] = [];
    for (let i = 0; i < tasks.length; i += 500) {
      const chunk = tasks.slice(i, i + 500).map((t) => ({ ...t, plan_id: planId, user_id: uid() }));
      inserted.push(...(check(await db().from("study_plan_tasks").insert(chunk).select()) as StudyPlanTask[]));
    }
    set((s) => ({ tasks: [...s.tasks, ...inserted] }));
    return inserted.length;
  }

  async function completeTasksFor(target: RevisionTarget, done: boolean) {
    const ids = get()
      .tasks.filter((t) => (target.problem_id ? t.problem_id === target.problem_id : t.item_id === target.item_id))
      .filter((t) => (done ? !t.completed_at : !!t.completed_at))
      .map((t) => t.id);
    if (!ids.length) return;
    const completed_at = done ? new Date().toISOString() : null;
    check(await db().from("study_plan_tasks").update({ completed_at }).in("id", ids));
    set((s) => ({ tasks: s.tasks.map((t) => (ids.includes(t.id) ? { ...t, completed_at } : t)) }));
  }

  return {
    ...initial,

    reset: () => set({ ...initial }),

    load: async (userId) => {
      set({ status: "loading", error: null, userId });
      try {
        const [profileRes, topics, problems, progress, notes, revisions, bookmarks, weakTopics, plans, activity, mocks, itemProgress] =
          await Promise.all([
            db().from("users").select("*").eq("id", userId).maybeSingle(),
            fetchAll<Topic>("topics", "sort_order"),
            fetchAll<Problem>("problems", "created_at"),
            fetchAll<Progress>("user_problem_progress", "problem_id"),
            fetchAll<ProblemNotes>("problem_notes", "problem_id"),
            fetchAll<Revision>("problem_revisions", "due_date"),
            fetchAll<Bookmark>("bookmarks", "created_at"),
            fetchAll<WeakTopic>("weak_topics", "created_at"),
            fetchAll<StudyPlan>("study_plans", "created_at"),
            fetchAll<DailyActivity>("daily_activity", "activity_date"),
            fetchAll<MockInterview>("mock_interviews", "interview_date"),
            fetchAll<ItemProgress>("user_item_progress", "item_id"),
          ]);
        let profile = check(profileRes) as Profile | null;
        if (!profile) {
          // Trigger should have created it; create defensively (e.g. users created before the migration).
          profile = check(await db().from("users").insert({ id: userId }).select().single()) as Profile;
        }
        const plan = plans.find((p) => p.is_active) ?? null;
        const [planWeeks, tasks] = plan
          ? await Promise.all([
              fetchAll<StudyPlanWeek>("study_plan_weeks", "week_number", ["plan_id", plan.id]),
              fetchAll<StudyPlanTask>("study_plan_tasks", "scheduled_date", ["plan_id", plan.id]),
            ])
          : [[], []];
        set({
          status: "ready",
          profile,
          topics,
          problems,
          progress: byKey(progress, (p) => p.problem_id),
          notes: byKey(notes, (n) => n.problem_id),
          revisions,
          bookmarks,
          weakTopics,
          plan,
          planWeeks,
          tasks,
          activity,
          mocks,
          itemProgress: byKey(itemProgress, (p) => p.item_id),
        });
        if (plan) await get().syncPlan();
      } catch (e) {
        set({ status: "error", error: e instanceof Error ? e.message : String(e) });
      }
    },

    updateProfile: async (patch) => {
      const row = check(await db().from("users").update(patch).eq("id", uid()).select().single()) as Profile;
      set({ profile: row });
    },

    setProblemStatus: async (problemId, status) => {
      const prev = get().progress[problemId];
      const now = new Date().toISOString();
      const wasDone = isDone(prev?.status);
      const row: Partial<Progress> & { user_id: string; problem_id: string } = {
        user_id: uid(),
        problem_id: problemId,
        status,
        attempts: (prev?.attempts ?? 0) + (status === "attempted" || (!prev && status !== "not_started") ? 1 : 0),
        first_attempted_at: prev?.first_attempted_at ?? (status !== "not_started" ? now : null),
        solved_at: isDone(status) ? (prev?.solved_at ?? now) : null,
        mastered_at: status === "mastered" ? (prev?.mastered_at ?? now) : null,
      };
      if (status === "not_started") Object.assign(row, { attempts: 0, first_attempted_at: null });
      const saved = check(await db().from("user_problem_progress").upsert(row, { onConflict: "user_id,problem_id" }).select().single()) as Progress;
      set((s) => ({ progress: { ...s.progress, [problemId]: saved } }));

      const target = { problem_id: problemId, item_id: null };
      if (isDone(status) && !wasDone) {
        await bump({ solved: 1 });
        await insertRevisions(revisionsOnComplete(target, todayStr(), get().revisions));
        await completeTasksFor(target, true);
      } else if (status === "attempted" && prev?.status !== "attempted") {
        await bump({ attempted: 1 });
      }
      if (!isDone(status) && wasDone) await completeTasksFor(target, false);
    },

    updateProgress: async (problemId, patch) => {
      const prev = get().progress[problemId];
      const row = { user_id: uid(), problem_id: problemId, status: prev?.status ?? "not_started", ...patch };
      const saved = check(await db().from("user_problem_progress").upsert(row, { onConflict: "user_id,problem_id" }).select().single()) as Progress;
      set((s) => ({ progress: { ...s.progress, [problemId]: saved } }));
    },

    saveNotes: async (problemId, patch) => {
      const row = { ...(get().notes[problemId] ?? {}), ...patch, user_id: uid(), problem_id: problemId };
      delete (row as { updated_at?: string }).updated_at;
      const saved = check(await db().from("problem_notes").upsert(row, { onConflict: "user_id,problem_id" }).select().single()) as ProblemNotes;
      set((s) => ({ notes: { ...s.notes, [problemId]: saved } }));
    },

    toggleBookmark: async (target) => {
      const existing = get().bookmarks.find((b) => sameTarget(b, target));
      if (existing) {
        check(await db().from("bookmarks").delete().eq("id", existing.id));
        set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== existing.id) }));
      } else {
        const row = check(await db().from("bookmarks").insert({ ...target, user_id: uid() }).select().single()) as Bookmark;
        set((s) => ({ bookmarks: [...s.bookmarks, row] }));
      }
    },

    toggleWeakTopic: async (topicId, on) => {
      const exists = get().weakTopics.some((w) => w.topic_id === topicId);
      const want = on ?? !exists;
      if (want && !exists) {
        const row = check(await db().from("weak_topics").insert({ user_id: uid(), topic_id: topicId }).select().single()) as WeakTopic;
        set((s) => ({ weakTopics: [...s.weakTopics, row] }));
      } else if (!want && exists) {
        check(await db().from("weak_topics").delete().eq("user_id", uid()).eq("topic_id", topicId));
        set((s) => ({ weakTopics: s.weakTopics.filter((w) => w.topic_id !== topicId) }));
      }
    },

    scheduleRevision: async (target, due) => {
      const max = get().revisions.filter((r) => sameTarget(r, target)).reduce((m, r) => Math.max(m, r.revision_number), 0);
      await insertRevisions([{ ...target, revision_number: Math.min(20, max + 1), kind: "scheduled", due_date: due }]);
    },

    completeRevision: async (revisionId, outcome) => {
      const r = get().revisions.find((x) => x.id === revisionId);
      if (!r) return;
      const completed_at = new Date().toISOString();
      const saved = check(await db().from("problem_revisions").update({ outcome, completed_at }).eq("id", revisionId).select().single()) as Revision;
      set((s) => ({ revisions: s.revisions.map((x) => (x.id === revisionId ? saved : x)) }));
      await bump({ revisions: 1 });
      if (outcome === "failed") {
        const pending = get().revisions.filter((x) => sameTarget(x, r) && x.outcome === "pending");
        const offsets = r.item_id ? DESIGN_REVISION_OFFSETS : undefined;
        const plan = planAfterFailure(saved, pending, todayStr(), offsets);
        for (const m of plan.reschedule) {
          check(await db().from("problem_revisions").update({ due_date: m.due_date }).eq("id", m.id));
        }
        set((s) => ({ revisions: s.revisions.map((x) => { const m = plan.reschedule.find((y) => y.id === x.id); return m ? { ...x, due_date: m.due_date } : x; }) }));
        await insertRevisions([plan.revisit]);
        if (r.problem_id) await get().updateProgress(r.problem_id, { needs_practice: true });
        if (r.item_id) await get().setItemStatus(r.item_id, "needs_revision");
      }
    },

    rescheduleRevision: async (revisionId, due) => {
      const saved = check(await db().from("problem_revisions").update({ due_date: due }).eq("id", revisionId).select().single()) as Revision;
      set((s) => ({ revisions: s.revisions.map((x) => (x.id === revisionId ? saved : x)) }));
    },

    skipRevision: async (revisionId) => {
      const saved = check(await db().from("problem_revisions").update({ outcome: "skipped", completed_at: new Date().toISOString() }).eq("id", revisionId).select().single()) as Revision;
      set((s) => ({ revisions: s.revisions.map((x) => (x.id === revisionId ? saved : x)) }));
    },

    createPlan: async (startDate) => {
      const userId = uid();
      if (get().plan) check(await db().from("study_plans").update({ is_active: false }).eq("id", get().plan!.id));
      const plan = check(await db().from("study_plans").insert({ user_id: userId, start_date: startDate }).select().single()) as StudyPlan;
      set({ plan, tasks: [], planWeeks: [] });
      const visible = visibleProblems(get());
      await insertTasks(plan.id, generatePlanTasks(visible, startDate));
      await insertTasks(plan.id, generateDesignTasks(ALL_ITEMS, startDate));
      // Problems/items already finished count as done in the new plan.
      const doneProblems = Object.values(get().progress).filter((p) => isDone(p.status)).map((p) => p.problem_id);
      const doneItems = Object.values(get().itemProgress).filter((p) => isItemDone(p.status)).map((p) => p.item_id);
      for (const id of doneProblems) await completeTasksFor({ problem_id: id, item_id: null }, true);
      for (const id of doneItems) await completeTasksFor({ problem_id: null, item_id: id }, true);
      if (get().profile?.start_date !== startDate) await get().updateProfile({ start_date: startDate });
    },

    syncPlan: async () => {
      const { plan, tasks } = get();
      if (!plan) return 0;
      const fresh = tasksForNewProblems(visibleProblems(get()), tasks, plan.start_date, todayStr());
      const freshDesign = generateDesignTasks(ALL_ITEMS, plan.start_date, tasks, todayStr());
      const n = (fresh.length ? await insertTasks(plan.id, fresh) : 0) + (freshDesign.length ? await insertTasks(plan.id, freshDesign) : 0);
      return n;
    },

    setWeekComplete: async (track, week, complete) => {
      const plan = get().plan;
      if (!plan) throw new Error("Create a plan first");
      const row = { plan_id: plan.id, user_id: uid(), track, week_number: week, completed_at: complete ? new Date().toISOString() : null };
      const saved = check(await db().from("study_plan_weeks").upsert(row, { onConflict: "plan_id,track,week_number" }).select().single()) as StudyPlanWeek;
      set((s) => ({ planWeeks: [...s.planWeeks.filter((w) => !(w.week_number === week && w.track === track)), saved] }));
    },

    rescheduleTasks: async (track, opts) => {
      const s = get();
      const perDay = track === "dsa" ? (s.profile?.daily_target ?? 4) : 2;
      const pool = s.tasks.filter((t) => t.track === track && (opts?.week ? t.week_number === opts.week : true));
      const moves = rescheduleUnfinished(pool, (t) => taskDone(get(), t), todayStr(), perDay, !opts?.week);
      for (const m of moves) check(await db().from("study_plan_tasks").update({ scheduled_date: m.scheduled_date }).eq("id", m.id));
      set((st) => ({ tasks: st.tasks.map((t) => { const m = moves.find((x) => x.id === t.id); return m ? { ...t, scheduled_date: m.scheduled_date } : t; }) }));
      return moves.length;
    },

    moveTask: async (taskId, date) => {
      check(await db().from("study_plan_tasks").update({ scheduled_date: date }).eq("id", taskId));
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, scheduled_date: date } : t)) }));
    },

    logMinutes: async (minutes, design) => {
      if (!Number.isFinite(minutes) || minutes === 0) return;
      await bump(design ? { designMinutes: minutes } : { minutes });
    },

    saveDailyLog: async (date, log) => {
      const row = check(await db().from("daily_activity").upsert({ user_id: uid(), activity_date: date, log }, { onConflict: "user_id,activity_date" }).select().single()) as DailyActivity;
      set((s) => ({ activity: [...s.activity.filter((a) => a.activity_date !== date), row] }));
    },

    saveMock: async (mock) => {
      const row = { ...mock, user_id: uid() };
      const saved = (mock.id
        ? check(await db().from("mock_interviews").update(row).eq("id", mock.id).select().single())
        : check(await db().from("mock_interviews").insert(row).select().single())) as MockInterview;
      set((s) => ({ mocks: [...s.mocks.filter((m) => m.id !== saved.id), saved].sort((a, b) => a.interview_date.localeCompare(b.interview_date)) }));
      return saved;
    },

    deleteMock: async (id) => {
      check(await db().from("mock_interviews").delete().eq("id", id));
      set((s) => ({ mocks: s.mocks.filter((m) => m.id !== id) }));
    },

    setItemStatus: async (itemId, status) => {
      const prev = get().itemProgress[itemId];
      const now = new Date().toISOString();
      const wasDone = isItemDone(prev?.status);
      const row = {
        user_id: uid(),
        item_id: itemId,
        status,
        started_at: prev?.started_at ?? (status !== "not_started" ? now : null),
        completed_at: isItemDone(status) ? (prev?.completed_at ?? now) : status === "needs_revision" ? (prev?.completed_at ?? null) : null,
        attempts: (prev?.attempts ?? 0) + (status === "practising" && prev?.status !== "practising" ? 1 : 0),
      };
      const saved = check(await db().from("user_item_progress").upsert(row, { onConflict: "user_id,item_id" }).select().single()) as ItemProgress;
      set((s) => ({ itemProgress: { ...s.itemProgress, [itemId]: saved } }));
      const target = { problem_id: null, item_id: itemId };
      if (isItemDone(status) && !wasDone) {
        await bump({ items: 1 });
        await insertRevisions(revisionsOnComplete(target, todayStr(), get().revisions, DESIGN_REVISION_OFFSETS));
        await completeTasksFor(target, true);
      }
      if (!isItemDone(status) && wasDone && status !== "needs_revision") await completeTasksFor(target, false);
    },

    updateItem: async (itemId, patch) => {
      if (!ITEM_BY_ID.has(itemId)) throw new Error("Unknown item");
      const prev = get().itemProgress[itemId];
      const { addMinutes, addAttempt, ...fields } = patch;
      const row = {
        user_id: uid(),
        item_id: itemId,
        status: prev?.status ?? "not_started",
        ...fields,
        time_spent_minutes: Math.max(0, (prev?.time_spent_minutes ?? 0) + (addMinutes ?? 0)),
        attempts: (prev?.attempts ?? 0) + (addAttempt ? 1 : 0),
      };
      const saved = check(await db().from("user_item_progress").upsert(row, { onConflict: "user_id,item_id" }).select().single()) as ItemProgress;
      set((s) => ({ itemProgress: { ...s.itemProgress, [itemId]: saved } }));
      if (addMinutes) await bump({ designMinutes: addMinutes });
    },

    addImportedProblems: (problems) => {
      set((s) => ({ problems: [...s.problems, ...problems] }));
      void get().syncPlan();
    },

    deleteProblem: async (problemId) => {
      check(await db().from("problems").delete().eq("id", problemId).eq("owner_id", uid()));
      set((s) => ({
        problems: s.problems.filter((p) => p.id !== problemId),
        tasks: s.tasks.filter((t) => t.problem_id !== problemId),
        revisions: s.revisions.filter((r) => r.problem_id !== problemId),
      }));
    },

    resetProgress: async () => {
      check(await db().rpc("reset_my_progress"));
      const userId = uid();
      set({ ...initial, userId });
      await get().load(userId);
    },
  };
});

// ── Pure selectors (usable outside React too) ─────────────────────────

export const GFG_GOOGLE_LIST = "gfg-google-sde";

/** Hiding the starter set never hides problems that are on the GfG Google SDE sheet. */
export function visibleProblems(s: Pick<DataState, "problems" | "profile">): Problem[] {
  return s.profile?.show_starter === false
    ? s.problems.filter((p) => p.dataset !== "starter" || (p.lists ?? []).includes(GFG_GOOGLE_LIST))
    : s.problems;
}

export function taskDone(s: Pick<DataState, "progress" | "itemProgress">, t: StudyPlanTask): boolean {
  if (t.problem_id) return isDone(s.progress[t.problem_id]?.status);
  if (t.item_id) return isItemDone(s.itemProgress[t.item_id]?.status);
  return false;
}
