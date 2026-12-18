/**
 * Workbook import: column detection, normalisation, duplicate detection and
 * equivalence mapping. Pure functions — parsing of the .xlsx happens in the UI.
 */
import { defaultWeek } from "../constants.ts";
import type { Difficulty, Priority, Problem, Source } from "../types.ts";
import { gfgSearchUrl, gfgSlug, isGfgUrl, leetcodeSearchUrl, leetcodeSlug, normalizeTitle, slugToTitle, titleSimilarity } from "./normalize.ts";

export interface RawCell { text: string; link?: string }
export interface RawRow { sheet: string; row: number; cells: Record<string, RawCell> }

export type Field = "title" | "lc_title" | "gfg_title" | "topic" | "subtopic" | "difficulty" | "priority" | "lc_url" | "gfg_url" | "url" | "source" | "week" | "ignore";

export const FIELD_LABEL: Record<Field, string> = {
  title: "Problem name", lc_title: "LeetCode title", gfg_title: "GfG title", topic: "Topic", subtopic: "Subtopic / pattern",
  difficulty: "Difficulty", priority: "Priority", lc_url: "LeetCode URL", gfg_url: "GfG URL", url: "Link (any)", source: "Platform", week: "Week", ignore: "Ignore",
};

const HEADER_RULES: [Field, RegExp][] = [
  ["lc_url", /(leet\s*code|^lc)\b.*(link|url)|(link|url).*(leet|lc)\b/i],
  ["gfg_url", /(gfg|geeks).*(link|url)|(link|url).*(gfg|geeks)/i],
  ["lc_title", /(leet\s*code|^lc)\b.*(name|title|problem|question)/i],
  ["gfg_title", /(gfg|geeks).*(name|title|problem|question)/i],
  ["subtopic", /sub\s*-?\s*topic|pattern|technique|concept/i],
  ["topic", /topic|category|section|module|chapter/i],
  ["difficulty", /difficult|level|hardness/i],
  ["priority", /priority|tier|importance|tag/i],
  ["source", /platform|source|site/i],
  ["week", /^week|day\b|^w\d/i],
  ["url", /link|url|href/i],
  ["title", /problem|question|name|title|task/i],
];

/** Guess which field each header represents. */
export function detectColumns(headers: string[]): Record<string, Field> {
  const out: Record<string, Field> = {};
  const used = new Set<Field>();
  for (const h of headers) {
    const rule = HEADER_RULES.find(([f, re]) => re.test(h.trim()) && (f === "url" || !used.has(f)));
    const f = rule ? rule[0] : "ignore";
    out[h] = f;
    if (f !== "url" && f !== "ignore") used.add(f);
  }
  // A lone "leetcode"/"gfg" header (often a hyperlink column) → URL
  for (const h of headers) {
    if (out[h] !== "ignore") continue;
    if (/^(leet\s*code|lc)$/i.test(h.trim())) out[h] = "lc_url";
    else if (/^(gfg|geeks\s*for\s*geeks)$/i.test(h.trim())) out[h] = "gfg_url";
  }
  return out;
}

const TOPIC_KEYWORDS: [string, RegExp][] = [
  ["dynamic-programming", /\bdp\b|dynamic|knapsack|memo|subsequence|lis\b|lcs\b/i],
  ["graphs", /graph|bfs|dfs|dijkstra|topolog|union\s*find|disjoint|mst|spanning|shortest path/i],
  ["trees-bst", /tree|bst|binary search tree|traversal|lca/i],
  ["backtracking-tries", /backtrack|trie|recursion|permutation|subset/i],
  ["heaps-greedy", /heap|priority queue|greedy/i],
  ["linked-lists-stacks-queues", /linked\s*list|stack|queue|monotonic|deque/i],
  ["binary-search-intervals", /binary search|search|interval|sorting|sort\b/i],
  ["advanced-ds-algorithms", /segment|fenwick|\bbit\b|advanced|trie[- ]?less|sparse table|bit\s*manip.*advanced/i],
  ["matrices-patterns", /matri|grid|2d|bit\s*manip|math|design|misc|other/i],
  ["arrays-strings", /array|string|hash|prefix|two pointer|sliding|window|kadane/i],
];

export function mapTopic(raw: string, sheetName = ""): string | null {
  const s = `${raw}`.trim();
  if (!s && !sheetName) return null;
  for (const [id, re] of TOPIC_KEYWORDS) if (re.test(s)) return id;
  for (const [id, re] of TOPIC_KEYWORDS) if (re.test(sheetName)) return id;
  return null;
}

export function mapDifficulty(raw: string): Difficulty | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (/^(e|easy|school|basic|beginner)/.test(s)) return "Easy";
  if (/^(m|med|medium|intermediate)/.test(s)) return "Medium";
  if (/^(h|hard|expert|advanced)/.test(s)) return "Hard";
  return null;
}

export function mapPriority(raw: string): Priority {
  const s = raw.trim().toLowerCase();
  if (/special|optional|bonus|low|extra|stretch/.test(s)) return "Specialist";
  if (/advanc|medium|good|recommended|important/.test(s)) return "Advanced";
  return "Core";
}

export interface ImportRecord {
  key: string;
  title: string;
  lc_title: string | null;
  gfg_title: string | null;
  topic_id: string | null;
  topic_raw: string;
  subtopic: string;
  difficulty: Difficulty;
  priority: Priority;
  week: number | null;
  leetcode_url: string | null;
  gfg_url: string | null;
  sources: { sheet: string; row: number }[];
  flags: string[];
  status: "new" | "existing";
  existingId?: string;
  existingReason?: string;
  possibleDuplicateOf?: string;
}

export interface SkippedRow { sheet: string; row: number; reason: string; preview: string }

export interface ImportAnalysis {
  records: ImportRecord[];
  skipped: SkippedRow[];
  mergedCount: number; // rows folded into another row (duplicates / equivalents)
  totalRows: number;
  unmappedTopics: string[];
}

function cellText(row: RawRow, header: string | undefined): RawCell {
  return header ? (row.cells[header] ?? { text: "" }) : { text: "" };
}

function classifyUrl(u: string | undefined): "lc" | "gfg" | null {
  if (!u) return null;
  if (leetcodeSlug(u)) return "lc";
  if (isGfgUrl(u)) return "gfg";
  return null;
}

/**
 * Turn raw rows into de-duplicated records. Nothing is dropped silently:
 * every row ends up as a record, as a merge into another record, or in `skipped` with a reason.
 */
export function analyzeRows(rows: RawRow[], mapping: Record<string, Field>, existing: (Pick<Problem, "id" | "title" | "leetcode_url" | "gfg_url" | "normalized_key" | "dataset" | "owner_id"> & { lists?: string[] })[]): ImportAnalysis {
  const headersFor = (f: Field) => Object.entries(mapping).filter(([, v]) => v === f).map(([h]) => h);
  const H = {
    title: headersFor("title")[0], lc_title: headersFor("lc_title")[0], gfg_title: headersFor("gfg_title")[0], topic: headersFor("topic")[0],
    subtopic: headersFor("subtopic")[0], difficulty: headersFor("difficulty")[0], priority: headersFor("priority")[0], lc_url: headersFor("lc_url")[0],
    gfg_url: headersFor("gfg_url")[0], urls: headersFor("url"), source: headersFor("source")[0], week: headersFor("week")[0],
  };

  const skipped: SkippedRow[] = [];
  const byKey = new Map<string, ImportRecord>();
  let merged = 0;
  const unmapped = new Set<string>();

  for (const row of rows) {
    const titleCell = cellText(row, H.title);
    const lcTitleCell = cellText(row, H.lc_title);
    const gfgTitleCell = cellText(row, H.gfg_title);
    // Collect candidate URLs from URL columns and hyperlinks on any title cell.
    const urls = [cellText(row, H.lc_url), cellText(row, H.gfg_url), ...H.urls.map((h) => cellText(row, h)), titleCell, lcTitleCell, gfgTitleCell]
      .flatMap((c) => [c.link, /^https?:\/\//i.test(c.text) ? c.text : undefined])
      .filter((u): u is string => !!u);
    let lcUrl: string | null = null;
    let gfgUrl: string | null = null;
    for (const u of urls) {
      const k = classifyUrl(u);
      if (k === "lc" && !lcUrl) lcUrl = `https://leetcode.com/problems/${leetcodeSlug(u)}/`;
      if (k === "gfg" && !gfgUrl) gfgUrl = u.split("#")[0];
    }

    const flags: string[] = [];
    let title = [titleCell.text, lcTitleCell.text, gfgTitleCell.text].map((t) => t.trim()).find((t) => t && !/^https?:\/\//i.test(t)) ?? "";
    if (!title && lcUrl) { title = slugToTitle(leetcodeSlug(lcUrl)!); flags.push("Title derived from LeetCode URL"); }
    if (!title && gfgUrl && gfgSlug(gfgUrl)) { title = slugToTitle(gfgSlug(gfgUrl)!); flags.push("Title derived from GfG URL"); }

    const preview = Object.values(row.cells).map((c) => c.text).filter(Boolean).join(" · ").slice(0, 120);
    if (!title) {
      skipped.push({ sheet: row.sheet, row: row.row, reason: preview ? "No problem name or recognisable LeetCode/GfG link" : "Empty row", preview });
      continue;
    }
    if (H.title && normalizeTitle(title) === normalizeTitle(H.title)) {
      skipped.push({ sheet: row.sheet, row: row.row, reason: "Repeated header row", preview });
      continue;
    }

    const topicRaw = cellText(row, H.topic).text.trim();
    const subtopic = cellText(row, H.subtopic).text.trim();
    const topic_id = mapTopic(topicRaw || subtopic, row.sheet);
    if (!topic_id) unmapped.add(topicRaw || row.sheet || "(blank)");
    const diffRaw = cellText(row, H.difficulty).text;
    let difficulty = mapDifficulty(diffRaw);
    if (!difficulty) { difficulty = "Medium"; flags.push(diffRaw ? `Unknown difficulty "${diffRaw}" → Medium` : "No difficulty → Medium"); }
    const weekNum = Number.parseInt(cellText(row, H.week).text.replace(/\D+/g, ""), 10);
    const sourceRaw = cellText(row, H.source).text.toLowerCase();
    if (!lcUrl && !gfgUrl && sourceRaw) flags.push(`No verified link (platform: ${sourceRaw})`);

    const lcTitle = lcTitleCell.text.trim() || (lcUrl || /leet/.test(sourceRaw) ? title : "") || null;
    const gfgTitle = gfgTitleCell.text.trim() || (gfgUrl || /gfg|geeks/.test(sourceRaw) ? title : "") || null;

    const rec: ImportRecord = {
      key: "",
      title, lc_title: lcTitle, gfg_title: gfgTitle, topic_id, topic_raw: topicRaw || row.sheet, subtopic: subtopic || topicRaw,
      difficulty, priority: mapPriority(cellText(row, H.priority).text), week: Number.isFinite(weekNum) && weekNum >= 1 && weekNum <= 12 ? weekNum : null,
      leetcode_url: lcUrl, gfg_url: gfgUrl, sources: [{ sheet: row.sheet, row: row.row }], flags, status: "new",
    };

    // Equivalence: same LC slug, same GfG slug, or same normalised title.
    const keys = [lcUrl && `lc:${leetcodeSlug(lcUrl)}`, gfgUrl && gfgSlug(gfgUrl) && `gfg:${gfgSlug(gfgUrl)}`, `t:${normalizeTitle(title)}`].filter(Boolean) as string[];
    const hit = keys.map((k) => byKey.get(k)).find(Boolean);
    if (hit) {
      merged++;
      hit.sources.push(...rec.sources);
      hit.leetcode_url ??= rec.leetcode_url;
      hit.gfg_url ??= rec.gfg_url;
      // Preserve platform-specific titles from whichever row had that platform.
      if (rec.leetcode_url && rec.lc_title && !hit.lc_title) hit.lc_title = rec.lc_title;
      if (rec.gfg_url && rec.gfg_title && !hit.gfg_title) hit.gfg_title = rec.gfg_title;
      if (!hit.lc_title && rec.lc_title) hit.lc_title = rec.lc_title;
      if (!hit.gfg_title && rec.gfg_title) hit.gfg_title = rec.gfg_title;
      hit.topic_id ??= rec.topic_id;
      hit.week ??= rec.week;
      if (rec.title !== hit.title && !hit.flags.some((f) => f.startsWith("Also listed as"))) hit.flags.push(`Also listed as "${rec.title}" (${rec.sources[0].sheet} r${rec.sources[0].row})`);
      for (const k of keys) byKey.set(k, hit);
      continue;
    }
    for (const k of keys) byKey.set(k, rec);
  }

  const records = [...new Set(byKey.values())];
  // Possible duplicates (similar titles, different keys) — flagged, never merged automatically.
  for (let i = 0; i < records.length; i++) {
    for (let j = i + 1; j < records.length; j++) {
      const a = records[i], b = records[j];
      if (a.possibleDuplicateOf || b.possibleDuplicateOf) continue;
      if (titleSimilarity(a.title, b.title) >= 0.8) b.possibleDuplicateOf = a.title;
    }
  }

  // Compare with problems the user already imported (starter matches are informational).
  const existingByKey = new Map<string, (typeof existing)[number]>();
  for (const e of existing) {
    const ks = [e.leetcode_url && leetcodeSlug(e.leetcode_url) && `lc:${leetcodeSlug(e.leetcode_url)}`, e.gfg_url && gfgSlug(e.gfg_url) && `gfg:${gfgSlug(e.gfg_url)}`, `t:${normalizeTitle(e.title)}`].filter(Boolean) as string[];
    for (const k of ks) if (!existingByKey.has(k) || e.owner_id) existingByKey.set(k, e);
  }
  for (const r of records) {
    const ks = [r.leetcode_url && `lc:${leetcodeSlug(r.leetcode_url)}`, r.gfg_url && gfgSlug(r.gfg_url) && `gfg:${gfgSlug(r.gfg_url)}`, `t:${normalizeTitle(r.title)}`].filter(Boolean) as string[];
    r.key = r.leetcode_url ? `lc:${leetcodeSlug(r.leetcode_url)}` : `t:${normalizeTitle(r.title)}`;
    const e = ks.map((k) => existingByKey.get(k)).find(Boolean);
    if (e?.owner_id) { r.status = "existing"; r.existingId = e.id; r.existingReason = "already imported"; }
    else if (e && (e.dataset === "gfg_google" || (e.lists ?? []).includes("gfg-google-sde"))) {
      // Already in the shared catalog from the GfG Google SDE sheet — track progress on that entry instead of duplicating it.
      r.status = "existing"; r.existingId = e.id; r.existingReason = "already in catalog (GfG Google sheet)";
    } else if (e && e.dataset === "starter") r.flags.push("Also in the starter set");
  }

  return { records, skipped, mergedCount: merged, totalRows: rows.length, unmappedTopics: [...unmapped] };
}

/** Rows ready for insertion into public.problems. */
export function toProblemRows(records: ImportRecord[], ownerId: string, batchId: string, topicOverrides: Record<string, string>, fallbackTopic: string) {
  return records.filter((r) => r.status === "new").map((r) => {
    const topic_id = r.topic_id ?? topicOverrides[r.topic_raw] ?? fallbackTopic;
    const hasLc = !!r.leetcode_url, hasGfg = !!r.gfg_url;
    const source: Source = hasLc && hasGfg ? "Both" : hasGfg ? "GeeksforGeeks" : hasLc ? "LeetCode" : r.gfg_title && !r.lc_title ? "GeeksforGeeks" : "LeetCode";
    // Never invent canonical URLs: missing ones become labelled title searches for the platform the row belongs to.
    const leetcode_url = r.leetcode_url ?? (source === "LeetCode" || r.lc_title ? leetcodeSearchUrl(r.lc_title ?? r.title) : null);
    const gfg_url = r.gfg_url ?? (source === "GeeksforGeeks" || r.gfg_title ? gfgSearchUrl(r.gfg_title ?? r.title) : null);
    return {
      owner_id: ownerId,
      title: r.title,
      lc_title: r.lc_title,
      gfg_title: r.gfg_title,
      topic_id,
      subtopic: r.subtopic,
      difficulty: r.difficulty,
      source,
      priority: r.priority,
      week: r.week ?? defaultWeek(topic_id, r.subtopic),
      leetcode_url,
      gfg_url,
      lc_url_is_search: !r.leetcode_url && !!leetcode_url,
      gfg_url_is_search: !r.gfg_url && !!gfg_url,
      dataset: "workbook" as const,
      normalized_key: r.key,
      import_batch_id: batchId,
    };
  });
}
