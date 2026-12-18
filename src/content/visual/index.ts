import type { VisualLessonDef } from "../schema.ts";
import { NETWORKING_VISUALS } from "./hld-networking.ts";
import { CACHING_VISUALS } from "./caching.ts";
import { DATA_VISUALS } from "./data.ts";
import { RESILIENCE_VISUALS } from "./resilience.ts";

export const VISUAL_LESSONS: VisualLessonDef[] = [...NETWORKING_VISUALS, ...CACHING_VISUALS, ...DATA_VISUALS, ...RESILIENCE_VISUALS];

export const VISUAL_BY_ITEM: Map<string, VisualLessonDef> = new Map(VISUAL_LESSONS.map((v) => [v.id, v]));
