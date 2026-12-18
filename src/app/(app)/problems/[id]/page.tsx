"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Bookmark, BookmarkCheck, CalendarPlus, CheckCircle2, CircleDashed, Crown, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { useData } from "@/lib/store";
import { act, useProblemViews } from "@/lib/hooks";
import { TOPIC_NAME } from "@/lib/constants";
import { formatDate, relativeDay } from "@/lib/logic/dates";
import type { ProblemNotes, ProblemStatus } from "@/lib/types";
import { PageHeader, EmptyState, Section } from "@/components/app/page";
import { DifficultyBadge, PriorityBadge, StatusBadge } from "@/components/app/badges";
import { ProblemLinks, ScheduleRevisionDialog } from "@/components/app/problem-bits";
import { CodeEditor, MarkdownEditor, useAutosave, SaveIndicator } from "@/components/app/editors";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "next/navigation";

const JOURNAL: { key: keyof ProblemNotes; label: string; placeholder: string }[] = [
  { key: "initial_approach", label: "Initial approach", placeholder: "What did you first try? What pattern did you recognise?" },
  { key: "brute_force", label: "Brute-force solution", placeholder: "Describe the naive solution and its complexity." },
  { key: "optimized", label: "Optimized approach", placeholder: "The optimal idea, step by step." },
  { key: "key_observation", label: "Key observation", placeholder: "The one insight that unlocks the problem." },
  { key: "mistakes", label: "Mistakes made", placeholder: "Bugs, wrong assumptions, time sinks." },
  { key: "edge_cases", label: "Edge cases", placeholder: "Empty input, duplicates, overflow, negatives…" },
  { key: "learnings", label: "What I learned", placeholder: "What will you do differently next time?" },
];

function FieldAutosave({ label, value, onSave, placeholder, type = "text" }: { label: string; value: string; onSave: (v: string) => Promise<void>; placeholder?: string; type?: string }) {
  const { value: v, onChange, flush, state } = useAutosave(value, onSave);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between"><Label>{label}</Label><SaveIndicator state={state} /></div>
      <Input type={type} value={v} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={() => void flush()} />
    </div>
  );
}

export default function ProblemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const views = useProblemViews();
  const p = views.find((x) => x.id === id);
  const notes = useData((s) => s.notes[id]);
  const allRevisions = useData((s) => s.revisions);
  const revisions = React.useMemo(() => allRevisions.filter((r) => r.problem_id === id), [allRevisions, id]);
  const userId = useData((s) => s.userId);
  const { setProblemStatus, saveNotes, updateProgress, toggleBookmark, deleteProblem } = useData.getState();
  const [revOpen, setRevOpen] = React.useState(false);

  if (!p) return <EmptyState title="Problem not found" description="It may have been deleted or hidden (starter set off in Settings)." action={<Button asChild variant="secondary"><Link href="/problems">Back to problem bank</Link></Button>} />;

  const statusBtn = (s: ProblemStatus, label: string, icon: React.ReactNode) => (
    <Button variant={p.status === s ? "default" : "secondary"} size="sm" onClick={() => void act(() => setProblemStatus(p.id, s), `Marked ${label.toLowerCase()}`)}>{icon}{label}</Button>
  );
  const pr = p.progress;
  const saveField = (key: keyof ProblemNotes) => (v: string) => saveNotes(p.id, { [key]: v });

  return (
    <div>
      <Link href="/problems" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" /> Problem bank</Link>
      <PageHeader
        title={p.title}
        eyebrow={<span>{TOPIC_NAME[p.topic_id]} · {p.subtopic || "General"}{p.week ? ` · Week ${p.week}` : ""}</span>}
        description={
          <span className="flex flex-wrap items-center gap-1.5 pt-1">
            <DifficultyBadge d={p.difficulty} /><PriorityBadge p={p.priority} /><StatusBadge s={p.status} />
            <Badge tone="outline">{p.source}</Badge>
            {(p.lists ?? []).includes("gfg-google-sde") ? <Badge tone="success">GfG Google SDE sheet</Badge> : null}
            {p.dataset === "starter" ? <Badge tone="outline">starter dataset</Badge> : p.dataset === "workbook" ? <Badge tone="accent">from workbook</Badge> : null}
            {pr?.needs_practice ? <Badge tone="danger">Needs practice</Badge> : null}
          </span>
        }
        actions={<ProblemLinks p={p} />}
      />
      {(p.lc_title && p.lc_title !== p.title) || (p.gfg_title && p.gfg_title !== p.title) ? (
        <p className="-mt-3 mb-5 text-xs text-muted-foreground">
          Platform titles: {p.lc_title ? <>LeetCode “{p.lc_title}”</> : null}{p.lc_title && p.gfg_title ? " · " : null}{p.gfg_title ? <>GfG “{p.gfg_title}”</> : null}
        </p>
      ) : null}

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {statusBtn("attempted", "Attempted", <CircleDashed />)}
        {statusBtn("solved", "Solved", <CheckCircle2 />)}
        {statusBtn("mastered", "Mastered", <Crown />)}
        {p.status !== "not_started" ? <Button variant="ghost" size="sm" onClick={() => void act(() => setProblemStatus(p.id, "not_started"), "Reset")}><RotateCcw /> Reset</Button> : null}
        <span className="mx-1 h-5 w-px bg-border" />
        <Button variant="secondary" size="sm" onClick={() => setRevOpen(true)}><CalendarPlus /> Schedule revision</Button>
        <Button variant="secondary" size="sm" onClick={() => void act(() => toggleBookmark({ problem_id: p.id, item_id: null }))}>
          {p.bookmarked ? <BookmarkCheck className="text-accent" /> : <Bookmark />}{p.bookmarked ? "Bookmarked" : "Bookmark"}
        </Button>
        {p.owner_id && p.owner_id === userId ? (
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm"><Trash2 /> Delete</Button>}
            title="Delete this problem?"
            description="This removes the problem you imported along with its progress, notes and revisions. This cannot be undone."
            confirmLabel="Delete problem"
            onConfirm={async () => { const ok = await act(() => deleteProblem(p.id), "Problem deleted"); if (ok !== undefined) router.push("/problems"); }}
          />
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Tabs defaultValue="journal">
            <TabsList>
              <TabsTrigger value="journal">Journal</TabsTrigger>
              <TabsTrigger value="notes">Personal notes</TabsTrigger>
              <TabsTrigger value="code">Solution code</TabsTrigger>
            </TabsList>
            <TabsContent value="journal" className="space-y-4">
              {JOURNAL.map((j) => (
                <MarkdownEditor key={j.key} label={j.label} value={(notes?.[j.key] as string) ?? ""} onSave={saveField(j.key)} placeholder={j.placeholder} minRows={3} />
              ))}
              <p className="text-[11px] text-muted-foreground">Markdown supported. Everything autosaves.</p>
            </TabsContent>
            <TabsContent value="notes">
              <MarkdownEditor label="Personal notes" value={notes?.personal_notes ?? ""} onSave={saveField("personal_notes")} placeholder="Anything worth remembering about this problem." minRows={10} />
            </TabsContent>
            <TabsContent value="code">
              <CodeEditor value={notes?.solution_code ?? ""} onSave={saveField("solution_code")} language="java" />
            </TabsContent>
          </Tabs>
        </div>
        <div className="space-y-4">
          <Section title="Attempt details">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><div className="text-muted-foreground">Attempts</div><div className="mt-0.5 text-sm font-medium tabular-nums">{pr?.attempts ?? 0}</div></div>
                <div><div className="text-muted-foreground">Date solved</div><div className="mt-0.5 text-sm font-medium">{pr?.solved_at ? formatDate(pr.solved_at.slice(0, 10)) : "—"}</div></div>
              </div>
              <FieldAutosave label="Time taken (minutes)" type="number" value={pr?.time_taken_minutes?.toString() ?? ""}
                onSave={(v) => updateProgress(p.id, { time_taken_minutes: v === "" ? null : Math.max(0, Math.round(Number(v))) })} />
              <FieldAutosave label="Time complexity" value={pr?.time_complexity ?? ""} placeholder="O(n log n)" onSave={(v) => updateProgress(p.id, { time_complexity: v || null })} />
              <FieldAutosave label="Space complexity" value={pr?.space_complexity ?? ""} placeholder="O(n)" onSave={(v) => updateProgress(p.id, { space_complexity: v || null })} />
              <label className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">Needs more practice</span>
                <Switch checked={!!pr?.needs_practice} onCheckedChange={(c) => void act(() => updateProgress(p.id, { needs_practice: c }))} />
              </label>
            </div>
          </Section>
          <Section title="Revisions" description="Auto-scheduled at +1, +7 and +21 days when solved.">
            {revisions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No revisions yet. Mark the problem solved to schedule them automatically.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {[...revisions].sort((a, b) => a.due_date.localeCompare(b.due_date)).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span>#{r.revision_number}{r.kind === "revisit" ? " (revisit)" : ""} · {formatDate(r.due_date)}</span>
                    {r.outcome === "pending" ? <Badge tone={r.due_date <= new Date().toISOString().slice(0, 10) ? "warning" : "outline"}>{relativeDay(r.due_date)}</Badge>
                      : <Badge tone={r.outcome === "passed" ? "success" : r.outcome === "failed" ? "danger" : "neutral"}>{r.outcome}</Badge>}
                  </li>
                ))}
              </ul>
            )}
            {revisions.some((r) => r.outcome === "failed") ? (
              <p className="mt-3 flex items-start gap-1.5 text-xs text-warning"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />You failed a revision — re-solve it from scratch before the next one.</p>
            ) : null}
            <Button asChild variant="link" size="sm" className="mt-2"><Link href="/revisions">Open Revision Center</Link></Button>
          </Section>
        </div>
      </div>
      <ScheduleRevisionDialog problemId={p.id} open={revOpen} onOpenChange={setRevOpen} />
    </div>
  );
}
