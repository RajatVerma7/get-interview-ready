export type Difficulty = "Easy" | "Medium" | "Hard";
export type Source = "LeetCode" | "GeeksforGeeks" | "Both";
export type Priority = "Core" | "Advanced" | "Specialist";
export type ProblemStatus = "not_started" | "attempted" | "solved" | "mastered";
export type Dataset = "starter" | "gfg_google" | "workbook" | "custom";
export type RevisionOutcome = "pending" | "passed" | "failed" | "skipped";
export type MockResult = "Strong Pass" | "Pass" | "Borderline" | "Fail";
export type Theme = "dark" | "light" | "system";

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
  daily_target: number;
  daily_minutes_goal: number;
  start_date: string; // yyyy-mm-dd
  target_date: string | null;
  preferred_language: string;
  theme: Theme;
  show_starter: boolean;
}

export interface Topic {
  id: string;
  name: string;
  description: string;
  objectives: string[];
  related_concepts: string[];
  revision_notes: string;
  sort_order: number;
}

export interface Problem {
  id: string;
  owner_id: string | null;
  title: string;
  lc_title: string | null;
  gfg_title: string | null;
  topic_id: string;
  subtopic: string;
  difficulty: Difficulty;
  source: Source;
  priority: Priority;
  week: number | null;
  leetcode_url: string | null;
  gfg_url: string | null;
  lc_url_is_search: boolean;
  gfg_url_is_search: boolean;
  dataset: Dataset;
  lists: string[];
  normalized_key: string;
  import_batch_id: string | null;
  created_at: string;
}

export interface Progress {
  user_id: string;
  problem_id: string;
  status: ProblemStatus;
  attempts: number;
  time_taken_minutes: number | null;
  time_complexity: string | null;
  space_complexity: string | null;
  needs_practice: boolean;
  first_attempted_at: string | null;
  solved_at: string | null;
  mastered_at: string | null;
  updated_at?: string;
}

export interface Revision {
  id: string;
  user_id: string;
  problem_id: string | null;
  item_id: string | null;
  revision_number: number;
  kind: "scheduled" | "revisit";
  due_date: string;
  outcome: RevisionOutcome;
  completed_at: string | null;
  created_at: string;
}

export interface ProblemNotes {
  user_id: string;
  problem_id: string;
  personal_notes: string;
  initial_approach: string;
  brute_force: string;
  optimized: string;
  key_observation: string;
  mistakes: string;
  edge_cases: string;
  learnings: string;
  solution_code: string;
  updated_at?: string;
}

export interface Bookmark {
  id: string;
  user_id: string;
  problem_id: string | null;
  item_id: string | null;
  created_at: string;
}

export interface WeakTopic {
  user_id: string;
  topic_id: string;
  note: string;
  created_at: string;
}

export interface StudyPlan {
  id: string;
  user_id: string;
  name: string;
  start_date: string;
  is_active: boolean;
  created_at: string;
}

export type PlanTrack = "dsa" | "design";

export interface StudyPlanWeek {
  plan_id: string;
  user_id: string;
  track: PlanTrack;
  week_number: number;
  goals: string;
  completed_at: string | null;
}

export interface StudyPlanTask {
  id: string;
  plan_id: string;
  user_id: string;
  track: PlanTrack;
  problem_id: string | null;
  item_id: string | null;
  week_number: number;
  original_date: string;
  scheduled_date: string;
  completed_at: string | null;
}

export interface DailyActivity {
  user_id: string;
  activity_date: string;
  problems_attempted: number;
  problems_solved: number;
  revisions_done: number;
  minutes_studied: number;
  items_completed: number;
  design_minutes: number;
  log: string;
}

export type MockMode = "dsa" | "lld" | "hld";

export interface MockInterview {
  id: string;
  user_id: string;
  mode: MockMode;
  item_id: string | null;
  interview_date: string;
  company: string;
  problem_name: string;
  topic_id: string | null;
  difficulty: Difficulty;
  time_taken_minutes: number | null;
  result: MockResult;
  feedback: string;
  areas_to_improve: string;
  duration_minutes: number | null;
  notes: string;
  diagram: DiagramData | null;
  checklist: Record<string, boolean>;
  self_score: number | null;
  created_at: string;
}

// ── Design tracks ──────────────────────────────────────────────────────
export type ItemKind = "lesson" | "exercise" | "design_problem" | "resource";
export type ItemLevel = "Beginner" | "Intermediate" | "Advanced";
export type ItemStatus = "not_started" | "learning" | "practising" | "completed" | "needs_revision" | "mastered";

export interface ItemProgress {
  user_id: string;
  item_id: string;
  status: ItemStatus;
  started_at: string | null;
  completed_at: string | null;
  time_spent_minutes: number;
  attempts: number;
  confidence: number | null;
  notes: string;
  solution: string;
  workspace: ItemWorkspace;
  updated_at?: string;
}

export interface ItemWorkspace {
  /** Guided-step answers keyed by step id. */
  steps?: Record<string, string>;
  /** Steps whose reference notes the user has revealed. */
  revealed?: string[];
  diagram?: DiagramData;
}

export interface DiagramNode {
  id: string;
  kind: string; // client | service | db | cache | queue | lb | cdn | storage | gateway | class | note
  label: string;
  body?: string; // class members / note text
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DiagramEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  style?: "solid" | "dashed";
}

export interface DiagramData {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

/** A problem joined with the current user's state, used throughout the UI. */
export interface ProblemView extends Problem {
  status: ProblemStatus;
  progress: Progress | null;
  bookmarked: boolean;
  nextRevision: Revision | null;
  revisionDue: boolean;
}
