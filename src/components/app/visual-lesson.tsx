"use client";
import * as React from "react";
import {
  AlertTriangle, BookOpen, Lightbulb, Target, Sparkles, Briefcase, Braces, CircleDot, FileCode2, Globe2, Box, ChevronLeft, ChevronRight, Clock, Cog, Cpu, Database, ExternalLink, Globe, Layers,
  ListOrdered, Lock, MapPin, Mic, Monitor, Pause, Play, RotateCcw, Server, Shield, Signpost, Split, User, Zap,
} from "lucide-react";
import type { VEdge, VFlow, VKind, VNode, VScene, VTone, VisualIntro, VisualLessonDef } from "@/content/schema";
import { Button } from "@/components/ui/button";
import { Markdown } from "./markdown";
import { LessonQuiz, TryFirst } from "./lesson-practice";
import { Section } from "./page";
import { cn } from "@/lib/utils";

/* Stage geometry. Everything is laid out on a fixed 960 × 400 canvas and scaled to fit. */
const STAGE_W = 960;
const STAGE_H = 400;
const NODE_W = 150;
const MIN_SCALE = 0.62;

const ICONS: Record<VKind, React.ComponentType<{ className?: string }>> = {
  client: Monitor, user: User, server: Server, db: Database, cache: Zap, queue: Layers, lb: Split, cdn: Globe,
  dns: Signpost, gateway: Shield, service: Box, worker: Cog, lock: Lock, clock: Clock, box: Box, topic: ListOrdered,
  consumer: Cpu, region: MapPin, class: FileCode2, interface: Braces, object: CircleDot,
};

const NODE_TONE: Record<VTone, string> = {
  default: "border-border-strong bg-surface",
  accent: "border-accent bg-accent-soft",
  ok: "border-success/70 bg-success/10",
  warn: "border-warning/80 bg-warning/10",
  bad: "border-danger/80 bg-danger/10",
  dim: "border-border bg-surface opacity-40",
  violet: "border-mastered/70 bg-mastered/10",
};
const ICON_TONE: Record<VTone, string> = {
  default: "text-muted-foreground", accent: "text-accent", ok: "text-success", warn: "text-warning",
  bad: "text-danger", dim: "text-muted-foreground", violet: "text-mastered",
};
const STROKE: Record<VTone, string> = {
  default: "var(--border-strong)", accent: "var(--accent)", ok: "var(--success)", warn: "var(--warning)",
  bad: "var(--danger)", dim: "var(--border)", violet: "var(--mastered)",
};
const PACKET: Record<VTone, string> = {
  default: "bg-accent text-accent-foreground", accent: "bg-accent text-accent-foreground",
  ok: "bg-success text-background", warn: "bg-warning text-background", bad: "bg-danger text-background",
  dim: "bg-muted text-muted-foreground", violet: "bg-mastered text-background",
};

function nodeSize(n: VNode) {
  const w = n.w ?? NODE_W;
  const h = n.rows?.length ? 48 + n.rows.length * 20 : n.sub ? 54 : 44;
  return { w, h };
}

/** Point where the segment from the centre of `a` towards `b` leaves `a`'s box. */
function borderPoint(a: VNode, b: { x: number; y: number }, pad = 6) {
  const { w, h } = nodeSize(a);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return { x: a.x, y: a.y };
  const sx = Math.abs(dx) > 0 ? (w / 2 + pad) / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 0 ? (h / 2 + pad) / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: a.x + dx * s, y: a.y + dy * s };
}

const RM_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia(RM_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function usePrefersReducedMotion() {
  return React.useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(RM_QUERY).matches, () => false);
}

/** Normalise flows: fill in default start times (sequential) and durations. */
function timeline(flows: VFlow[] = []) {
  let cursor = 0;
  const out = flows.map((f) => {
    const dur = f.dur ?? 1.6;
    const at = f.at ?? cursor;
    cursor = at + dur;
    return { ...f, at, dur };
  });
  const end = out.reduce((m, f) => Math.max(m, f.at + f.dur), 0);
  return { flows: out, cycle: out.length ? end + 1.2 : 0 };
}

function polyline(path: string[], byId: Map<string, VNode>) {
  const pts = path.map((id) => byId.get(id)).filter(Boolean) as VNode[];
  if (pts.length < 2) return null;
  const coords = pts.map((p) => ({ x: p.x, y: p.y }));
  // Start at the first node's border and end at the last node's border so the packet is visible on the wire.
  coords[0] = borderPoint(pts[0], pts[1], 2);
  coords[coords.length - 1] = borderPoint(pts[pts.length - 1], pts[pts.length - 2], 2);
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const l = Math.hypot(coords[i].x - coords[i - 1].x, coords[i].y - coords[i - 1].y);
    lens.push(l);
    total += l;
  }
  return { coords, lens, total };
}

function pointAt(poly: NonNullable<ReturnType<typeof polyline>>, f: number) {
  let d = Math.max(0, Math.min(1, f)) * poly.total;
  for (let i = 0; i < poly.lens.length; i++) {
    if (d <= poly.lens[i] || i === poly.lens.length - 1) {
      const t = poly.lens[i] ? Math.min(1, d / poly.lens[i]) : 0;
      const a = poly.coords[i];
      const b = poly.coords[i + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    d -= poly.lens[i];
  }
  return poly.coords[0];
}

/* ───────────────────────── Stage ───────────────────────── */

function Stage({ scene, allNodes, sceneKey }: { scene: VScene; allNodes: Map<string, VNode>; sceneKey: number }) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(1);
  const reduced = usePrefersReducedMotion();

  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(Math.max(MIN_SCALE, Math.min(1.25, entry.contentRect.width / STAGE_W))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const byId = React.useMemo(() => new Map(scene.nodes.map((n) => [n.id, n])), [scene]);
  const { flows, cycle } = React.useMemo(() => timeline(scene.flows), [scene]);
  const polys = React.useMemo(() => flows.map((f) => polyline(f.path, byId)), [flows, byId]);
  const packetRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  React.useEffect(() => {
    if (!flows.length) return;
    const place = (i: number, frac: number, opacity: number) => {
      const el = packetRefs.current[i];
      const poly = polys[i];
      if (!el || !poly) return;
      const p = pointAt(poly, frac);
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
      el.style.opacity = String(opacity);
    };
    if (reduced) {
      flows.forEach((_, i) => place(i, 0.5, 1));
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = ((now - start) / 1000) % cycle;
      flows.forEach((f, i) => {
        const local = (t - f.at) / f.dur;
        if (local < 0 || local > 1) return place(i, local < 0 ? 0 : 1, 0);
        const fade = Math.min(1, local / 0.08, (1 - local) / 0.08);
        place(i, local, fade);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [flows, polys, cycle, reduced, sceneKey]);

  const edges = scene.edges ?? [];

  return (
    <div ref={wrapRef} className="w-full overflow-x-auto overflow-y-hidden rounded-lg border bg-background">
      <div className="relative" style={{ width: STAGE_W * scale, height: STAGE_H * scale }}>
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, backgroundImage: "radial-gradient(var(--grid) 1px, transparent 1px)", backgroundSize: "24px 24px" }}
      >
        {/* Zones */}
        {(scene.zones ?? []).map((z, i) => (
          <div key={`z${i}-${z.label}`} className="absolute rounded-xl border border-dashed transition-all duration-700" style={{ left: z.x, top: z.y, width: z.w, height: z.h, borderColor: STROKE[z.tone ?? "default"] }}>
            <span className="absolute -top-2.5 left-3 bg-background px-1.5 text-[11px] font-medium text-muted-foreground">{z.label}</span>
          </div>
        ))}

        {/* Edges */}
        <svg className="pointer-events-none absolute inset-0" width={STAGE_W} height={STAGE_H} aria-hidden>
          <defs>
            {(Object.keys(STROKE) as VTone[]).map((t) => (
              <marker key={t} id={`vl-arrow-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={STROKE[t]} />
              </marker>
            ))}
          </defs>
          {edges.map((e, i) => <EdgeLine key={`${e.from}-${e.to}-${i}`} e={e} byId={byId} />)}
        </svg>
        {edges.map((e, i) => <EdgeLabel key={`l-${e.from}-${e.to}-${i}`} e={e} byId={byId} />)}

        {/* Packets (under the nodes so they disappear "into" them) */}
        {flows.map((f, i) => (
          <div
            key={`${sceneKey}-p${i}`}
            ref={(el) => { packetRefs.current[i] = el; }}
            className="pointer-events-none absolute left-0 top-0 z-10 flex items-center gap-1 opacity-0"
          >
            <span className={cn("flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-md", PACKET[f.tone ?? "accent"])}>
              <span className="size-1.5 rounded-full bg-current opacity-80" />
              {f.label ?? ""}
            </span>
          </div>
        ))}

        {/* Nodes: every node of the lesson is mounted so it can move / fade between scenes. */}
        {[...allNodes.values()].map((base) => {
          const n = byId.get(base.id);
          const shown = n ?? base;
          return <NodeBox key={base.id} n={shown} visible={!!n} />;
        })}

        {/* Notes */}
        {(scene.notes ?? []).map((note, i) => (
          <div
            key={`${sceneKey}-n${i}`}
            className={cn(
              "vl-pop absolute z-30 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium shadow-sm",
              NODE_TONE[note.tone ?? "warn"],
            )}
            style={{ left: note.x, top: note.y, animationDelay: `${0.25 + i * 0.15}s` }}
          >
            {note.text}
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}

function EdgeLine({ e, byId }: { e: VEdge; byId: Map<string, VNode> }) {
  const a = byId.get(e.from);
  const b = byId.get(e.to);
  if (!a || !b) return null;
  const p1 = borderPoint(a, b);
  const p2 = borderPoint(b, a);
  const tone = e.tone ?? "default";
  return (
    <line
      x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
      stroke={STROKE[tone]} strokeWidth={tone === "default" ? 1.5 : 2}
      strokeDasharray={e.dashed ? "6 5" : undefined}
      markerEnd={e.plain ? undefined : `url(#vl-arrow-${tone})`}
      className="vl-edge"
    />
  );
}

function EdgeLabel({ e, byId }: { e: VEdge; byId: Map<string, VNode> }) {
  const a = byId.get(e.from);
  const b = byId.get(e.to);
  if (!a || !b || !e.label) return null;
  return (
    <div className="pointer-events-none absolute z-[5] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-background/90 px-1.5 text-[10.5px] text-muted-foreground" style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }}>
      {e.label}
    </div>
  );
}

function NodeBox({ n, visible }: { n: VNode; visible: boolean }) {
  const Icon = ICONS[n.kind];
  const { w, h } = nodeSize(n);
  const tone = n.down ? "bad" : n.tone ?? "default";
  return (
    <div
      className="absolute left-0 top-0 z-20 transition-[transform,opacity] duration-700 ease-out"
      style={{ transform: `translate(${n.x - w / 2}px, ${n.y - h / 2}px)`, opacity: visible ? 1 : 0, pointerEvents: visible ? undefined : "none" }}
    >
      <div
        className={cn("relative flex flex-col rounded-lg border-[1.5px] px-2.5 py-1.5 shadow-sm transition-colors duration-500", NODE_TONE[tone], n.down && "border-dashed")}
        style={{ width: w, height: h }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Icon className={cn("size-4 shrink-0", ICON_TONE[tone])} />
          <span className="truncate text-[12.5px] font-semibold leading-tight">{n.label}</span>
        </div>
        {n.sub ? <div className="mt-0.5 truncate pl-[22px] text-[10.5px] leading-tight text-muted-foreground">{n.sub}</div> : null}
        {n.rows?.length ? (
          <div className="mt-1 flex flex-col gap-0.5">
            {n.rows.map((r, i) => (
              <div key={i} className="truncate rounded bg-muted px-1.5 font-mono text-[10.5px] leading-[18px]">{r}</div>
            ))}
          </div>
        ) : null}
        {n.badge ? <span className="absolute -right-2 -top-2 rounded-full border bg-background px-1.5 text-[10px] font-semibold">{n.badge}</span> : null}
        {n.down ? <span className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-danger text-[11px] font-bold text-background">✕</span> : null}
      </div>
      {n.lifeline ? (
        <div aria-hidden className="absolute left-1/2 border-l-2 border-dashed border-border-strong" style={{ top: h + 2, height: Math.max(0, STAGE_H - (n.y + h / 2) - 12) }} />
      ) : null}
    </div>
  );
}

/* ───────────────────────── Code ───────────────────────── */

const JAVA_KEYWORDS = new Set(("abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch synchronized this throw throws try void volatile while var record sealed permits true false String List Map Set Optional").split(" "));

/** Tiny Java-ish highlighter: comments, strings, keywords, annotations. */
function highlight(line: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|(@\w+)|(\b[A-Za-z_]\w*\b)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const [tok] = m;
    if (m[1]) out.push(<span key={i++} className="text-muted-foreground italic">{tok}</span>);
    else if (m[2]) out.push(<span key={i++} className="text-success">{tok}</span>);
    else if (m[3]) out.push(<span key={i++} className="text-warning">{tok}</span>);
    else if (JAVA_KEYWORDS.has(tok)) out.push(<span key={i++} className="text-mastered">{tok}</span>);
    else if (/^[A-Z]/.test(tok)) out.push(<span key={i++} className="text-accent">{tok}</span>);
    else out.push(tok);
    last = m.index + tok.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

export function CodeBlock({ code, className }: { code: string; className?: string }) {
  return (
    <pre className={cn("overflow-x-auto rounded-md border bg-background p-3 font-mono text-[12.5px] leading-relaxed", className)}>
      <code>{code.split("\n").map((l, i) => <div key={i}>{highlight(l)}{l === "" ? "\u00a0" : null}</div>)}</code>
    </pre>
  );
}

/* ───────────────────────── Start here ───────────────────────── */

function StartHere({ intro }: { intro: VisualIntro }) {
  return (
    <section className="rounded-xl border bg-surface p-4 shadow-card sm:p-5" aria-labelledby="start-here">
      <div className="flex items-center gap-2">
        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent">Start here</span>
        <h2 id="start-here" className="text-sm font-medium text-muted-foreground">New to this? Read this first — 2 minutes.</h2>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Lightbulb className="size-4 text-accent" />What is it?</h3>
          <Markdown className="mt-1 text-sm leading-relaxed [&_p]:my-0">{intro.what}</Markdown>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Target className="size-4 text-danger" />The problem it solves</h3>
          <Markdown className="mt-1 text-sm leading-relaxed [&_p]:my-0">{intro.problem}</Markdown>
        </div>
        <div className="rounded-lg border-l-2 border-mastered bg-mastered/5 px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4 text-mastered" />Think of it like…</h3>
          <Markdown className="mt-1 text-sm leading-relaxed [&_p]:my-0">{intro.analogy}</Markdown>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Briefcase className="size-4 text-success" />Where it&apos;s used</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {intro.useCases.map((u, i) => (
              <li key={i} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-success" /><Markdown className="[&_p]:my-0">{u}</Markdown></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-4">
        <h3 className="text-sm font-semibold">Words you&apos;ll see</h3>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {intro.terms.map((t) => (
            <div key={t.term} className="rounded-md border bg-background px-2.5 py-1.5">
              <dt className="text-[13px] font-semibold">{t.term}</dt>
              <dd className="text-xs leading-snug text-muted-foreground"><Markdown className="[&_p]:my-0">{t.meaning}</Markdown></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ───────────────────────── Player ───────────────────────── */

function sceneSeconds(scene: VScene) {
  const words = (scene.text + " " + (scene.key ?? "")).split(/\s+/).length;
  const { cycle } = timeline(scene.flows);
  return Math.max(7, words / 3.2 + 2, cycle * 2);
}

export function VisualLesson({ lesson }: { lesson: VisualLessonDef }) {
  const [idx, setIdx] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const total = lesson.scenes.length;
  const scene = lesson.scenes[idx];
  const done = idx === total - 1;

  // Every node that appears anywhere, keyed by id (first appearance wins as the "hidden" pose).
  const allNodes = React.useMemo(() => {
    const m = new Map<string, VNode>();
    for (const s of lesson.scenes) for (const n of s.nodes) if (!m.has(n.id)) m.set(n.id, n);
    return m;
  }, [lesson]);

  const go = React.useCallback((i: number) => {
    setIdx(Math.max(0, Math.min(total - 1, i)));
    setElapsed(0);
  }, [total]);

  // Autoplay: advance when the scene's reading time is up; stop on the last scene.
  React.useEffect(() => {
    if (!playing) return;
    const secs = sceneSeconds(scene);
    const started = performance.now() - elapsed * 1000;
    const id = window.setInterval(() => {
      const e = (performance.now() - started) / 1000;
      if (e >= secs) {
        if (idx >= total - 1) { setPlaying(false); setElapsed(secs); }
        else { setIdx((i) => i + 1); setElapsed(0); }
      } else setElapsed(e);
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, idx]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(idx + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); }
    else if (e.key === " ") { e.preventDefault(); setPlaying((p) => !p); }
  };

  const secs = sceneSeconds(scene);

  return (
    <div className="space-y-4">
      {lesson.intro ? <StartHere intro={lesson.intro} /> : null}
      {lesson.practice ? <TryFirst lessonId={lesson.id} practice={lesson.practice} /> : null}
      <div className="rounded-xl border bg-surface p-3 shadow-card sm:p-4" tabIndex={0} onKeyDown={onKey} aria-label="Visual lesson. Use left and right arrow keys to change step, space to play or pause.">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className="rounded bg-accent-soft px-1.5 py-0.5 font-semibold text-accent">See it work</span>
            <span>{lesson.hook}</span>
          </div>
        </div>

        <Stage scene={scene} allNodes={allNodes} sceneKey={idx} />
        <p className="mt-1 text-[11px] text-muted-foreground sm:hidden">Swipe the diagram sideways to see all of it.</p>

        {/* Autoplay progress */}
        <div className="mt-2 h-0.5 overflow-hidden rounded bg-muted">
          <div className="h-full bg-accent transition-[width] duration-100 ease-linear" style={{ width: playing ? `${Math.min(100, (elapsed / secs) * 100)}%` : "0%" }} />
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-start">
          <div className="min-h-24" aria-live="polite">
            <div className="text-xs font-medium text-muted-foreground">Step {idx + 1} of {total}</div>
            <h3 className="mt-0.5 text-base font-semibold">{scene.title}</h3>
            <Markdown className="mt-1 text-sm leading-relaxed [&_p]:my-0">{scene.text}</Markdown>
            {scene.code ? <CodeBlock code={scene.code} className="mt-2" /> : null}
            {scene.key ? (
              <div className="mt-2 flex gap-2 rounded-md border-l-2 border-accent bg-accent-soft/60 px-3 py-1.5 text-sm">
                <span className="shrink-0 font-semibold text-accent">Key idea</span>
                <span className="min-w-0"><Markdown className="[&_p]:my-0">{scene.key}</Markdown></span>
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 md:flex-col md:items-end">
            <div className="flex items-center gap-1">
              <Button size="icon" variant="secondary" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous animation step"><ChevronLeft /></Button>
              {done && !playing ? (
                <Button size="icon" variant="secondary" onClick={() => { go(0); setPlaying(true); }} aria-label="Replay"><RotateCcw /></Button>
              ) : (
                <Button size="icon" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause /> : <Play />}</Button>
              )}
              <Button size="icon" variant="secondary" onClick={() => go(idx + 1)} disabled={done} aria-label="Next animation step"><ChevronRight /></Button>
            </div>
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Animation steps">
              {lesson.scenes.map((s, i) => (
                <button
                  key={i}
                  role="tab"
                  aria-selected={i === idx}
                  aria-label={`Step ${i + 1}: ${s.title}`}
                  title={s.title}
                  onClick={() => go(i)}
                  className={cn("h-1.5 rounded-full transition-all", i === idx ? "w-5 bg-accent" : i < idx ? "w-2.5 bg-accent/50" : "w-2.5 bg-border-strong hover:bg-muted-foreground")}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {lesson.examples?.length ? (
        <Section title="Real-world examples" description="The same idea in situations you'll actually meet.">
          <div className="grid gap-3 lg:grid-cols-2">
            {lesson.examples.map((ex, i) => (
              <div key={i} className="rounded-lg border bg-background p-3">
                <div className="flex items-center gap-1.5 text-sm font-semibold"><Globe2 className="size-4 text-accent" />{ex.title}</div>
                <Markdown className="mt-1 text-sm leading-relaxed [&_p]:my-0">{ex.text}</Markdown>
                {ex.code ? <CodeBlock code={ex.code} className="mt-2" /> : null}
              </div>
            ))}
          </div>
        </Section>
      ) : null}
      {lesson.practice ? <LessonQuiz lessonId={lesson.id} practice={lesson.practice} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Recap">
          <ul className="space-y-1.5 text-sm">
            {lesson.recap.map((t, i) => (
              <li key={i} className="flex gap-2"><BookOpen className="mt-0.5 size-4 shrink-0 text-accent" /><Markdown className="[&_p]:my-0">{t}</Markdown></li>
            ))}
          </ul>
        </Section>
        <Section title="Common mistakes">
          <ul className="space-y-1.5 text-sm">
            {lesson.mistakes.map((t, i) => (
              <li key={i} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" /><Markdown className="[&_p]:my-0">{t}</Markdown></li>
            ))}
          </ul>
        </Section>
      </div>
      <Section title="Say it in the interview">
        <div className="flex gap-2 text-sm leading-relaxed"><Mic className="mt-0.5 size-4 shrink-0 text-mastered" /><Markdown className="[&_p]:my-0">{lesson.interview}</Markdown></div>
      </Section>
      <Section title="Go deeper" description="Hand-picked sources this lesson draws on.">
        <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
          {lesson.sources.map((r) => (
            <li key={r.url}>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-1.5 rounded-md border p-2 hover:border-accent">
                <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-accent" />
                <span className="min-w-0"><span className="font-medium">{r.title}</span>{r.note ? <span className="block text-xs text-muted-foreground">{r.note}</span> : null}</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
