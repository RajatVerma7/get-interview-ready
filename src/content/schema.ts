/**
 * Content model for the design tracks. Catalog metadata (ids, titles, weeks)
 * is mirrored into Supabase by scripts/generate-catalog-sql.ts; the rich
 * bodies below are rendered by the app.
 */
import type { ItemKind, ItemLevel } from "../lib/types.ts";

export interface Resource {
  title: string;
  url: string;
  note?: string;
}

export interface LessonBody {
  summary: string;
  points: string[];
  /** Optional Java snippet. */
  java?: string;
  checks: string[];
}

export interface PatternBody {
  category: "Creational" | "Structural" | "Behavioral";
  intent: string;
  useCase: string;
  java: string;
  /** UML as class boxes + relations, rendered by the diagram viewer. */
  uml: { classes: { name: string; members?: string[]; stereotype?: string }[]; relations: [string, string, string][] };
  pros: string[];
  cons: string[];
  when: string[];
  whenNot: string[];
}

export interface LldBody {
  statement: string;
  functional: string[];
  nonFunctional: string[];
  clarifying: string[];
  entities: string[];
  classDesign: string; // interfaces/classes outline (Java-ish)
  uml: PatternBody["uml"];
  patterns: string[];
  java: string;
  edgeCases: string[];
  concurrency: string[];
  testing: string[];
  followUps: string[];
}

export interface SdBody {
  statement: string;
  functional: string[];
  nonFunctional: string[];
  /** Assumptions + capacity numbers. */
  capacity: string[];
  traffic: string[];
  storage: string[];
  api: string[];
  schema: string[];
  architecture: string[]; // components in request order
  components: string[];
  dataFlow: string[];
  caching: string[];
  dbScaling: string[];
  queue: string[];
  consistency: string[];
  failures: string[];
  security: string[];
  monitoring: string[];
  bottlenecks: string[];
  tradeoffs: string[];
  followUps: string[];
}

export interface ExerciseBody {
  goal: string;
  steps: string[];
  acceptance: string[];
  hints?: string[];
}

export interface ResourceBody {
  url: string;
  description: string;
  howToUse: string[];
}

export type ItemBody =
  | { type: "lesson"; data: LessonBody }
  | { type: "pattern"; data: PatternBody }
  | { type: "lld"; data: LldBody }
  | { type: "sd"; data: SdBody }
  | { type: "exercise"; data: ExerciseBody }
  | { type: "resource"; data: ResourceBody };

export interface ItemDef {
  id: string;
  title: string;
  kind: ItemKind;
  level: ItemLevel;
  week: number;
  body: ItemBody;
}

export interface ModuleDef {
  id: string;
  name: string;
  description: string;
  resources?: Resource[];
  items: ItemDef[];
}

export interface TrackDef {
  id: string;
  name: string;
  short: string;
  description: string;
  modules: ModuleDef[];
}

// ── Authoring helpers ─────────────────────────────────────────────────

export const lesson = (
  id: string,
  title: string,
  level: ItemLevel,
  week: number,
  summary: string,
  points: string[],
  checks: string[],
  java?: string,
): ItemDef => ({ id, title, kind: "lesson", level, week, body: { type: "lesson", data: { summary, points, checks, java } } });

export const exercise = (
  id: string,
  title: string,
  level: ItemLevel,
  week: number,
  data: ExerciseBody,
): ItemDef => ({ id, title, kind: "exercise", level, week, body: { type: "exercise", data } });

/* ───────────────────────── Visual lessons ───────────────────────── */

export type VKind =
  | "client" | "server" | "db" | "cache" | "queue" | "lb" | "cdn" | "dns" | "gateway"
  | "service" | "worker" | "lock" | "clock" | "user" | "box" | "topic" | "consumer" | "region"
  | "class" | "interface" | "object";

export type VTone = "default" | "accent" | "ok" | "warn" | "bad" | "dim" | "violet";

export interface VNode {
  id: string;
  kind: VKind;
  label: string;
  /** Stage coordinates of the node centre (stage is 960 × 400). */
  x: number;
  y: number;
  sub?: string;
  tone?: VTone;
  /** Small chips stacked inside the node (cache keys, partitions, rows…). */
  rows?: string[];
  badge?: string;
  w?: number;
  /** Draw a red cross / dashed outline: the node is failing. */
  down?: boolean;
  /** Draw a dashed vertical lifeline under the node (sequence diagrams). */
  lifeline?: boolean;
}

export interface VEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  tone?: VTone;
  /** Draw without an arrow head. */
  plain?: boolean;
}

export interface VFlow {
  /** Node ids the packet travels through, in order. */
  path: string[];
  label?: string;
  tone?: VTone;
  /** Start time in seconds within the scene loop. */
  at?: number;
  /** Seconds the trip takes (default 1.6). */
  dur?: number;
}

export interface VZone { x: number; y: number; w: number; h: number; label: string; tone?: VTone }
export interface VNote { x: number; y: number; text: string; tone?: VTone }

export interface VScene {
  title: string;
  /** 1–3 short sentences. Inline markdown allowed. */
  text: string;
  nodes: VNode[];
  edges?: VEdge[];
  flows?: VFlow[];
  zones?: VZone[];
  notes?: VNote[];
  /** One-line takeaway shown under the narration. */
  key?: string;
  /** Optional Java (or pseudo) code shown with this step. */
  code?: string;
}

/** Beginner-first introduction shown before the animation. */
export interface VisualIntro {
  /** What it is, in plain words (2–3 sentences, no jargon). */
  what: string;
  /** The concrete problem it solves — a short story. */
  problem: string;
  /** Everyday comparison. */
  analogy: string;
  /** Where you meet it in real products. */
  useCases: string[];
  /** Terms used in the lesson, each explained in one line. */
  terms: { term: string; meaning: string }[];
}

export interface VisualLessonDef {
  /** Learning item id this lesson belongs to. */
  id: string;
  intro?: VisualIntro;
  /** Why this matters, one line. */
  hook: string;
  scenes: VScene[];
  recap: string[];
  mistakes: string[];
  /** How to say it in an interview (2–4 sentences). */
  interview: string;
  /** Extra worked, real-world examples. */
  examples?: { title: string; text: string; code?: string }[];
  sources: Resource[];
  /** Active-recall practice: a design-it-first prompt and a short quiz. */
  practice?: LessonPractice;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  /** Index of the correct option. */
  answer: number;
  /** Why the right answer is right (and the tempting wrong one is wrong). */
  why: string;
}

export interface LessonPractice {
  /** Shown before the animation: think it through first. */
  tryFirst: { prompt: string; hints: string[]; answer: string };
  quiz: QuizQuestion[];
}

/* ───────────── Deep-dive layer (SDE2 textbook depth) ───────────── */

export type DeepBlock =
  | { kind: "prose"; md: string }
  | { kind: "code"; caption?: string; code: string }
  | { kind: "diagram"; caption?: string; uml: PatternBody["uml"]; height?: number }
  | { kind: "callout"; tone?: "info" | "warn" | "danger" | "success"; title?: string; md: string }
  | { kind: "trace"; caption?: string; steps: string[] };

export interface DeepSection {
  /** Short heading shown in the chapter's contents and as the section title. */
  heading: string;
  blocks: DeepBlock[];
}

export interface DeepExercise {
  level: "Understand" | "Implement" | "Debug" | "Refactor" | "Optimize" | "Design";
  prompt: string;
  hint?: string;
  solution: string;
}

export interface DeepQA {
  q: string;
  /** What an SDE2-level answer sounds like. */
  a: string;
  /** Optional: what separates an SDE2 answer from an SDE1 one here. */
  bar?: string;
}

export interface DeepDive {
  /** Matches an item id (e.g. "dp-strategy") or a foundations id. */
  id: string;
  title: string;
  /** Rough reading time in minutes. */
  minutes: number;
  /** One line: what this chapter makes you able to do. */
  goal: string;
  prereqs?: string[];
  sections: DeepSection[];
  outcomes: { explain: string[]; implement: string[]; gaps: string[] };
  exercises: DeepExercise[];
  interview: DeepQA[];
  references: Resource[];
}
