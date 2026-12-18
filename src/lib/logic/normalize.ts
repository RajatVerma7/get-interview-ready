/**
 * Title / URL normalisation used for duplicate detection and link building.
 */

const STOP_PREFIXES = /^(lc|leetcode|gfg|geeksforgeeks)\s*[-:#]?\s*/i;

/** "Two Sum" / "two-sum" / "1. Two Sum" → "two sum" */
export function normalizeTitle(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(STOP_PREFIXES, "")
    .replace(/^\s*\d+\s*[.)\-:]\s*/, "") // leading problem number "42. "
    .replace(/\b(i{1,3}|iv|v)\b/gi, (m) => ({ i: "1", ii: "2", iii: "3", iv: "4", v: "5" })[m.toLowerCase()] ?? m)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|a|an|of|in|problem)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Extracts the problem slug from a LeetCode problem URL, if it is one. */
export function leetcodeSlug(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/leetcode\.(?:com|cn)\/problems\/([a-z0-9-]+)/i);
  return m ? m[1].toLowerCase() : null;
}

/** Extracts a stable slug from a GeeksforGeeks problem/article URL, if it is one. */
export function gfgSlug(url: string | null | undefined): string | null {
  if (!url) return null;
  const m =
    url.match(/geeksforgeeks\.org\/problems\/([a-z0-9-]+)/i) ??
    url.match(/geeksforgeeks\.org\/(?:[a-z0-9-]+\/)*([a-z0-9-]+)\/?(?:[?#].*)?$/i);
  if (!m) return null;
  // Practice slugs often end in a numeric id, e.g. "kadanes-algorithm-1587115620"
  return m[1].toLowerCase().replace(/-\d{6,}$/, "");
}

export function isLeetcodeProblemUrl(url: string | null | undefined): boolean {
  return leetcodeSlug(url) !== null;
}

export function isGfgUrl(url: string | null | undefined): boolean {
  return !!url && /^https?:\/\/(www\.|practice\.)?geeksforgeeks\.org\//i.test(url) && !/\/search|[?&]q=/.test(url);
}

/** Title-specific search links, used (and labelled) when no canonical URL is known. */
export function leetcodeSearchUrl(title: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`site:leetcode.com/problems ${title}`)}`;
}

export function gfgSearchUrl(title: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`site:geeksforgeeks.org ${title}`)}`;
}

export function slugToTitle(slug: string): string {
  return slug
    .split("-")
    .map((w) => (w.length <= 2 && /^(ii|iv|vi)$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * The key used to decide whether two rows describe the same problem.
 * Prefers the LeetCode slug (most canonical), then the normalised title.
 */
export function problemKey(input: { title: string; leetcode_url?: string | null }): string {
  const slug = leetcodeSlug(input.leetcode_url);
  if (slug) return `lc:${slug}`;
  return `t:${normalizeTitle(input.title)}`;
}

/** Cheap similarity (token Jaccard) for "possible duplicate" hints. */
export function titleSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeTitle(a).split(" ").filter(Boolean));
  const tb = new Set(normalizeTitle(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}
