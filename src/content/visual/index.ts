import type { VisualLessonDef } from "../schema.ts";
import { NETWORKING_VISUALS } from "./hld-networking.ts";
import { CACHING_VISUALS } from "./caching.ts";
import { DATA_VISUALS } from "./data.ts";
import { RESILIENCE_VISUALS } from "./resilience.ts";
import { INTROS } from "./intros.ts";
import { FUNDAMENTALS_1 } from "./hld-fundamentals-1.ts";
import { FUNDAMENTALS_2 } from "./hld-fundamentals-2.ts";
import { FUNDAMENTALS_3 } from "./hld-fundamentals-3.ts";
import { SD_BEGINNER_1 } from "./sd-beginner-1.ts";
import { SD_BEGINNER_2 } from "./sd-beginner-2.ts";

export const VISUAL_LESSONS: VisualLessonDef[] = [...SD_BEGINNER_1, ...SD_BEGINNER_2, ...FUNDAMENTALS_1, ...FUNDAMENTALS_2, ...FUNDAMENTALS_3, ...NETWORKING_VISUALS, ...CACHING_VISUALS, ...DATA_VISUALS, ...RESILIENCE_VISUALS].map((v) => ({
  ...v,
  intro: v.intro ?? INTROS[v.id],
}));

export const VISUAL_BY_ITEM: Map<string, VisualLessonDef> = new Map(VISUAL_LESSONS.map((v) => [v.id, v]));
