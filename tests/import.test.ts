import { describe, expect, it } from "vitest";
import { analyzeRows, detectColumns, mapDifficulty, mapTopic, toProblemRows, type RawRow } from "../src/lib/logic/import.ts";

const row = (r: number, cells: Record<string, string | { text: string; link?: string }>, sheet = "Sheet1"): RawRow => ({
  sheet, row: r, cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, typeof v === "string" ? { text: v } : v])),
});

describe("import", () => {
  it("detects common column headers", () => {
    const m = detectColumns(["S.No", "Problem Name", "Topic", "Difficulty", "LeetCode Link", "GFG Link", "Priority"]);
    expect(m["Problem Name"]).toBe("title");
    expect(m["LeetCode Link"]).toBe("lc_url");
    expect(m["GFG Link"]).toBe("gfg_url");
    expect(m["S.No"]).toBe("ignore");
  });
  it("maps topics and difficulty", () => {
    expect(mapTopic("Dynamic Programming")).toBe("dynamic-programming");
    expect(mapTopic("", "Graphs")).toBe("graphs");
    expect(mapDifficulty("E")).toBe("Easy");
    expect(mapDifficulty("??")).toBeNull();
  });
  it("merges equivalent LC/GfG rows, keeps platform titles, reports skips", () => {
    const mapping = { Problem: "title", Topic: "topic", Difficulty: "difficulty", Link: "url" } as const;
    const rows = [
      row(2, { Problem: "Kadane's Algorithm", Topic: "Arrays", Difficulty: "Medium", Link: "https://www.geeksforgeeks.org/problems/kadanes-algorithm-1587115620/1" }),
      row(3, { Problem: "Maximum Subarray", Topic: "Arrays", Difficulty: "Medium", Link: "https://leetcode.com/problems/maximum-subarray/" }),
      row(4, { Problem: "maximum subarray", Topic: "Arrays", Difficulty: "Medium", Link: "" }),
      row(5, { Problem: "", Topic: "", Difficulty: "", Link: "" }),
      row(6, { Problem: { text: "Two Sum", link: "https://leetcode.com/problems/two-sum/description/" }, Topic: "Hashing", Difficulty: "Easy", Link: "" }),
    ];
    const a = analyzeRows(rows, mapping as never, []);
    expect(a.records.map((r) => r.title)).toEqual(["Kadane's Algorithm", "Maximum Subarray", "Two Sum"]);
    expect(a.mergedCount).toBe(1); // row 4 merged into row 3
    expect(a.skipped).toHaveLength(1);
    expect(a.records[2].leetcode_url).toBe("https://leetcode.com/problems/two-sum/");
    const out = toProblemRows(a.records, "u", "b", {}, "arrays-strings");
    expect(out.find((p) => p.title === "Kadane's Algorithm")?.source).toBe("GeeksforGeeks");
    expect(out.every((p) => p.dataset === "workbook")).toBe(true);
  });
  it("flags rows that already exist in the user's imports", () => {
    const a = analyzeRows([row(2, { Problem: "Two Sum", Link: "https://leetcode.com/problems/two-sum/" })], { Problem: "title", Link: "url" }, [
      { id: "x", title: "Two Sum", leetcode_url: "https://leetcode.com/problems/two-sum/", gfg_url: null, normalized_key: "lc:two-sum", dataset: "workbook", owner_id: "u" },
    ]);
    expect(a.records[0].status).toBe("existing");
    expect(toProblemRows(a.records, "u", "b", {}, "arrays-strings")).toHaveLength(0);
  });
  it("uses search links (labelled) instead of inventing URLs", () => {
    const a = analyzeRows([row(2, { Problem: "Rat in a Maze", Platform: "GFG" })], { Problem: "title", Platform: "source" }, []);
    const [p] = toProblemRows(a.records, "u", "b", {}, "backtracking-tries");
    expect(p.gfg_url_is_search).toBe(true);
    expect(p.gfg_url).toContain("google.com/search");
  });
});

describe("catalog matches", () => {
  it("skips rows already in the shared catalog from the GfG Google sheet", () => {
    const a = analyzeRows([row(2, { Problem: "Kadane's Algorithm", Link: "https://www.geeksforgeeks.org/dsa/largest-sum-contiguous-subarray/" })], { Problem: "title", Link: "url" }, [
      { id: "c", title: "Maximum Subarray", leetcode_url: "https://leetcode.com/problems/maximum-subarray/", gfg_url: "https://www.geeksforgeeks.org/dsa/largest-sum-contiguous-subarray/", normalized_key: "lc:maximum-subarray", dataset: "starter", owner_id: null, lists: ["gfg-google-sde"] },
    ]);
    expect(a.records[0].status).toBe("existing");
    expect(a.records[0].existingReason).toContain("GfG Google sheet");
  });
});
