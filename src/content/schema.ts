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
