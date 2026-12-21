"use client";

import * as React from "react";
import { AlertTriangle, BookOpen, ChevronDown, GraduationCap, Info, Lightbulb, ListTree, Target, XCircle } from "lucide-react";
import type { DeepBlock, DeepDive, DeepExercise, DeepQA } from "@/content/schema";
import { Markdown } from "./markdown";
import { CodeBlock } from "./visual-lesson";
import { DiagramCanvas, umlToDiagram } from "./diagram-canvas";
import { Section } from "./page";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const CALLOUT = {
  info: { cls: "border-info/40 bg-info/5", icon: Info, iconCls: "text-info" },
  warn: { cls: "border-warning/40 bg-warning/5", icon: AlertTriangle, iconCls: "text-warning" },
  danger: { cls: "border-danger/40 bg-danger/5", icon: XCircle, iconCls: "text-danger" },
  success: { cls: "border-success/40 bg-success/5", icon: Lightbulb, iconCls: "text-success" },
} as const;

function Block({ block }: { block: DeepBlock }) {
  switch (block.kind) {
    case "prose":
      return <Markdown className="leading-relaxed">{block.md}</Markdown>;
    case "code":
      return (
        <figure className="my-1">
          {block.caption ? <figcaption className="mb-1 text-xs font-medium text-muted-foreground">{block.caption}</figcaption> : null}
          <CodeBlock code={block.code} />
        </figure>
      );
    case "diagram":
      return (
        <figure className="my-1">
          <div className="overflow-hidden rounded-lg border bg-background">
            <DiagramCanvas value={umlToDiagram(block.uml)} height={block.height ?? 340} readOnly />
          </div>
          {block.caption ? <figcaption className="mt-1 text-center text-xs text-muted-foreground">{block.caption}</figcaption> : null}
        </figure>
      );
    case "callout": {
      const c = CALLOUT[block.tone ?? "info"];
      const Icon = c.icon;
      return (
        <div className={cn("flex gap-2.5 rounded-lg border px-3.5 py-3", c.cls)}>
          <Icon className={cn("mt-0.5 size-4 shrink-0", c.iconCls)} />
          <div className="min-w-0">
            {block.title ? <div className="mb-0.5 text-sm font-semibold">{block.title}</div> : null}
            <Markdown className="text-sm leading-relaxed [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0">{block.md}</Markdown>
          </div>
        </div>
      );
    }
    case "trace":
      return (
        <figure className="my-1 rounded-lg border bg-muted/40 px-4 py-3">
          {block.caption ? <figcaption className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{block.caption}</figcaption> : null}
          <ol className="space-y-1.5">
            {block.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
                <Markdown className="min-w-0 [&_p]:my-0">{s}</Markdown>
              </li>
            ))}
          </ol>
        </figure>
      );
  }
}

function Reveal({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div>
      <Button size="sm" variant={open ? "secondary" : "default"} onClick={() => setOpen((o) => !o)}>
        {open ? `Hide ${label}` : `Show ${label}`}
      </Button>
      {open ? <div className="mt-2 rounded-md border-l-2 border-accent bg-background px-3 py-2">{children}</div> : null}
    </div>
  );
}

function ExerciseCard({ ex, n }: { ex: DeepExercise; n: number }) {
  return (
    <div className="rounded-lg border bg-background p-3.5">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="text-sm font-semibold text-muted-foreground">Exercise {n}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{ex.level}</span>
      </div>
      <Markdown className="text-sm leading-relaxed [&_p:first-child]:mt-0">{ex.prompt}</Markdown>
      <div className="mt-2 flex flex-wrap gap-2">
        {ex.hint ? <Reveal label="hint"><Markdown className="text-sm [&_p]:my-0">{ex.hint}</Markdown></Reveal> : null}
        <Reveal label="solution"><Markdown className="text-sm leading-relaxed [&_p:first-child]:mt-0">{ex.solution}</Markdown></Reveal>
      </div>
    </div>
  );
}

function QACard({ qa, n }: { qa: DeepQA; n: number }) {
  return (
    <div className="rounded-lg border bg-background p-3.5">
      <Markdown className="text-sm font-medium [&_p]:my-0">{`${n}. ${qa.q}`}</Markdown>
      <div className="mt-2">
        <Reveal label="answer">
          <Markdown className="text-sm leading-relaxed [&_p:first-child]:mt-0">{qa.a}</Markdown>
          {qa.bar ? (
            <div className="mt-2 rounded border-l-2 border-info bg-info/5 px-2.5 py-1.5 text-sm">
              <span className="font-semibold text-info">SDE2 vs SDE1: </span>
              <Markdown className="inline [&_p]:inline [&_p]:my-0">{qa.bar}</Markdown>
            </div>
          ) : null}
        </Reveal>
      </div>
    </div>
  );
}

export function DeepDiveView({ dive, defaultOpen = true, label = "Deep dive", hint }: { dive: DeepDive; defaultOpen?: boolean; label?: string; hint?: string }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <section className="mt-8 scroll-mt-20 rounded-2xl border-2 border-accent/30 bg-card shadow-card" id="deep-dive">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-t-2xl bg-accent-soft/40 px-5 py-4 text-left"
      >
        <span className="flex items-center gap-3">
          <GraduationCap className="size-5 text-accent" />
          <span>
            <span className="flex items-center gap-2 text-sm font-semibold">{label} <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-foreground">SDE2</span></span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{dive.goal}</span>
            {hint && !open ? <span className="mt-1 block text-xs font-medium text-accent">{hint}</span> : null}
          </span>
        </span>
        <span className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="hidden sm:inline">{dive.minutes} min read</span>
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>

      {open ? (
        <div className="space-y-6 px-5 py-5">
          {dive.prereqs?.length ? (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Prerequisites:</span> {dive.prereqs.join(" · ")}
            </p>
          ) : null}

          {dive.sections.length > 1 ? (
            <nav className="rounded-lg border bg-muted/30 px-4 py-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><ListTree className="size-3.5" /> In this chapter</div>
              <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {dive.sections.map((s, i) => (
                  <li key={s.heading}><a href={`#${slug(s.heading)}`} className="text-muted-foreground hover:text-accent">{i + 1}. {s.heading}</a></li>
                ))}
              </ol>
            </nav>
          ) : null}

          {dive.sections.map((s) => (
            <div key={s.heading} id={slug(s.heading)} className="scroll-mt-20 space-y-3">
              <h3 className="flex items-center gap-2 border-b pb-1.5 text-base font-semibold"><BookOpen className="size-4 text-accent" /> {s.heading}</h3>
              {s.blocks.map((b, i) => <Block key={i} block={b} />)}
            </div>
          ))}

          <Section title="What you should now be able to do" className="border-success/30">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-success">Explain</div>
                <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">{dive.outcomes.explain.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-success">Implement</div>
                <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">{dive.outcomes.implement.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-warning"><AlertTriangle className="size-3" /> Common gaps</div>
                <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">{dive.outcomes.gaps.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            </div>
          </Section>

          <Section title="Exercises" description="Try each before revealing the solution.">
            <div className="space-y-3">{dive.exercises.map((ex, i) => <ExerciseCard key={i} ex={ex} n={i + 1} />)}</div>
          </Section>

          <Section title="Interview questions" description="What an SDE2-level answer sounds like.">
            <div className="space-y-3">{dive.interview.map((qa, i) => <QACard key={i} qa={qa} n={i + 1} />)}</div>
          </Section>

          <Section title="Further reading">
            <ul className="space-y-1.5 text-sm">
              {dive.references.map((r) => (
                <li key={r.url}>
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 hover:text-accent"><Target className="mt-1 size-3 shrink-0" /><span>{r.title}{r.note ? <span className="text-muted-foreground"> — {r.note}</span> : null}</span></a>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      ) : null}
    </section>
  );
}
