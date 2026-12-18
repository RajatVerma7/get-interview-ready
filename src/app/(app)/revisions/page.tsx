"use client";
import * as React from "react";
import Link from "next/link";
import { CalendarClock, RefreshCcw } from "lucide-react";
import { useData } from "@/lib/store";
import { act, useToday } from "@/lib/hooks";
import { revisionBucket, revisionSuccessRate, type RevisionBucket } from "@/lib/logic/revisions";
import { addDays } from "@/lib/logic/dates";


import { TOPIC_NAME } from "@/lib/constants";
import { EmptyState, PageHeader, Stat } from "@/components/app/page";

import { ProblemLinks } from "@/components/app/problem-bits";
import { RevisionRow } from "@/components/app/revision-row";

import { Button } from "@/components/ui/button";



import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";


type Scope = "all" | "dsa" | "design";

const BUCKETS: { id: RevisionBucket; label: string }[] = [
  { id: "overdue", label: "Overdue" },
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "Next 7 days" },
  { id: "later", label: "Later" },
];

export default function RevisionCenterPage() {
  const revisions = useData((s) => s.revisions);
  const weakTopics = useData((s) => s.weakTopics);
  const progress = useData((s) => s.progress);
  const problems = useData((s) => s.problems);
  const toggleWeak = useData((s) => s.toggleWeakTopic);
  const today = useToday();
  const [scope, setScope] = React.useState<Scope>("all");
  const inScope = React.useMemo(() => revisions.filter((r) => scope === "all" || (scope === "dsa" ? r.problem_id : r.item_id)), [revisions, scope]);
  const pending = inScope.filter((r) => r.outcome === "pending").sort((a, b) => a.due_date.localeCompare(b.due_date));
  const history = inScope.filter((r) => r.outcome !== "pending").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  const due = pending.filter((r) => r.due_date <= today);
  const rate = revisionSuccessRate(inScope);
  const practice = problems.filter((p) => progress[p.id]?.needs_practice);

  return (
    <div>
      <PageHeader
        title="Revision Center"
        description="Spaced repetition: DSA at +1, +7, +21 days after solving; design topics at +1, +7, +21, +45 days. Failing a revision schedules a revisit tomorrow and pushes the rest."
        actions={
          <Tabs value={scope} onValueChange={(v) => setScope(v as Scope)}>
            <TabsList><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="dsa">DSA</TabsTrigger><TabsTrigger value="design">Design</TabsTrigger></TabsList>
          </Tabs>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Due now" value={due.length} tone={due.length ? "warning" : undefined} sub="overdue + today" icon={<CalendarClock />} />
        <Stat label="Upcoming (7 days)" value={pending.filter((r) => r.due_date > today && r.due_date <= addDays(today, 7)).length} />
        <Stat label="Success rate" value={`${rate.rate}%`} sub={`${rate.passed} passed · ${rate.failed} failed`} />
        <Stat label="Needs practice" value={practice.length} tone={practice.length ? "danger" : undefined} />
      </div>

      <Tabs defaultValue="queue">
        <TabsList>
          <TabsTrigger value="queue">Queue ({pending.length})</TabsTrigger>
          <TabsTrigger value="weak">Weak topics & practice</TabsTrigger>
          <TabsTrigger value="history">History ({history.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="queue" className="space-y-4">
          {pending.length === 0 ? (
            <EmptyState icon={<RefreshCcw />} title="No revisions scheduled" description="Mark a DSA problem solved or a design topic completed and its revisions appear here automatically." />
          ) : (
            BUCKETS.map((b) => {
              const rows = pending.filter((r) => revisionBucket(r.due_date, today) === b.id);
              if (!rows.length) return null;
              return (
                <section key={b.id} className="rounded-lg border bg-surface px-4 py-2 shadow-card">
                  <h3 className={`pt-1 text-xs font-medium uppercase tracking-wide ${b.id === "overdue" ? "text-danger" : "text-muted-foreground"}`}>{b.label} · {rows.length}</h3>
                  <ul className="divide-y">{rows.slice(0, 100).map((r) => <RevisionRow key={r.id} rev={r} />)}</ul>
                </section>
              );
            })
          )}
        </TabsContent>
        <TabsContent value="weak" className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-lg border bg-surface p-4 shadow-card">
            <h3 className="text-sm font-medium">Weak topics</h3>
            <p className="mb-3 text-xs text-muted-foreground">Flag topics from a topic sheet or a revision. Week 11 is dedicated to these.</p>
            {weakTopics.length === 0 ? <p className="text-xs text-muted-foreground">No weak topics flagged.</p> : (
              <ul className="space-y-2">{weakTopics.map((w) => (
                <li key={w.topic_id} className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/topics/${w.topic_id}`} className="hover:text-accent">{TOPIC_NAME[w.topic_id] ?? w.topic_id}</Link>
                  <Button size="sm" variant="ghost" onClick={() => void act(() => toggleWeak(w.topic_id, false), "Removed")}>Remove</Button>
                </li>
              ))}</ul>
            )}
          </section>
          <section className="rounded-lg border bg-surface p-4 shadow-card">
            <h3 className="text-sm font-medium">Problems needing more practice</h3>
            <p className="mb-3 text-xs text-muted-foreground">Set automatically when a revision fails, or manually on a problem.</p>
            {practice.length === 0 ? <p className="text-xs text-muted-foreground">Nothing flagged.</p> : (
              <ul className="space-y-1.5">{practice.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/problems/${p.id}`} className="truncate hover:text-accent">{p.title}</Link>
                  <ProblemLinks p={p} compact />
                </li>
              ))}</ul>
            )}
          </section>
        </TabsContent>
        <TabsContent value="history">
          {history.length === 0 ? <EmptyState title="No completed revisions yet" /> : (
            <section className="rounded-lg border bg-surface px-4 shadow-card"><ul className="divide-y">{history.slice(0, 200).map((r) => <RevisionRow key={r.id} rev={r} />)}</ul></section>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
