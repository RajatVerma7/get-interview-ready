import { describe, expect, it } from "vitest";
import { VISUAL_LESSONS } from "../src/content/visual/index.ts";
import { ITEM_BY_ID } from "../src/content/index.ts";

describe("visual lessons", () => {
  it("each lesson maps to a real learning item, once", () => {
    const seen = new Set<string>();
    for (const v of VISUAL_LESSONS) {
      expect(ITEM_BY_ID.has(v.id), v.id).toBe(true);
      expect(seen.has(v.id), `duplicate ${v.id}`).toBe(false);
      seen.add(v.id);
    }
  });

  it("scenes reference only nodes they declare and stay on stage", () => {
    for (const v of VISUAL_LESSONS) {
      expect(v.scenes.length).toBeGreaterThanOrEqual(4);
      expect(v.sources.length).toBeGreaterThan(0);
      for (const [i, s] of v.scenes.entries()) {
        const ids = new Set(s.nodes.map((n) => n.id));
        expect(ids.size, `${v.id}#${i} duplicate node ids`).toBe(s.nodes.length);
        for (const e of s.edges ?? []) {
          expect(ids.has(e.from) && ids.has(e.to), `${v.id}#${i} edge ${e.from}->${e.to}`).toBe(true);
        }
        for (const f of s.flows ?? []) {
          for (const id of f.path) expect(ids.has(id), `${v.id}#${i} flow node ${id}`).toBe(true);
          expect(f.path.length).toBeGreaterThanOrEqual(2);
        }
        for (const n of s.nodes) {
          const w = n.w ?? 150;
          expect(n.x - w / 2 >= 0 && n.x + w / 2 <= 960, `${v.id}#${i} ${n.id} x`).toBe(true);
          expect(n.y >= 20 && n.y <= 380, `${v.id}#${i} ${n.id} y`).toBe(true);
        }
      }
      for (const s of v.sources) expect(s.url.startsWith("http")).toBe(true);
    }
  });

  it("nodes in a scene don't overlap", () => {
    const box = (n: { x: number; y: number; w?: number; rows?: string[]; sub?: string }) => {
      const w = n.w ?? 150;
      const h = n.rows?.length ? 48 + n.rows.length * 20 : n.sub ? 54 : 44;
      return { l: n.x - w / 2, r: n.x + w / 2, t: n.y - h / 2, b: n.y + h / 2 };
    };
    for (const v of VISUAL_LESSONS) {
      for (const [i, s] of v.scenes.entries()) {
        for (let a = 0; a < s.nodes.length; a++) {
          for (let b = a + 1; b < s.nodes.length; b++) {
            const A = box(s.nodes[a]);
            const B = box(s.nodes[b]);
            const overlap = A.l < B.r + 8 && B.l < A.r + 8 && A.t < B.b + 6 && B.t < A.b + 6;
            expect(overlap, `${v.id}#${i}: ${s.nodes[a].id} overlaps ${s.nodes[b].id}`).toBe(false);
          }
        }
      }
    }
  });
});

describe("visual lesson intros", () => {
  it("every visual lesson has a complete beginner intro", () => {
    for (const v of VISUAL_LESSONS) {
      expect(v.intro, `${v.id} intro`).toBeTruthy();
      expect(v.intro!.what.length).toBeGreaterThan(80);
      expect(v.intro!.problem.length).toBeGreaterThan(80);
      expect(v.intro!.analogy.length).toBeGreaterThan(40);
      expect(v.intro!.useCases.length).toBeGreaterThanOrEqual(3);
      expect(v.intro!.terms.length).toBeGreaterThanOrEqual(4);
    }
  });
});

describe("visual lesson coverage", () => {
  it("covers all of LLD Phase 1 and HLD Phase 1 lessons", async () => {
    const { ALL_ITEMS } = await import("../src/content/index.ts");
    const ids = new Set(VISUAL_LESSONS.map((v) => v.id));
    const phase1 = ALL_ITEMS.filter((i) => (i.moduleId === "lld-oop" || i.moduleId === "lld-java" || i.moduleId === "hld-fundamentals") && i.kind === "lesson");
    expect(phase1.length).toBeGreaterThan(20);
    for (const i of phase1) expect(ids.has(i.id), `missing visual for ${i.id}`).toBe(true);
  });

  it("LLD lessons show code and every lesson in those phases has 3+ examples", () => {
    for (const v of VISUAL_LESSONS) {
      if ((v.id.startsWith("lld-oop-") || v.id.startsWith("lld-java-")) && !v.id.includes("uml")) {
        expect(v.scenes.some((s) => s.code), `${v.id} has no code`).toBe(true);
      }
      if (!v.id.startsWith("sd-")) {
        expect((v.examples ?? []).length, `${v.id} examples`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("lesson practice", () => {
  it("every visual lesson has a try-first prompt and a 4+ question quiz", async () => {
    const { PRACTICE } = await import("../src/content/practice/index.ts");
    const ids = new Set(VISUAL_LESSONS.map((v) => v.id));
    for (const id of Object.keys(PRACTICE)) expect(ids.has(id), `practice for unknown lesson ${id}`).toBe(true);
    for (const v of VISUAL_LESSONS) {
      const p = v.practice;
      expect(p, `${v.id} has no practice`).toBeTruthy();
      expect(p!.tryFirst.prompt.length > 30 && p!.tryFirst.answer.length > 40 && p!.tryFirst.hints.length >= 1, `${v.id} try-first`).toBe(true);
      expect(p!.quiz.length, `${v.id} quiz size`).toBeGreaterThanOrEqual(4);
      for (const q of p!.quiz) {
        expect(q.options.length, `${v.id}: ${q.q}`).toBeGreaterThanOrEqual(3);
        expect(new Set(q.options).size, `${v.id} duplicate options`).toBe(q.options.length);
        expect(q.answer >= 0 && q.answer < q.options.length, `${v.id} answer index`).toBe(true);
        expect(q.why.length).toBeGreaterThan(20);
      }
    }
  });

  it("shuffling keeps the correct option and spreads answer positions", async () => {
    const { shuffleQuestion } = await import("../src/content/practice/index.ts");
    const q = { q: "x", options: ["a", "b", "c", "d"], answer: 1, why: "because it is b" };
    const s = shuffleQuestion(q, "seed");
    expect(s.options[s.answer]).toBe("b");
    const counts = [0, 0, 0, 0];
    for (const v of VISUAL_LESSONS) for (const qq of v.practice!.quiz) if (qq.options.length === 4) counts[qq.answer]++;
    const total = counts.reduce((a, b) => a + b, 0);
    for (const c of counts) expect(c / total).toBeLessThan(0.4);
  });
});
