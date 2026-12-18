import { ALL_ITEMS, TRACKS } from "../src/content/index.ts";
const ids = new Set<string>();
for (const i of ALL_ITEMS) { if (ids.has(i.id)) throw new Error("dup " + i.id); ids.add(i.id); if (i.week < 1 || i.week > 12) throw new Error("week " + i.id); }
for (const t of TRACKS) console.log(t.id.padEnd(20), t.modules.map((m) => `${m.id}:${m.items.length}`).join("  "));
const kinds: Record<string, number> = {};
for (const i of ALL_ITEMS) kinds[i.kind] = (kinds[i.kind] ?? 0) + 1;
console.log("total", ALL_ITEMS.length, kinds);
