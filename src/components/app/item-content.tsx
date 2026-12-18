"use client";
import * as React from "react";
import { CheckCircle2, ExternalLink, Eye, EyeOff, Lightbulb, Lock, ThumbsDown, ThumbsUp, XCircle } from "lucide-react";
import { useData } from "@/lib/store";
import { act } from "@/lib/hooks";
import type { DiagramData, ItemWorkspace } from "@/lib/types";
import type { ExerciseBody, LessonBody, LldBody, PatternBody, ResourceBody, SdBody } from "@/content/schema";
import { SD_STEPS } from "@/content";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CodeBlock, CodeEditor, MarkdownEditor, SaveIndicator, useAutosave } from "./editors";
import { DiagramCanvas, EMPTY_DIAGRAM, umlToDiagram } from "./diagram-canvas";
import { Markdown } from "./markdown";
import { Section } from "./page";
import { Textarea } from "@/components/ui/input";
import { cn, pct } from "@/lib/utils";

/** Merge a patch into the item's workspace using the latest saved state. */
async function saveWorkspace(itemId: string, patch: Partial<ItemWorkspace>) {
  const cur = useData.getState().itemProgress[itemId]?.workspace ?? {};
  const next: ItemWorkspace = { ...cur, ...patch, steps: { ...(cur.steps ?? {}), ...(patch.steps ?? {}) } };
  await useData.getState().updateItem(itemId, { workspace: next });
}

function useWorkspace(itemId: string): ItemWorkspace {
  return useData((s) => s.itemProgress[itemId]?.workspace) ?? {};
}

function List({ items, icon }: { items: string[]; icon?: React.ReactNode }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2">{icon ?? <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" />}<span className="min-w-0"><Markdown className="[&_p]:my-0">{t}</Markdown></span></li>
      ))}
    </ul>
  );
}

/** Notes + solution editors shared by every item. */
export function ItemNotes({ itemId, showSolution = true, solutionLabel = "Implementation / solution" }: { itemId: string; showSolution?: boolean; solutionLabel?: string }) {
  const p = useData((s) => s.itemProgress[itemId]);
  const updateItem = useData((s) => s.updateItem);
  return (
    <div className="space-y-4">
      <MarkdownEditor label="Notes" value={p?.notes ?? ""} onSave={(v) => updateItem(itemId, { notes: v })} placeholder="Your own explanation, gotchas, links… (Markdown)" minRows={6} />
      {showSolution ? (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">{solutionLabel}</div>
          <CodeEditor value={p?.solution ?? ""} onSave={(v) => updateItem(itemId, { solution: v })} />
        </div>
      ) : null}
    </div>
  );
}

export function LessonView({ itemId, data }: { itemId: string; data: LessonBody }) {
  return (
    <div className="space-y-4">
      <Section title="Overview"><p className="text-sm leading-relaxed">{data.summary}</p></Section>
      <Section title="Key points"><List items={data.points} /></Section>
      {data.java ? <Section title="Java example"><CodeBlock code={data.java} /></Section> : null}
      <Section title="Check your understanding" description="Answer in your notes before marking the lesson complete.">
        <List items={data.checks} icon={<Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />} />
      </Section>
      <Section title="Your notes & examples"><ItemNotes itemId={itemId} solutionLabel="Java examples / practice code" /></Section>
    </div>
  );
}

export function PatternView({ itemId, data }: { itemId: string; data: PatternBody }) {
  const uml = React.useMemo(() => umlToDiagram(data.uml), [data.uml]);
  return (
    <div className="space-y-4">
      <Section title={`${data.category} pattern`}>
        <p className="text-sm"><span className="font-medium">Intent: </span>{data.intent}</p>
        <p className="mt-2 text-sm"><span className="font-medium">Real-world use case: </span>{data.useCase}</p>
      </Section>
      <Section title="UML diagram"><DiagramCanvas value={uml} readOnly height={320} /></Section>
      <Section title="Java implementation"><CodeBlock code={data.java} /></Section>
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Advantages"><List items={data.pros} icon={<ThumbsUp className="mt-0.5 size-3.5 shrink-0 text-success" />} /></Section>
        <Section title="Disadvantages"><List items={data.cons} icon={<ThumbsDown className="mt-0.5 size-3.5 shrink-0 text-danger" />} /></Section>
        <Section title="When to use"><List items={data.when} icon={<CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" />} /></Section>
        <Section title="When not to use"><List items={data.whenNot} icon={<XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" />} /></Section>
      </div>
      <Section title="Practice" description="Implement the pattern for a use case from your own work."><ItemNotes itemId={itemId} solutionLabel="Your Java implementation" /></Section>
    </div>
  );
}

function RevealGate({ itemId, children, label = "Reveal reference solution" }: { itemId: string; children: React.ReactNode; label?: string }) {
  const ws = useWorkspace(itemId);
  const revealed = (ws.revealed ?? []).includes("__all__");
  if (revealed) return <>{children}</>;
  return (
    <div className="rounded-lg border border-dashed bg-surface-2 p-8 text-center">
      <Lock className="mx-auto size-6 text-muted-foreground" />
      <p className="mt-3 text-sm font-medium">Design it yourself first</p>
      <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">Write your requirements, entities, classes and code in the Workspace tab. Reveal the reference once you have an answer to compare against.</p>
      <Button className="mt-4" onClick={() => void act(() => saveWorkspace(itemId, { revealed: [...(ws.revealed ?? []), "__all__"] }))}><Eye /> {label}</Button>
    </div>
  );
}

export function LldView({ itemId, data }: { itemId: string; data: LldBody }) {
  const ws = useWorkspace(itemId);
  const uml = React.useMemo(() => umlToDiagram(data.uml), [data.uml]);
  const onDiagram = React.useCallback((d: DiagramData) => void saveWorkspace(itemId, { diagram: d }).catch(() => undefined), [itemId]);
  const [shown, setShown] = React.useState(2);
  return (
    <Tabs defaultValue="workspace">
      <TabsList>
        <TabsTrigger value="workspace">Workspace</TabsTrigger>
        <TabsTrigger value="reference">Reference</TabsTrigger>
      </TabsList>
      <TabsContent value="workspace" className="space-y-4">
        <Section title="Problem statement">
          <p className="text-sm">{data.statement}</p>
          <div className="mt-3 text-xs font-medium text-muted-foreground">Requirements (revealed progressively, like an interviewer would)</div>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">{data.functional.slice(0, shown).map((r) => <li key={r}>{r}</li>)}</ul>
          {shown < data.functional.length ? <Button size="sm" variant="secondary" className="mt-2" onClick={() => setShown((n) => n + 1)}><Eye /> Next requirement</Button> : null}
        </Section>
        <Section title="Your design" description="Clarifying questions, requirements, entities, classes and patterns — in your own words.">
          <WorkspaceStep itemId={itemId} stepId="design" placeholder={"## Clarifying questions\n- \n\n## Entities\n- \n\n## Classes & interfaces\n- \n\n## Patterns\n- \n\n## Concurrency\n- "} rows={14} />
        </Section>
        <Section title="Class diagram" description="Use 'Class (UML)' boxes and Connect for relationships. Saved automatically.">
          <DiagramCanvas value={ws.diagram ?? EMPTY_DIAGRAM} onChange={onDiagram} height={460} />
        </Section>
        <Section title="Java implementation & tests"><ItemNotes itemId={itemId} solutionLabel="Java implementation" /></Section>
      </TabsContent>
      <TabsContent value="reference">
        <RevealGate itemId={itemId}>
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Section title="Functional requirements"><List items={data.functional} /></Section>
              <Section title="Non-functional requirements"><List items={data.nonFunctional} /></Section>
              <Section title="Clarifying questions"><List items={data.clarifying} /></Section>
              <Section title="Entities"><List items={data.entities} /></Section>
            </div>
            <Section title="Class & interface design"><CodeBlock code={data.classDesign} /></Section>
            <Section title="UML class diagram"><DiagramCanvas value={uml} readOnly height={360} /></Section>
            <Section title="Applicable design patterns"><div className="flex flex-wrap gap-1.5">{data.patterns.map((p) => <Badge key={p} tone="accent">{p}</Badge>)}</div></Section>
            <Section title="Java implementation (core)"><CodeBlock code={data.java} /></Section>
            <div className="grid gap-4 md:grid-cols-2">
              <Section title="Edge cases"><List items={data.edgeCases} /></Section>
              <Section title="Concurrency considerations"><List items={data.concurrency} /></Section>
              <Section title="Unit testing"><List items={data.testing} /></Section>
              <Section title="Interviewer follow-ups"><List items={data.followUps} icon={<Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />} /></Section>
            </div>
          </div>
        </RevealGate>
      </TabsContent>
    </Tabs>
  );
}

function WorkspaceStep({ itemId, stepId, placeholder, rows = 4 }: { itemId: string; stepId: string; placeholder?: string; rows?: number }) {
  const ws = useWorkspace(itemId);
  const { value, onChange, flush, state } = useAutosave(ws.steps?.[stepId] ?? "", (v) => saveWorkspace(itemId, { steps: { [stepId]: v } }));
  return (
    <div className="space-y-1">
      <Textarea value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => void flush()} rows={rows} placeholder={placeholder} className="font-mono text-[13px] leading-relaxed" />
      <div className="flex justify-end"><SaveIndicator state={state} /></div>
    </div>
  );
}

export function SdView({ itemId, data }: { itemId: string; data: SdBody }) {
  const ws = useWorkspace(itemId);
  const revealed = new Set(ws.revealed ?? []);
  const answered = SD_STEPS.filter((s) => (ws.steps?.[s.id] ?? "").trim().length > 0).length;
  const onDiagram = React.useCallback((d: DiagramData) => void saveWorkspace(itemId, { diagram: d }).catch(() => undefined), [itemId]);
  const [open, setOpen] = React.useState<string>(SD_STEPS[0].id);
  const toggleReveal = (id: string) => void act(() => saveWorkspace(itemId, { revealed: revealed.has(id) ? [...revealed].filter((x) => x !== id) : [...revealed, id] }));
  return (
    <div className="space-y-4">
      <Section title="Problem" description="Work through the 21 steps in order. Write your answer for a step first, then reveal the reference notes for that step.">
        <p className="text-sm">{data.statement}</p>
        <div className="mt-3 flex items-center gap-3">
          <ProgressBar value={pct(answered, SD_STEPS.length)} className="flex-1" />
          <span className="text-xs tabular-nums text-muted-foreground">{answered}/{SD_STEPS.length} steps answered</span>
        </div>
      </Section>
      <ol className="space-y-2">
        {SD_STEPS.map((step, i) => {
          const isOpen = open === step.id;
          const done = (ws.steps?.[step.id] ?? "").trim().length > 0;
          const ref = data[step.id];
          const refList = Array.isArray(ref) ? ref : [ref];
          return (
            <li key={step.id} className={cn("rounded-lg border bg-surface", isOpen && "shadow-card")}>
              <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left cursor-pointer" onClick={() => setOpen(isOpen ? "" : step.id)} aria-expanded={isOpen}>
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums", done ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")}>{done ? "✓" : i + 1}</span>
                <span className="flex-1 text-sm font-medium">{step.title}</span>
                {revealed.has(step.id) ? <Badge tone="outline">reference viewed</Badge> : null}
              </button>
              {isOpen ? (
                <div className="space-y-3 border-t px-4 py-3">
                  <p className="text-xs text-muted-foreground">{step.prompt}</p>
                  {step.id === "architecture" ? (
                    <>
                      <DiagramCanvas value={ws.diagram ?? EMPTY_DIAGRAM} onChange={onDiagram} height={460} />
                      <WorkspaceStep itemId={itemId} stepId={step.id} placeholder="Walk a request through your diagram…" rows={4} />
                    </>
                  ) : (
                    <WorkspaceStep itemId={itemId} stepId={step.id} rows={step.id === "statement" ? 2 : 5} />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" disabled={!done && !revealed.has(step.id)} onClick={() => toggleReveal(step.id)} title={!done ? "Write your answer first" : undefined}>
                      {revealed.has(step.id) ? <><EyeOff /> Hide reference</> : <><Eye /> Reveal reference</>}
                    </Button>
                    {i < SD_STEPS.length - 1 ? <Button size="sm" variant="ghost" onClick={() => setOpen(SD_STEPS[i + 1].id)}>Next step →</Button> : null}
                    {!done && !revealed.has(step.id) ? <span className="text-[11px] text-muted-foreground">Write your answer to unlock the reference.</span> : null}
                  </div>
                  {revealed.has(step.id) ? (
                    <div className="rounded-md border bg-surface-2 p-3">
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Reference notes</div>
                      <List items={refList} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Section title="Overall notes"><ItemNotes itemId={itemId} showSolution={false} /></Section>
    </div>
  );
}

export function ExerciseView({ itemId, data }: { itemId: string; data: ExerciseBody }) {
  const [hints, setHints] = React.useState(false);
  return (
    <div className="space-y-4">
      <Section title="Goal"><p className="text-sm">{data.goal}</p></Section>
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Steps"><ol className="list-decimal space-y-1.5 pl-4 text-sm">{data.steps.map((s) => <li key={s}><Markdown className="[&_p]:my-0">{s}</Markdown></li>)}</ol></Section>
        <Section title="Done when"><List items={data.acceptance} icon={<CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" />} /></Section>
      </div>
      {data.hints?.length ? (
        <Section title="Hints" actions={<Button size="sm" variant="ghost" onClick={() => setHints((h) => !h)}>{hints ? "Hide" : "Show"}</Button>}>
          {hints ? <List items={data.hints} icon={<Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />} /> : <p className="text-xs text-muted-foreground">Try first — hints are hidden.</p>}
        </Section>
      ) : null}
      <Section title="Implementation notes & solution"><ItemNotes itemId={itemId} /></Section>
    </div>
  );
}

export function ResourceView({ itemId, data }: { itemId: string; data: ResourceBody }) {
  const p = useData((s) => s.itemProgress[itemId]);
  const setItemStatus = useData((s) => s.setItemStatus);
  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-accent-soft/50 p-5">
        <p className="text-sm">{data.description}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="lg" asChild>
            <a
              href={data.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => { if (!p || p.status === "not_started") void act(() => setItemStatus(itemId, "learning")); }}
            >
              <ExternalLink /> Open Resource
            </a>
          </Button>
          <span className="break-all text-xs text-muted-foreground">{data.url}</span>
        </div>
      </div>
      <Section title="How to use it"><List items={data.howToUse} /></Section>
      <Section title="Your notes"><ItemNotes itemId={itemId} showSolution={false} /></Section>
    </div>
  );
}
