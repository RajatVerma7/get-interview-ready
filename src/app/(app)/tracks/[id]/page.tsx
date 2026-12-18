"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BookmarkCheck, ChevronDown, ExternalLink, PlayCircle, Search } from "lucide-react";
import { useData } from "@/lib/store";
import { TRACK_BY_ID, REDIS_LAB_URL } from "@/content";
import { VISUAL_BY_ITEM } from "@/content/visual";
import { itemStats } from "@/lib/logic/tracks";
import { normalizeTitle } from "@/lib/logic/normalize";
import type { ItemLevel, ItemStatus } from "@/lib/types";
import { EmptyState, PageHeader, Stat } from "@/components/app/page";
import { ITEM_STATUSES, ITEM_STATUS_LABEL, ItemStatusBadge, LevelBadge } from "@/components/app/badges";
import { TRACK_ICON } from "@/components/app/nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { cn, formatMinutes } from "@/lib/utils";

const KIND_LABEL = { lesson: "Lesson", exercise: "Exercise", design_problem: "Problem", resource: "Resource" } as const;

export default function TrackPage() {
  const { id } = useParams<{ id: string }>();
  const track = TRACK_BY_ID.get(id);
  const itemProgress = useData((s) => s.itemProgress);
  const bookmarks = useData((s) => s.bookmarks);
  const revisions = useData((s) => s.revisions);
  const [q, setQ] = React.useState("");
  const [level, setLevel] = React.useState<"" | ItemLevel>("");
  const [status, setStatus] = React.useState<"" | ItemStatus>("");
  const [kind, setKind] = React.useState("");
  const [onlyBm, setOnlyBm] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  if (!track) return <EmptyState title="Track not found" />;
  const all = track.modules.flatMap((m) => m.items);
  const stat = itemStats(all.map((i) => i.id), itemProgress);
  const bm = new Set(bookmarks.map((b) => b.item_id).filter(Boolean));
  const today = new Date().toISOString().slice(0, 10);
  const dueIds = new Set(revisions.filter((r) => r.item_id && r.outcome === "pending" && r.due_date <= today).map((r) => r.item_id));
  const term = normalizeTitle(q);
  const match = (i: (typeof all)[number]) =>
    (!term || normalizeTitle(i.title).includes(term)) && (!level || i.level === level) && (!kind || i.kind === kind) &&
    (!status || (itemProgress[i.id]?.status ?? "not_started") === status) && (!onlyBm || bm.has(i.id));
  const Icon = TRACK_ICON[track.id];
  const filtering = term || level || status || kind || onlyBm;

  return (
    <div>
      <PageHeader title={track.name} description={track.description} eyebrow={Icon ? <span className="inline-flex items-center gap-1"><Icon className="size-3.5" /> Track</span> : undefined} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Completed" value={`${stat.completed}/${stat.total}`} sub={`${stat.percent}%`} />
        <Stat label="Mastered" value={stat.mastered} />
        <Stat label="In progress" value={stat.inProgress} />
        <Stat label="Revision due" value={all.filter((i) => dueIds.has(i.id)).length} tone={all.some((i) => dueIds.has(i.id)) ? "warning" : undefined} />
        <Stat label="Time spent" value={formatMinutes(stat.minutes)} sub={stat.avgConfidence ? `avg confidence ${stat.avgConfidence}` : undefined} />
      </div>
      <ProgressBar value={stat.percent} className="mb-6" />

      {track.id === "hld" ? (
        <div className="mb-6 flex flex-col gap-3 rounded-lg border border-accent/40 bg-accent-soft/40 p-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <div className="text-sm font-medium">Redis Practice Lab</div>
            <p className="text-xs text-muted-foreground">Mandatory hands-on resource for Phase 3 · Caching and Redis.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" asChild><Link href="/learn/redis-practice-lab">Track progress</Link></Button>
            <Button asChild><a href={REDIS_LAB_URL} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open Resource</a></Button>
          </div>
        </div>
      ) : null}
      {track.id === "lld" ? (
        <div className="mb-6 rounded-lg border bg-surface-2 p-3 text-xs text-muted-foreground">
          Phase 2 (Design Patterns) has its own track: <Link href="/tracks/design-patterns" className="text-accent hover:underline">Design Patterns →</Link>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${track.short}…`} className="pl-8" aria-label="Search topics" />
        </div>
        <NativeSelect value={level} onChange={(e) => setLevel(e.target.value as ItemLevel | "")} aria-label="Difficulty"><option value="">Any level</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></NativeSelect>
        <NativeSelect value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="">Any type</option><option value="lesson">Lessons</option><option value="exercise">Exercises</option><option value="design_problem">Problems</option><option value="resource">Resources</option></NativeSelect>
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as ItemStatus | "")} aria-label="Status"><option value="">Any status</option>{ITEM_STATUSES.map((s) => <option key={s} value={s}>{ITEM_STATUS_LABEL[s]}</option>)}</NativeSelect>
        <Button size="sm" variant={onlyBm ? "default" : "secondary"} onClick={() => setOnlyBm((b) => !b)}><BookmarkCheck /> Bookmarked</Button>
      </div>

      <div className="space-y-3">
        {track.modules.map((m) => {
          const items = m.items.filter(match);
          if (filtering && !items.length) return null;
          const ms = itemStats(m.items.map((i) => i.id), itemProgress);
          const isCollapsed = collapsed[m.id];
          return (
            <section key={m.id} className="rounded-lg border bg-surface shadow-card">
              <button className="flex w-full items-center gap-3 px-4 py-3 text-left cursor-pointer" onClick={() => setCollapsed((c) => ({ ...c, [m.id]: !c[m.id] }))} aria-expanded={!isCollapsed}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{m.name}</span>
                  <span className="block text-xs text-muted-foreground">{m.description}</span>
                </span>
                <span className="hidden w-36 sm:block">
                  <span className="mb-1 flex justify-between text-[11px] text-muted-foreground"><span>{ms.completed}/{ms.total}</span><span>{ms.percent}%</span></span>
                  <ProgressBar value={ms.percent} />
                </span>
                <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !isCollapsed && "rotate-180")} />
              </button>
              {!isCollapsed ? (
                <ul className="divide-y border-t">
                  {items.map((i) => {
                    const p = itemProgress[i.id];
                    return (
                      <li key={i.id}>
                        <Link href={`/learn/${i.id}`} className="flex flex-wrap items-center gap-2 px-4 py-2 hover:bg-muted/40">
                          <span className="min-w-0 flex-1 truncate text-sm">{i.title}</span>
                          {VISUAL_BY_ITEM.has(i.id) ? <span className="inline-flex items-center gap-1 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent"><PlayCircle className="size-3" />Visual</span> : null}
                          {dueIds.has(i.id) ? <Badge tone="warning">revision due</Badge> : null}
                          {bm.has(i.id) ? <BookmarkCheck className="size-3.5 text-accent" /> : null}
                          <Badge tone="outline">{KIND_LABEL[i.kind]}</Badge>
                          <LevelBadge level={i.level} />
                          {p?.confidence ? <span className="text-[11px] tabular-nums text-muted-foreground">conf {p.confidence}/5</span> : null}
                          <ItemStatusBadge s={p?.status ?? "not_started"} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
