import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VIDEOS } from "../src/content/videos.ts";
import { ITEM_BY_ID } from "../src/content/index.ts";

const pub = (p: string) => join(__dirname, "..", "public", p);

describe("videos", () => {
  it("each video maps to a real learning item, once, and its files exist", () => {
    const seen = new Set<string>();
    for (const v of VIDEOS) {
      expect(ITEM_BY_ID.has(v.id), v.id).toBe(true);
      expect(seen.has(v.id), `duplicate ${v.id}`).toBe(false);
      seen.add(v.id);
      for (const f of [v.src, v.poster, v.captions]) if (f) expect(existsSync(pub(f)), f).toBe(true);
    }
  });

  it("chapters start at 0, increase, and stay inside the video", () => {
    for (const v of VIDEOS) {
      expect(v.chapters[0]?.at).toBe(0);
      v.chapters.forEach((c, i) => {
        if (i) expect(c.at).toBeGreaterThan(v.chapters[i - 1].at);
        expect(c.at).toBeLessThan(v.durationSec);
      });
    }
  });
});
