import { LLD_JAVA_1 } from "./lld-java-1.ts";
import { LLD_JAVA_2 } from "./lld-java-2.ts";
import { LLD_JAVA_3 } from "./lld-java-3.ts";
import type { VisualLessonDef } from "../schema.ts";
import { PRACTICE } from "../practice/index.ts";
import { NETWORKING_VISUALS } from "./hld-networking.ts";
import { CACHING_VISUALS } from "./caching.ts";
import { DATA_VISUALS } from "./data.ts";
import { RESILIENCE_VISUALS } from "./resilience.ts";
import { INTROS } from "./intros.ts";
import { HLD_EXAMPLES } from "./examples-hld.ts";
import { FUNDAMENTALS_1 } from "./hld-fundamentals-1.ts";
import { FUNDAMENTALS_2 } from "./hld-fundamentals-2.ts";
import { FUNDAMENTALS_3 } from "./hld-fundamentals-3.ts";
import { HLD_DESIGN_FRAMEWORK } from "./hld-framework.ts";
import { SD_BEGINNER_1 } from "./sd-beginner-1.ts";
import { SD_BEGINNER_2 } from "./sd-beginner-2.ts";
import { LLD_OOP_1 } from "./lld-oop-1.ts";
import { LLD_OOP_2 } from "./lld-oop-2.ts";
import { LLD_OOP_3 } from "./lld-oop-3.ts";

const ALL: VisualLessonDef[] = [
  ...LLD_OOP_1, ...LLD_OOP_2, ...LLD_OOP_3, ...LLD_JAVA_1, ...LLD_JAVA_2, ...LLD_JAVA_3,
  HLD_DESIGN_FRAMEWORK, ...FUNDAMENTALS_1, ...FUNDAMENTALS_2, ...FUNDAMENTALS_3, ...NETWORKING_VISUALS,
  ...CACHING_VISUALS, ...DATA_VISUALS, ...RESILIENCE_VISUALS,
  ...SD_BEGINNER_1, ...SD_BEGINNER_2,
];

/** All visual lessons, with shared intros and extra examples merged in. */
export const VISUAL_LESSONS: VisualLessonDef[] = ALL.map((v) => ({
  ...v,
  intro: v.intro ?? INTROS[v.id],
  examples: [...(v.examples ?? []), ...(HLD_EXAMPLES[v.id] ?? [])],
  practice: v.practice ?? PRACTICE[v.id],
}));

export const VISUAL_BY_ITEM: Map<string, VisualLessonDef> = new Map(VISUAL_LESSONS.map((v) => [v.id, v]));
