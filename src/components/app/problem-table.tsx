"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowDownUp, Bookmark, BookmarkCheck, CalendarClock, FilterX, Search } from "lucide-react";
import { DIFFICULTIES, DIFFICULTY_RANK, PRIORITIES, PRIORITY_RANK, STATUSES, STATUS_LABEL, STATUS_RANK, TOPIC_NAME } from "@/lib/constants";
import type { ProblemView } from "@/lib/types";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { relativeDay } from "@/lib/logic/dates";
import { normalizeTitle } from "@/lib/logic/normalize";
import { Input, NativeSelect } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DifficultyBadge, PriorityBadge, StatusBadge } from "./badges";
import { ProblemActions, ProblemLinks, QuickStatus } from "./problem-bits";
import { EmptyState } from "./page";
import { cn } from "@/lib/utils";

export interface Filters {
  q: string;
  topic: string;
  difficulty: string;
  platform: string;
  priority: string;
  status: string;
  revision: string; // "" | "due" | "scheduled"
  list: string; // "" | "google" | "starter" | "workbook"
  bookmarked: boolean;
  sort: "default" | "name" | "difficulty" | "status" | "priority";
  dir: "asc" | "desc";
}

export const EMPTY_FILTERS: Filters = { q: "", topic: "", difficulty: "", platform: "", priority: "", status: "", revision: "", list: "", bookmarked: false, sort: "default", dir: "asc" };

export function applyFilters(rows: ProblemView[], f: Filters): ProblemView[] {
  const term = normalizeTitle(f.q);
  let out = rows.filter((p) => {
    if (term && !(normalizeTitle(p.title).includes(term) || normalizeTitle(p.subtopic).includes(term) || (p.gfg_title && normalizeTitle(p.gfg_title).includes(term)) || (p.lc_title && normalizeTitle(p.lc_title).includes(term)))) return false;
    if (f.topic && p.topic_id !== f.topic) return false;
    if (f.difficulty && p.difficulty !== f.difficulty) return false;
    if (f.platform === "LeetCode" && !(p.source === "LeetCode" || p.source === "Both")) return false;
    if (f.platform === "GeeksforGeeks" && !(p.source === "GeeksforGeeks" || p.source === "Both")) return false;
    if (f.platform === "Both" && p.source !== "Both") return false;
    if (f.priority && p.priority !== f.priority) return false;
    if (f.status === "needs_practice" ? !p.progress?.needs_practice : f.status && p.status !== f.status) return false;
    if (f.revision === "due" && !p.revisionDue) return false;
    if (f.revision === "scheduled" && !p.nextRevision) return false;
    if (f.bookmarked && !p.bookmarked) return false;
    if (f.list === "google" && !(p.lists ?? []).includes("gfg-google-sde")) return false;
    if (f.list === "starter" && p.dataset !== "starter") return false;
    if (f.list === "workbook" && p.dataset !== "workbook") return false;
    return true;
  });
  const sign = f.dir === "asc" ? 1 : -1;
  const cmp: Record<Filters["sort"], (a: ProblemView, b: ProblemView) => number> = {
    default: (a, b) => (a.week ?? 99) - (b.week ?? 99) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty] || a.title.localeCompare(b.title),
    name: (a, b) => a.title.localeCompare(b.title),
    difficulty: (a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty] || a.title.localeCompare(b.title),
    status: (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.title.localeCompare(b.title),
    priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.title.localeCompare(b.title),
  };
  out = [...out].sort((a, b) => sign * cmp[f.sort](a, b));
  return out;
}

export function FilterBar({ f, setF, hideTopic, topics }: { f: Filters; setF: (f: Filters) => void; hideTopic?: boolean; topics: { id: string; name: string }[] }) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF({ ...f, [k]: v });
  const active = JSON.stringify({ ...f, sort: "default", dir: "asc" }) !== JSON.stringify({ ...EMPTY_FILTERS });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search problems, subtopics…" className="pl-8" aria-label="Search problems" />
        </div>
        <div className="flex items-center gap-1">
          <ArrowDownUp className="size-3.5 text-muted-foreground" />
          <NativeSelect value={f.sort} onChange={(e) => set("sort", e.target.value as Filters["sort"])} aria-label="Sort by">
            <option value="default">Roadmap order</option>
            <option value="name">Name</option>
            <option value="difficulty">Difficulty</option>
            <option value="status">Status</option>
            <option value="priority">Priority</option>
          </NativeSelect>
          <Button variant="secondary" size="sm" onClick={() => set("dir", f.dir === "asc" ? "desc" : "asc")} aria-label="Toggle sort direction">{f.dir === "asc" ? "Asc" : "Desc"}</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!hideTopic ? (
          <NativeSelect value={f.topic} onChange={(e) => set("topic", e.target.value)} aria-label="Topic">
            <option value="">All topics</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </NativeSelect>
        ) : null}
        <NativeSelect value={f.difficulty} onChange={(e) => set("difficulty", e.target.value)} aria-label="Difficulty">
          <option value="">Any difficulty</option>
          {DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}
        </NativeSelect>
        <NativeSelect value={f.platform} onChange={(e) => set("platform", e.target.value)} aria-label="Platform">
          <option value="">Any platform</option>
          <option value="LeetCode">LeetCode</option>
          <option value="GeeksforGeeks">GeeksforGeeks</option>
          <option value="Both">On both</option>
        </NativeSelect>
        <NativeSelect value={f.priority} onChange={(e) => set("priority", e.target.value)} aria-label="Priority">
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </NativeSelect>
        <NativeSelect value={f.status} onChange={(e) => set("status", e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          <option value="needs_practice">Needs practice</option>
        </NativeSelect>
        <NativeSelect value={f.revision} onChange={(e) => set("revision", e.target.value)} aria-label="Revision">
          <option value="">Any revision state</option>
          <option value="due">Revision due</option>
          <option value="scheduled">Revision scheduled</option>
        </NativeSelect>
        <NativeSelect value={f.list} onChange={(e) => set("list", e.target.value)} aria-label="Problem list">
          <option value="">All lists</option>
          <option value="google">GfG Google SDE sheet</option>
          <option value="workbook">My workbook</option>
          <option value="starter">Starter set</option>
        </NativeSelect>
        <Button variant={f.bookmarked ? "default" : "secondary"} size="sm" onClick={() => set("bookmarked", !f.bookmarked)} aria-pressed={f.bookmarked}>
          <BookmarkCheck /> Bookmarked
        </Button>
        {active ? <Button variant="ghost" size="sm" onClick={() => setF({ ...EMPTY_FILTERS, sort: f.sort, dir: f.dir })}><FilterX /> Clear</Button> : null}
      </div>
    </div>
  );
}

export function ProblemTable({ rows, showTopic = true }: { rows: ProblemView[]; showTopic?: boolean }) {
  const [limit, setLimit] = React.useState(60);
  const toggleBookmark = useData((s) => s.toggleBookmark);
  React.useEffect(() => setLimit(60), [rows.length]);
  if (!rows.length) return <EmptyState icon={<Search />} title="No problems match these filters" description="Try clearing a filter or searching a different title." />;
  const shown = rows.slice(0, limit);
  return (
    <div>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border bg-surface md:block">
        <table className="w-full text-sm">
          <thead className="border-b bg-surface-2 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-9 px-2 py-2" />
              <th className="px-2 py-2 font-medium">Problem</th>
              {showTopic ? <th className="px-2 py-2 font-medium">Topic</th> : null}
              <th className="px-2 py-2 font-medium">Difficulty</th>
              <th className="px-2 py-2 font-medium">Priority</th>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 font-medium">Links</th>
              <th className="px-2 py-2 font-medium">Revision</th>
              <th className="w-16 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-b last:border-0 hover:bg-muted/40">
                <td className="px-2 py-1.5"><QuickStatus p={p} /></td>
                <td className="max-w-72 px-2 py-1.5">
                  <Link href={`/problems/${p.id}`} className="block truncate font-medium hover:text-accent">{p.title}</Link>
                  <div className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                    <span className="truncate">{p.subtopic}</span>
                    {p.gfg_title && normalizeTitle(p.gfg_title) !== normalizeTitle(p.title) ? <span className="truncate">· GfG: {p.gfg_title}</span> : null}
                    {(p.lists ?? []).includes("gfg-google-sde") ? <Badge tone="success" className="text-[10px]">Google sheet</Badge> : null}
                    {p.dataset === "starter" ? <Badge tone="outline" className="text-[10px]">starter</Badge> : null}
                    {p.progress?.needs_practice ? <Badge tone="danger" className="text-[10px]">practice</Badge> : null}
                  </div>
                </td>
                {showTopic ? <td className="px-2 py-1.5 text-xs text-muted-foreground whitespace-nowrap">{TOPIC_NAME[p.topic_id] ?? p.topic_id}</td> : null}
                <td className="px-2 py-1.5"><DifficultyBadge d={p.difficulty} /></td>
                <td className="px-2 py-1.5"><PriorityBadge p={p.priority} /></td>
                <td className="px-2 py-1.5"><StatusBadge s={p.status} /></td>
                <td className="px-2 py-1.5"><ProblemLinks p={p} compact /></td>
                <td className="px-2 py-1.5 text-xs whitespace-nowrap">
                  {p.nextRevision ? (
                    <span className={cn("inline-flex items-center gap-1", p.revisionDue ? "text-warning" : "text-muted-foreground")}>
                      <CalendarClock className="size-3" />{relativeDay(p.nextRevision.due_date)}
                    </span>
                  ) : <span className="text-muted-foreground/50">—</span>}
                </td>
                <td className="px-2 py-1.5">
                  <div className="flex items-center justify-end">
                    <button
                      onClick={() => void act(() => toggleBookmark({ problem_id: p.id, item_id: null }))}
                      className="grid size-7 place-items-center rounded hover:bg-muted cursor-pointer"
                      aria-label={p.bookmarked ? "Remove bookmark" : "Bookmark"}
                    >
                      {p.bookmarked ? <BookmarkCheck className="size-4 text-accent" /> : <Bookmark className="size-4 text-muted-foreground" />}
                    </button>
                    <ProblemActions p={p} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-2 md:hidden">
        {shown.map((p) => (
          <div key={p.id} className="rounded-lg border bg-surface p-3">
            <div className="flex items-start gap-2">
              <QuickStatus p={p} />
              <div className="min-w-0 flex-1">
                <Link href={`/problems/${p.id}`} className="block font-medium">{p.title}</Link>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <DifficultyBadge d={p.difficulty} /><PriorityBadge p={p.priority} /><StatusBadge s={p.status} />
                  {p.revisionDue ? <Badge tone="warning">Revision due</Badge> : null}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">{TOPIC_NAME[p.topic_id]} · {p.subtopic}</div>
                <div className="mt-2"><ProblemLinks p={p} compact /></div>
              </div>
              <ProblemActions p={p} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>Showing {shown.length} of {rows.length}</span>
        {rows.length > limit ? <Button variant="secondary" size="sm" onClick={() => setLimit((l) => l + 100)}>Show more</Button> : null}
      </div>
    </div>
  );
}
