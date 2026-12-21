"use client";

import * as React from "react";
import { Brain, Check, ChevronDown, Lightbulb, ListChecks, RotateCcw, X } from "lucide-react";
import type { LessonPractice, QuizQuestion } from "@/content/schema";
import { Button } from "@/components/ui/button";
import { Markdown } from "./markdown";
import { Section } from "./page";
import { cn } from "@/lib/utils";

const NOTE_KEY = (id: string) => `gir.tryfirst.${id}`;
const SCORE_KEY = (id: string) => `gir.quiz.${id}`;

function readLocal(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writeLocal(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* storage unavailable: keep in memory only */ }
}

/** Best quiz score saved on this device, e.g. { best: 4, total: 5 }. */
export function useBestScore(lessonId: string) {
  const [best, setBest] = React.useState<{ best: number; total: number } | null>(null);
  React.useEffect(() => {
    const raw = readLocal(SCORE_KEY(lessonId));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (raw) { try { setBest(JSON.parse(raw)); } catch { /* ignore */ } }
  }, [lessonId]);
  const save = React.useCallback((score: number, total: number) => {
    setBest((prev) => {
      const next = !prev || score > prev.best || prev.total !== total ? { best: score, total } : prev;
      writeLocal(SCORE_KEY(lessonId), JSON.stringify(next));
      return next;
    });
  }, [lessonId]);
  return { best, save };
}

/* ───────────── Try it first ───────────── */

export function TryFirst({ lessonId, practice }: { lessonId: string; practice: LessonPractice }) {
  const { prompt, hints, answer } = practice.tryFirst;
  const [open, setOpen] = React.useState(true);
  const [note, setNote] = React.useState("");
  const [hintsShown, setHintsShown] = React.useState(0);
  const [revealed, setRevealed] = React.useState(false);

  React.useEffect(() => {
    const saved = readLocal(NOTE_KEY(lessonId));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setNote(saved);
  }, [lessonId]);

  return (
    <section className="rounded-xl border border-info/40 bg-info/5 shadow-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2">
          <Brain className="size-4 text-info" />
          <span className="text-sm font-semibold">Try it first</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">— 2 minutes of thinking makes the animation stick</span>
        </span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="space-y-3 border-t border-info/30 px-4 py-3">
          <Markdown className="text-sm leading-relaxed [&_p]:my-0">{prompt}</Markdown>
          <textarea
            value={note}
            onChange={(e) => { setNote(e.target.value); writeLocal(NOTE_KEY(lessonId), e.target.value); }}
            placeholder="Jot your answer here (saved on this device)…"
            aria-label="Your answer"
            rows={3}
            className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          {hintsShown > 0 ? (
            <ul className="space-y-1.5">
              {hints.slice(0, hintsShown).map((h, i) => (
                <li key={i} className="flex gap-2 text-sm"><Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" /><Markdown className="[&_p]:my-0">{h}</Markdown></li>
              ))}
            </ul>
          ) : null}
          {revealed ? (
            <div className="rounded-md border-l-2 border-success bg-background px-3 py-2 text-sm">
              <div className="mb-1 text-xs font-semibold text-success">A good answer</div>
              <Markdown className="leading-relaxed [&_p]:my-1">{answer}</Markdown>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {hintsShown < hints.length ? (
              <Button size="sm" variant="secondary" onClick={() => setHintsShown((n) => n + 1)}>
                <Lightbulb /> {hintsShown === 0 ? "Show a hint" : "Another hint"}
              </Button>
            ) : null}
            <Button size="sm" variant={revealed ? "secondary" : "default"} onClick={() => setRevealed((r) => !r)}>
              {revealed ? "Hide answer" : "Compare with a good answer"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/* ───────────── Quiz ───────────── */

/** Stable per-question option order, so the right answer isn't always in the same slot. Seeded by the question text, so server and client agree. */
function optionOrder(q: QuizQuestion): number[] {
  let h = 2166136261;
  for (let i = 0; i < q.q.length; i++) h = Math.imul(h ^ q.q.charCodeAt(i), 16777619);
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function QuestionCard({ n, q, picked, onPick }: { n: number; q: QuizQuestion; picked: number | undefined; onPick: (i: number) => void }) {
  const answered = picked !== undefined;
  const correct = picked === q.answer;
  const order = React.useMemo(() => optionOrder(q), [q]);
  return (
    <fieldset className="rounded-lg border bg-background p-3">
      <legend className="sr-only">Question {n}</legend>
      <Markdown className="text-sm font-medium [&_p]:my-0">{`${n}. ${q.q}`}</Markdown>
      <div className="mt-2 grid gap-1.5">
        {order.map((i) => {
          const opt = q.options[i];
          const isAnswer = i === q.answer;
          const isPicked = i === picked;
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => onPick(i)}
              aria-pressed={isPicked}
              className={cn(
                "flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors",
                !answered && "hover:border-accent hover:bg-accent-soft/40",
                answered && isAnswer && "border-success bg-success/10",
                answered && isPicked && !isAnswer && "border-danger bg-danger/10",
                answered && !isAnswer && !isPicked && "opacity-60",
              )}
            >
              <span className="flex size-4 shrink-0 items-center justify-center">
                {answered && isAnswer ? <Check className="size-4 text-success" /> : answered && isPicked ? <X className="size-4 text-danger" /> : <span className="size-3 rounded-full border-2 border-border-strong" />}
              </span>
              <Markdown className="min-w-0 [&_p]:my-0">{opt}</Markdown>
            </button>
          );
        })}
      </div>
      {answered ? (
        <div className={cn("mt-2 rounded-md px-3 py-2 text-sm", correct ? "bg-success/10" : "bg-warning/10")} aria-live="polite">
          <span className={cn("font-semibold", correct ? "text-success" : "text-warning")}>{correct ? "Correct. " : "Not quite. "}</span>
          <Markdown className="inline [&_p]:inline [&_p]:my-0">{q.why}</Markdown>
        </div>
      ) : null}
    </fieldset>
  );
}

export function LessonQuiz({ lessonId, practice }: { lessonId: string; practice: LessonPractice }) {
  const { quiz } = practice;
  const [picks, setPicks] = React.useState<Record<number, number>>({});
  const [round, setRound] = React.useState(0);
  const { best, save } = useBestScore(lessonId);
  const answered = Object.keys(picks).length;
  const score = quiz.reduce((s, q, i) => s + (picks[i] === q.answer ? 1 : 0), 0);
  const finished = answered === quiz.length;

  React.useEffect(() => {
    if (finished) save(score, quiz.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  return (
    <Section
      title="Check yourself"
      description="Answer from memory — explanations appear after each pick."
      actions={best ? <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Best: {best.best}/{best.total}</span> : null}
    >
      <div key={round} className="space-y-3">
        {quiz.map((q, i) => (
          <QuestionCard key={i} n={i + 1} q={q} picked={picks[i]} onPick={(p) => setPicks((m) => ({ ...m, [i]: p }))} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <ListChecks className="size-4" />
          {finished
            ? score === quiz.length ? `All ${quiz.length} correct — nice.` : `${score} of ${quiz.length} correct. Revisit the steps for the ones you missed, then retry.`
            : `${answered} of ${quiz.length} answered`}
        </span>
        {answered > 0 ? (
          <Button size="sm" variant="secondary" onClick={() => { setPicks({}); setRound((r) => r + 1); }}><RotateCcw /> Retry</Button>
        ) : null}
      </div>
    </Section>
  );
}
