import { describe, expect, it } from "vitest";
import { PRACTICE_LLD_OOP } from "../src/content/practice/lld-oop.ts";
import { PRACTICE_LLD_JAVA } from "../src/content/practice/lld-java.ts";

// Guard against the "pick the longest option" shortcut: in LLD quizzes the right
// answer should rarely be clearly longer than every wrong option.
describe("LLD quiz options", () => {
  for (const [name, set] of Object.entries({ PRACTICE_LLD_OOP, PRACTICE_LLD_JAVA })) {
    it(`${name}: correct answer is rarely the obviously longest option`, () => {
      const qs = Object.values(set).flatMap((p) => p.quiz);
      const giveaways = qs.filter((q) => {
        const len = q.options.map((o) => o.length);
        const others = Math.max(...len.filter((_, i) => i !== q.answer));
        return len[q.answer] > others * 1.15;
      });
      expect(giveaways.length / qs.length).toBeLessThanOrEqual(0.2);
    });
  }
});
