import type { LessonPractice, QuizQuestion } from "../schema.ts";
import { PRACTICE_LLD_OOP } from "./lld-oop.ts";
import { PRACTICE_LLD_JAVA } from "./lld-java.ts";
import { PRACTICE_HLD_1 } from "./hld-1.ts";
import { PRACTICE_HLD_2 } from "./hld-2.ts";
import { PRACTICE_SD } from "./sd.ts";

/** Small deterministic PRNG so option order is stable between renders/builds. */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Shuffle options so the correct answer isn't always in the same position. */
export function shuffleQuestion(q: QuizQuestion, seed: string): QuizQuestion {
  const rand = seeded(seed);
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

const RAW: Record<string, LessonPractice> = {
  ...PRACTICE_LLD_OOP, ...PRACTICE_LLD_JAVA, ...PRACTICE_HLD_1, ...PRACTICE_HLD_2, ...PRACTICE_SD,
};

export const PRACTICE: Record<string, LessonPractice> = Object.fromEntries(
  Object.entries(RAW).map(([id, p]) => [id, { ...p, quiz: p.quiz.map((q, i) => shuffleQuestion(q, `${id}#${i}`)) }]),
);
