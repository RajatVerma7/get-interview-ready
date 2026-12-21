import { describe, expect, it } from "vitest";
import { DEEP_DIVES, DEEP_DIVE_BY_ITEM, DESIGN_PATTERNS_CURRICULUM } from "../src/content/deepdive/index.ts";
import { ITEM_BY_ID } from "../src/content/index.ts";

describe("deep dives", () => {
  it("every deep dive targets a real item and is well-formed", () => {
    for (const d of DEEP_DIVES) {
      expect(ITEM_BY_ID.has(d.id), `deep dive for unknown item ${d.id}`).toBe(true);
      expect(d.sections.length, `${d.id} sections`).toBeGreaterThanOrEqual(3);
      for (const s of d.sections) expect(s.blocks.length, `${d.id} / ${s.heading} blocks`).toBeGreaterThan(0);
      expect(d.goal.length).toBeGreaterThan(20);
      expect(d.outcomes.explain.length && d.outcomes.implement.length && d.outcomes.gaps.length, `${d.id} outcomes`).toBeTruthy();
      expect(d.exercises.length, `${d.id} exercises`).toBeGreaterThanOrEqual(3);
      for (const ex of d.exercises) expect(ex.solution.length, `${d.id} exercise solution`).toBeGreaterThan(30);
      expect(d.interview.length, `${d.id} interview`).toBeGreaterThanOrEqual(3);
      for (const qa of d.interview) expect(qa.a.length, `${d.id} answer`).toBeGreaterThan(40);
      expect(d.references.length, `${d.id} refs`).toBeGreaterThanOrEqual(1);
    }
  });

  it("diagram blocks only reference declared uml classes", () => {
    for (const d of DEEP_DIVES) for (const s of d.sections) for (const b of s.blocks) {
      if (b.kind !== "diagram") continue;
      const names = new Set(b.uml.classes.map((c) => c.name));
      for (const [from, to] of b.uml.relations) {
        expect(names.has(from), `${d.id}: relation from unknown ${from}`).toBe(true);
        expect(names.has(to), `${d.id}: relation to unknown ${to}`).toBe(true);
      }
    }
  });

  it("curriculum ids exist and done flags match shipped dives", () => {
    for (const c of DESIGN_PATTERNS_CURRICULUM) {
      expect(ITEM_BY_ID.has(c.id), `curriculum id ${c.id} not an item`).toBe(true);
      expect(c.done, `curriculum done flag wrong for ${c.id}`).toBe(DEEP_DIVE_BY_ITEM.has(c.id));
    }
  });
});
