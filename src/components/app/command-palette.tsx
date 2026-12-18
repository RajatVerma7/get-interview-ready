"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { Code2, FileText, Search } from "lucide-react";
import { useData, visibleProblems } from "@/lib/store";
import { ALL_ITEMS, TRACK_BY_ID } from "@/content";
import { NAV } from "./nav";
import { normalizeTitle } from "@/lib/logic/normalize";
import { cn } from "@/lib/utils";

interface Result { id: string; label: string; sub: string; href: string; kind: "page" | "problem" | "item" }

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const problems = useData((s) => visibleProblems(s));
  const [q, setQ] = React.useState("");
  const [idx, setIdx] = React.useState(0);

  const results = React.useMemo<Result[]>(() => {
    const term = normalizeTitle(q);
    const pages: Result[] = NAV.flatMap((g) => g.items).map((i) => ({ id: i.href, label: i.label, sub: "Page", href: i.href, kind: "page" }));
    if (!term) return pages.slice(0, 12);
    const match = (s: string) => normalizeTitle(s).includes(term);
    const out: Result[] = [
      ...pages.filter((p) => match(p.label)),
      ...problems.filter((p) => match(p.title) || match(p.subtopic) || (p.gfg_title ? match(p.gfg_title) : false)).slice(0, 25)
        .map((p) => ({ id: p.id, label: p.title, sub: `DSA · ${p.difficulty} · ${p.subtopic || p.topic_id}`, href: `/problems/${p.id}`, kind: "problem" as const })),
      ...ALL_ITEMS.filter((i) => match(i.title)).slice(0, 25)
        .map((i) => ({ id: i.id, label: i.title, sub: `${TRACK_BY_ID.get(i.trackId)?.short} · ${i.level}`, href: `/learn/${i.id}`, kind: "item" as const })),
    ];
    return out.slice(0, 40);
  }, [q, problems]);

  React.useEffect(() => setIdx(0), [q]);
  React.useEffect(() => { if (!open) setQ(""); }, [open]);

  const go = (r: Result) => { onOpenChange(false); router.push(r.href); };

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border bg-surface shadow-2xl">
          <D.Title className="sr-only">Search</D.Title>
          <D.Description className="sr-only">Search pages, DSA problems and design topics</D.Description>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
                if (e.key === "Enter" && results[idx]) go(results[idx]);
              }}
              placeholder="Search problems, topics, patterns, system designs…"
              className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-[50vh] overflow-y-auto p-1 scroll-thin">
            {results.length === 0 ? <p className="px-3 py-6 text-center text-sm text-muted-foreground">No results for “{q}”.</p> : null}
            {results.map((r, i) => (
              <button
                key={`${r.kind}-${r.id}`}
                onMouseEnter={() => setIdx(i)}
                onClick={() => go(r)}
                className={cn("flex w-full items-center gap-3 rounded px-2.5 py-2 text-left cursor-pointer", i === idx && "bg-muted")}
              >
                {r.kind === "problem" ? <Code2 className="size-4 text-muted-foreground" /> : <FileText className="size-4 text-muted-foreground" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{r.label}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{r.sub}</span>
                </span>
              </button>
            ))}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
