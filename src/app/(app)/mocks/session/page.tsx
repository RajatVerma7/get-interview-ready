"use client";
import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Dice5, Eye, Flag, Play, Timer } from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import { todayStr } from "@/lib/logic/dates";
import type { DiagramData, ItemLevel, MockResult } from "@/lib/types";
import type { LldBody, SdBody } from "@/content/schema";
import { ALL_ITEMS, type IndexedItem } from "@/content";
import { PageHeader } from "@/components/app/page";
import { DiagramCanvas, EMPTY_DIAGRAM } from "@/components/app/diagram-canvas";
import { LevelBadge } from "@/components/app/badges";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Mode = "lld" | "hld";

const HLD_CHECKLIST = [
  "Clarified functional requirements and scope", "Stated non-functional requirements (latency, availability, consistency)", "Did capacity, traffic and storage estimates",
  "Defined APIs (with idempotency where needed)", "Designed the data model and chose a database", "Drew a high-level architecture and walked a request",
  "Explained caching strategy", "Explained how the data tier scales (replication / sharding)", "Used queues for async work where appropriate",
  "Discussed consistency trade-offs", "Covered failure handling and retries", "Identified bottlenecks and how to fix them", "Discussed trade-offs and alternatives", "Managed time (finished core design by ~35 min)",
];
const LLD_CHECKLIST = [
  "Asked clarifying questions before designing", "Listed functional and non-functional requirements", "Identified core entities and responsibilities",
  "Defined interfaces / abstractions at the right boundaries", "Applied SOLID (no God classes, OCP for variations)", "Chose fitting design patterns and justified them",
  "Drew a class diagram with relationships and multiplicities", "Wrote clean core code for the main flow", "Handled edge cases and errors explicitly",
  "Addressed concurrency / thread safety", "Described how to unit-test the design", "Explained how the design extends to follow-ups",
];

function pick(mode: Mode, level: ItemLevel | "any"): IndexedItem[] {
  return ALL_ITEMS.filter((i) => i.kind === "design_problem" && (mode === "lld" ? i.body.type === "lld" : i.body.type === "sd") && (level === "any" || i.level === level));
}

function Session() {
  const params = useSearchParams();
  const router = useRouter();
  const initialMode = (params.get("mode") === "hld" ? "hld" : "lld") as Mode;
  const [mode, setMode] = React.useState<Mode>(initialMode);
  const [level, setLevel] = React.useState<ItemLevel | "any">("any");
  const pool = React.useMemo(() => pick(mode, level), [mode, level]);
  const [itemId, setItemId] = React.useState<string>("");
  const [duration, setDuration] = React.useState(45);
  const [phase, setPhase] = React.useState<"setup" | "running" | "review">("setup");
  const [startedAt, setStartedAt] = React.useState<number>(0);
  const [now, setNow] = React.useState(Date.now());
  const [revealed, setRevealed] = React.useState(1);
  const [clarify, setClarify] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [tradeoffs, setTradeoffs] = React.useState("");
  const [bottlenecks, setBottlenecks] = React.useState("");
  const [diagram, setDiagram] = React.useState<DiagramData>(EMPTY_DIAGRAM);
  const [checks, setChecks] = React.useState<Record<string, boolean>>({});
  const [selfScore, setSelfScore] = React.useState(3);
  const [result, setResult] = React.useState<MockResult>("Pass");
  const [feedback, setFeedback] = React.useState("");
  const [improve, setImprove] = React.useState("");
  const [elapsedMin, setElapsedMin] = React.useState(0);
  const saveMock = useData((s) => s.saveMock);
  const updateItem = useData((s) => s.updateItem);

  React.useEffect(() => { if (!pool.some((p) => p.id === itemId)) setItemId(pool[Math.floor(Math.random() * pool.length)]?.id ?? ""); }, [pool, itemId]);
  React.useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const item = ALL_ITEMS.find((i) => i.id === itemId);
  const lld = item?.body.type === "lld" ? (item.body.data as LldBody) : null;
  const sdb = item?.body.type === "sd" ? (item.body.data as SdBody) : null;
  const requirements = lld ? [...lld.functional.map((r) => `Functional: ${r}`), ...lld.nonFunctional.map((r) => `Non-functional: ${r}`)] : sdb ? [...sdb.functional.map((r) => `Functional: ${r}`), ...sdb.nonFunctional.map((r) => `Non-functional: ${r}`)] : [];
  const remaining = Math.max(0, duration * 60 - Math.floor((now - startedAt) / 1000));
  const over = phase === "running" && remaining === 0;
  const checklist = mode === "hld" ? HLD_CHECKLIST : LLD_CHECKLIST;

  const finish = () => {
    setElapsedMin(Math.max(1, Math.round((Date.now() - startedAt) / 60000)));
    setPhase("review");
  };

  const save = async () => {
    if (!item) return;
    const md = [
      clarify && `### Clarifications\n${clarify}`, notes && `### Notes\n${notes}`, tradeoffs && `### Trade-offs\n${tradeoffs}`, bottlenecks && `### Bottlenecks\n${bottlenecks}`,
      `### Checklist\n${checklist.map((c) => `- [${checks[c] ? "x" : " "}] ${c}`).join("\n")}`,
    ].filter(Boolean).join("\n\n");
    const ok = await act(async () => {
      await saveMock({
        mode, item_id: item.id, interview_date: todayStr(), company: "Self (timed session)", problem_name: item.title,
        difficulty: item.level === "Beginner" ? "Easy" : item.level === "Intermediate" ? "Medium" : "Hard",
        time_taken_minutes: elapsedMin, duration_minutes: duration, result, feedback, areas_to_improve: improve, notes: md, diagram, checklist: checks, self_score: selfScore,
      });
      await updateItem(item.id, { addAttempt: true, addMinutes: elapsedMin });
    }, "Mock interview saved");
    if (ok !== undefined) router.push("/mocks");
  };

  if (phase === "setup") {
    return (
      <div className="mx-auto max-w-xl rounded-lg border bg-surface p-5 shadow-card">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1"><Label htmlFor="s-mode">Interview</Label><NativeSelect id="s-mode" className="w-full" value={mode} onChange={(e) => setMode(e.target.value as Mode)}><option value="lld">LLD</option><option value="hld">HLD / System design</option></NativeSelect></div>
          <div className="space-y-1"><Label htmlFor="s-level">Level</Label><NativeSelect id="s-level" className="w-full" value={level} onChange={(e) => setLevel(e.target.value as ItemLevel | "any")}><option value="any">Any</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></NativeSelect></div>
          <div className="space-y-1"><Label htmlFor="s-dur">Duration</Label><NativeSelect id="s-dur" className="w-full" value={duration} onChange={(e) => setDuration(Number(e.target.value))}><option value={45}>45 min</option><option value={60}>60 min</option></NativeSelect></div>
        </div>
        <div className="mt-4 space-y-1">
          <Label htmlFor="s-prob">Problem</Label>
          <div className="flex gap-2">
            <NativeSelect id="s-prob" className="flex-1" value={itemId} onChange={(e) => setItemId(e.target.value)}>{pool.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.level})</option>)}</NativeSelect>
            <Button variant="secondary" onClick={() => setItemId(pool[Math.floor(Math.random() * pool.length)]?.id ?? "")}><Dice5 /> Random</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">Tip: pick Random and don&apos;t look at the reference page first.</p>
        </div>
        <Button className="mt-5 w-full" disabled={!item} onClick={() => { setStartedAt(Date.now()); setNow(Date.now()); setPhase("running"); }}><Play /> Start {duration}-minute interview</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-12 z-20 -mx-3 flex flex-wrap items-center gap-3 border-b bg-background/90 px-3 py-2 backdrop-blur md:-mx-6 md:px-6">
        <span className={cn("inline-flex items-center gap-1.5 font-mono text-lg tabular-nums", over ? "text-danger" : remaining < 300 ? "text-warning" : "")}>
          <Timer className="size-4" />{String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
        </span>
        <span className="truncate text-sm font-medium">{item?.title}</span>
        {item ? <LevelBadge level={item.level} /> : null}
        <Badge tone="outline">{mode.toUpperCase()}</Badge>
        <span className="flex-1" />
        {phase === "running" ? <Button size="sm" onClick={finish}><Flag /> Finish & review</Button> : <Badge tone="accent">Review</Badge>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-3">
          <div className="rounded-lg border bg-surface p-4">
            <div className="text-xs font-medium text-muted-foreground">Problem</div>
            <p className="mt-1 text-sm">{lld?.statement ?? sdb?.statement}</p>
          </div>
          <div className="rounded-lg border bg-surface p-4">
            <div className="flex items-center justify-between"><span className="text-xs font-medium text-muted-foreground">Requirements (revealed progressively)</span><span className="text-[11px] text-muted-foreground">{Math.min(revealed, requirements.length)}/{requirements.length}</span></div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{requirements.slice(0, revealed).map((r) => <li key={r}>{r}</li>)}</ul>
            {revealed < requirements.length ? <Button size="sm" variant="secondary" className="mt-3" onClick={() => setRevealed((n) => n + 1)}><Eye /> Reveal next requirement</Button> : null}
          </div>
          <div className="space-y-1">
            <Label htmlFor="s-clar">{mode === "hld" ? "Requirement clarification notes" : "Clarifying questions & answers"}</Label>
            <Textarea id="s-clar" rows={4} value={clarify} onChange={(e) => setClarify(e.target.value)} />
          </div>
        </div>
        <div className="space-y-3 lg:col-span-2">
          <DiagramCanvas value={diagram} onChange={setDiagram} height={420} />
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="s-notes">{mode === "hld" ? "Design notes (estimates, APIs, schema)" : "Design notes / key code"}</Label><Textarea id="s-notes" rows={6} className="font-mono text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            <div className="space-y-3">
              <div className="space-y-1"><Label htmlFor="s-trade">Trade-offs</Label><Textarea id="s-trade" rows={2} value={tradeoffs} onChange={(e) => setTradeoffs(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="s-bott">{mode === "hld" ? "Bottlenecks" : "Edge cases & concurrency"}</Label><Textarea id="s-bott" rows={2} value={bottlenecks} onChange={(e) => setBottlenecks(e.target.value)} /></div>
            </div>
          </div>
        </div>
      </div>

      {phase === "review" ? (
        <div className="rounded-lg border bg-surface p-4 shadow-card">
          <h2 className="text-sm font-medium">Review checklist & self-evaluation</h2>
          <p className="text-xs text-muted-foreground">Took {elapsedMin} minutes. Tick what you genuinely covered, then compare with the reference page.</p>
          <div className="mt-3 grid gap-1.5 md:grid-cols-2">
            {checklist.map((c) => (
              <label key={c} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 accent-[var(--accent)]" checked={!!checks[c]} onChange={(e) => setChecks((s) => ({ ...s, [c]: e.target.checked }))} />{c}
              </label>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="space-y-1"><Label htmlFor="s-self">Self score (1–5)</Label><Input id="s-self" type="number" min={1} max={5} value={selfScore} onChange={(e) => setSelfScore(Math.min(5, Math.max(1, Number(e.target.value) || 1)))} /></div>
            <div className="space-y-1"><Label htmlFor="s-res">Outcome</Label><NativeSelect id="s-res" className="w-full" value={result} onChange={(e) => setResult(e.target.value as MockResult)}><option>Strong Pass</option><option>Pass</option><option>Borderline</option><option>Fail</option></NativeSelect></div>
            <div className="flex items-end text-xs text-muted-foreground">Checklist: {Object.values(checks).filter(Boolean).length}/{checklist.length} covered</div>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="s-fb">What went well / feedback</Label><Textarea id="s-fb" rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="s-imp">Areas to improve</Label><Textarea id="s-imp" rows={3} value={improve} onChange={(e) => setImprove(e.target.value)} /></div>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {item ? <Button variant="secondary" asChild><Link href={`/learn/${item.id}`} target="_blank">Open reference</Link></Button> : null}
            <Button variant="secondary" onClick={() => setPhase("running")}>Back to session</Button>
            <Button onClick={save}>Save mock interview</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function MockSessionPage() {
  return (
    <div>
      <Link href="/mocks" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" /> Mock interviews</Link>
      <PageHeader title="Timed mock interview" description="Random problem, countdown timer, requirements revealed one at a time, notes and a diagram workspace — then a self-review checklist." />
      <Suspense fallback={null}><Session /></Suspense>
    </div>
  );
}
