"use client";
import * as React from "react";
import { ArrowRight, Box, Cloud, Database, Download, Globe, HardDrive, Layers, MessageSquare, MousePointer2, Network, Shield, StickyNote, Trash2, Users, Zap } from "lucide-react";
import type { DiagramData, DiagramEdge, DiagramNode } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const W = 1600;
const H = 1000;

const KINDS: { kind: string; label: string; icon: React.ReactNode; w: number; h: number }[] = [
  { kind: "client", label: "Client", icon: <Users />, w: 120, h: 48 },
  { kind: "lb", label: "Load balancer", icon: <Network />, w: 130, h: 48 },
  { kind: "gateway", label: "API gateway", icon: <Shield />, w: 130, h: 48 },
  { kind: "service", label: "Service", icon: <Box />, w: 130, h: 52 },
  { kind: "db", label: "Database", icon: <Database />, w: 120, h: 56 },
  { kind: "cache", label: "Cache", icon: <Zap />, w: 110, h: 48 },
  { kind: "queue", label: "Queue / Kafka", icon: <MessageSquare />, w: 140, h: 44 },
  { kind: "storage", label: "Object storage", icon: <HardDrive />, w: 140, h: 48 },
  { kind: "cdn", label: "CDN", icon: <Globe />, w: 100, h: 44 },
  { kind: "external", label: "External", icon: <Cloud />, w: 120, h: 48 },
  { kind: "class", label: "Class (UML)", icon: <Layers />, w: 180, h: 110 },
  { kind: "note", label: "Note", icon: <StickyNote />, w: 160, h: 70 },
];

const KIND_STYLE: Record<string, string> = {
  client: "var(--series-1)", lb: "var(--series-3)", gateway: "var(--series-3)", service: "var(--accent)", db: "var(--series-2)",
  cache: "var(--series-4)", queue: "var(--mastered)", storage: "var(--series-2)", cdn: "var(--series-1)", external: "var(--muted-foreground)",
  class: "var(--accent)", note: "var(--warning)",
};

const uid = () => Math.random().toString(36).slice(2, 10);

export const EMPTY_DIAGRAM: DiagramData = { nodes: [], edges: [] };

function center(n: DiagramNode) {
  return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
}

/** Point where the line from the node centre towards (tx,ty) leaves the node's box. */
function edgePoint(n: DiagramNode, tx: number, ty: number) {
  const c = center(n);
  const dx = tx - c.x, dy = ty - c.y;
  if (dx === 0 && dy === 0) return c;
  const sx = (n.w / 2) / Math.abs(dx || 1e-9), sy = (n.h / 2) / Math.abs(dy || 1e-9);
  const s = Math.min(sx, sy);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

export function DiagramCanvas({ value, onChange, height = 520, readOnly }: { value: DiagramData; onChange?: (d: DiagramData) => void; height?: number; readOnly?: boolean }) {
  const [data, setData] = React.useState<DiagramData>(value ?? EMPTY_DIAGRAM);
  const [selected, setSelected] = React.useState<{ type: "node" | "edge"; id: string } | null>(null);
  const [connectFrom, setConnectFrom] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<"select" | "connect">("select");
  const drag = React.useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const lastSent = React.useRef<string>(JSON.stringify(value ?? EMPTY_DIAGRAM));

  React.useEffect(() => {
    const incoming = JSON.stringify(value ?? EMPTY_DIAGRAM);
    if (incoming !== lastSent.current) { setData(value ?? EMPTY_DIAGRAM); lastSent.current = incoming; }
  }, [value]);

  const commit = React.useCallback((next: DiagramData) => {
    setData(next);
    lastSent.current = JSON.stringify(next);
    onChange?.(next);
  }, [onChange]);

  const toSvg = (e: React.PointerEvent | PointerEvent) => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  const addNode = (kind: string) => {
    const k = KINDS.find((x) => x.kind === kind)!;
    const n = data.nodes.length;
    const node: DiagramNode = {
      id: uid(), kind, label: k.label, body: kind === "class" ? "- field: Type\n+ method(): Type" : kind === "note" ? "Note" : undefined,
      x: 60 + (n % 6) * 200, y: 60 + Math.floor(n / 6) * 130, w: k.w, h: k.h,
    };
    commit({ ...data, nodes: [...data.nodes, node] });
    setSelected({ type: "node", id: node.id });
  };

  const onNodeDown = (e: React.PointerEvent, n: DiagramNode) => {
    if (readOnly) return;
    e.stopPropagation();
    if (mode === "connect") {
      if (!connectFrom) setConnectFrom(n.id);
      else if (connectFrom !== n.id) {
        const edge: DiagramEdge = { id: uid(), from: connectFrom, to: n.id, style: "solid" };
        commit({ ...data, edges: [...data.edges, edge] });
        setConnectFrom(null);
        setSelected({ type: "edge", id: edge.id });
      }
      return;
    }
    const p = toSvg(e);
    drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y, moved: false };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setSelected({ type: "node", id: n.id });
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const p = toSvg(e);
    const d = drag.current;
    d.moved = true;
    setData((cur) => ({ ...cur, nodes: cur.nodes.map((n) => (n.id === d.id ? { ...n, x: Math.max(0, Math.min(W - n.w, p.x - d.dx)), y: Math.max(0, Math.min(H - n.h, p.y - d.dy)) } : n)) }));
  };

  const onUp = () => {
    if (drag.current?.moved) commit(data);
    drag.current = null;
  };

  const del = React.useCallback(() => {
    if (!selected) return;
    if (selected.type === "node") commit({ nodes: data.nodes.filter((n) => n.id !== selected.id), edges: data.edges.filter((e) => e.from !== selected.id && e.to !== selected.id) });
    else commit({ ...data, edges: data.edges.filter((e) => e.id !== selected.id) });
    setSelected(null);
  }, [selected, data, commit]);

  const selNode = selected?.type === "node" ? data.nodes.find((n) => n.id === selected.id) : undefined;
  const selEdge = selected?.type === "edge" ? data.edges.find((e) => e.id === selected.id) : undefined;

  const updateNode = (patch: Partial<DiagramNode>) => selNode && commit({ ...data, nodes: data.nodes.map((n) => (n.id === selNode.id ? { ...n, ...patch } : n)) });
  const updateEdge = (patch: Partial<DiagramEdge>) => selEdge && commit({ ...data, edges: data.edges.map((e) => (e.id === selEdge.id ? { ...e, ...patch } : e)) });

  const downloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const styles = getComputedStyle(document.documentElement);
    let src = new XMLSerializer().serializeToString(clone);
    src = src.replace(/var\((--[a-z0-9-]+)\)/g, (_, v) => styles.getPropertyValue(v).trim() || "#888");
    const url = URL.createObjectURL(new Blob([src], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url; a.download = "design.svg"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="overflow-hidden rounded-lg border bg-surface">
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-1 border-b bg-surface-2 p-1.5">
          <Button size="sm" variant={mode === "select" ? "default" : "ghost"} onClick={() => { setMode("select"); setConnectFrom(null); }} aria-pressed={mode === "select"}><MousePointer2 /> Select</Button>
          <Button size="sm" variant={mode === "connect" ? "default" : "ghost"} onClick={() => { setMode("connect"); setConnectFrom(null); }} aria-pressed={mode === "connect"}><ArrowRight /> Connect</Button>
          <span className="mx-1 h-5 w-px bg-border" />
          {KINDS.map((k) => (
            <Button key={k.kind} size="sm" variant="ghost" onClick={() => addNode(k.kind)} title={`Add ${k.label}`} aria-label={`Add ${k.label}`}>{k.icon}<span className="hidden xl:inline">{k.label}</span></Button>
          ))}
          <span className="flex-1" />
          <Button size="sm" variant="ghost" disabled={!selected} onClick={del}><Trash2 /> Delete</Button>
          <Button size="sm" variant="ghost" onClick={downloadSvg} disabled={!data.nodes.length}><Download /> SVG</Button>
        </div>
      ) : null}
      <div className="flex flex-col lg:flex-row">
        <div className="relative min-w-0 flex-1 overflow-auto scroll-thin" style={{ height }}>
          {data.nodes.length === 0 ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-xs text-muted-foreground">
              {readOnly ? "No diagram saved." : "Add components from the toolbar, drag to arrange, use Connect to draw arrows."}
            </div>
          ) : null}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            width={W}
            height={H}
            className={cn("block select-none", mode === "connect" && "cursor-crosshair")}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onUp}
            onPointerDown={() => { setSelected(null); setConnectFrom(null); }}
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="var(--border)" /></pattern>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--muted-foreground)" /></marker>
            </defs>
            <rect width={W} height={H} fill="url(#grid)" />
            {data.edges.map((e) => {
              const a = data.nodes.find((n) => n.id === e.from), b = data.nodes.find((n) => n.id === e.to);
              if (!a || !b) return null;
              const cb = center(b), ca = center(a);
              const p1 = edgePoint(a, cb.x, cb.y), p2 = edgePoint(b, ca.x, ca.y);
              const sel = selected?.type === "edge" && selected.id === e.id;
              return (
                <g key={e.id} onPointerDown={(ev) => { ev.stopPropagation(); if (!readOnly) setSelected({ type: "edge", id: e.id }); }} className="cursor-pointer">
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={14} />
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={sel ? "var(--accent)" : "var(--muted-foreground)"} strokeWidth={sel ? 2.5 : 1.5} strokeDasharray={e.style === "dashed" ? "6 4" : undefined} markerEnd="url(#arrow)" />
                  {e.label ? (
                    <text x={(p1.x + p2.x) / 2} y={(p1.y + p2.y) / 2 - 6} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)" style={{ paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 4 }}>{e.label}</text>
                  ) : null}
                </g>
              );
            })}
            {data.nodes.map((n) => {
              const color = KIND_STYLE[n.kind] ?? "var(--accent)";
              const sel = selected?.type === "node" && selected.id === n.id;
              const pending = connectFrom === n.id;
              const bodyLines = (n.body ?? "").split("\n");
              return (
                <g key={n.id} transform={`translate(${n.x},${n.y})`} onPointerDown={(e) => onNodeDown(e, n)} className={readOnly ? "" : mode === "connect" ? "cursor-crosshair" : "cursor-move"}>
                  {n.kind === "db" ? (
                    <>
                      <path d={`M0,10 a${n.w / 2},10 0 0,0 ${n.w},0 v${n.h - 20} a${n.w / 2},10 0 0,1 ${-n.w},0 z`} fill="var(--surface)" stroke={sel || pending ? "var(--accent)" : color} strokeWidth={sel || pending ? 2.5 : 1.5} />
                      <ellipse cx={n.w / 2} cy={10} rx={n.w / 2} ry={10} fill="var(--surface-2)" stroke={sel || pending ? "var(--accent)" : color} strokeWidth={sel || pending ? 2.5 : 1.5} />
                    </>
                  ) : (
                    <rect width={n.w} height={n.h} rx={n.kind === "note" ? 2 : 8} fill={n.kind === "note" ? "var(--accent-soft)" : "var(--surface)"} stroke={sel || pending ? "var(--accent)" : color} strokeWidth={sel || pending ? 2.5 : 1.5} strokeDasharray={n.kind === "external" ? "5 4" : undefined} />
                  )}
                  {n.kind === "class" ? (
                    <>
                      <text x={n.w / 2} y={20} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--foreground)">{n.label}</text>
                      <line x1={0} y1={30} x2={n.w} y2={30} stroke={color} strokeWidth={1} />
                      {bodyLines.slice(0, Math.floor((n.h - 36) / 15)).map((l, i) => (
                        <text key={i} x={8} y={46 + i * 15} fontSize="11" fontFamily="var(--font-mono), monospace" fill="var(--muted-foreground)">{l}</text>
                      ))}
                    </>
                  ) : n.kind === "note" ? (
                    bodyLines.slice(0, 4).map((l, i) => <text key={i} x={8} y={18 + i * 15} fontSize="12" fill="var(--foreground)">{l}</text>)
                  ) : (
                    <>
                      <rect x={0} y={n.kind === "db" ? 12 : 0} width={4} height={n.kind === "db" ? n.h - 24 : n.h} fill={color} rx={2} />
                      <text x={n.w / 2} y={n.h / 2 + (n.kind === "db" ? 6 : 4)} textAnchor="middle" fontSize="13" fontWeight="500" fill="var(--foreground)">{n.label}</text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        {!readOnly && (selNode || selEdge) ? (
          <div className="w-full shrink-0 space-y-3 border-t p-3 lg:w-64 lg:border-l lg:border-t-0">
            {selNode ? (
              <>
                <div className="text-xs font-medium">{KINDS.find((k) => k.kind === selNode.kind)?.label}</div>
                <div className="space-y-1"><Label>Label</Label><Input value={selNode.label} onChange={(e) => updateNode({ label: e.target.value })} /></div>
                {selNode.kind === "class" || selNode.kind === "note" ? (
                  <div className="space-y-1"><Label>{selNode.kind === "class" ? "Members (one per line)" : "Text"}</Label><Textarea rows={5} className="font-mono text-xs" value={selNode.body ?? ""} onChange={(e) => updateNode({ body: e.target.value })} /></div>
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label>Width</Label><Input type="number" value={selNode.w} onChange={(e) => updateNode({ w: Math.max(60, Number(e.target.value) || 60) })} /></div>
                  <div className="space-y-1"><Label>Height</Label><Input type="number" value={selNode.h} onChange={(e) => updateNode({ h: Math.max(36, Number(e.target.value) || 36) })} /></div>
                </div>
              </>
            ) : selEdge ? (
              <>
                <div className="text-xs font-medium">Connection</div>
                <div className="space-y-1"><Label>Label</Label><Input value={selEdge.label ?? ""} placeholder="e.g. HTTPS, publishes, 1..*" onChange={(e) => updateEdge({ label: e.target.value })} /></div>
                <div className="flex gap-2">
                  <Button size="sm" variant={selEdge.style !== "dashed" ? "default" : "secondary"} onClick={() => updateEdge({ style: "solid" })}>Solid</Button>
                  <Button size="sm" variant={selEdge.style === "dashed" ? "default" : "secondary"} onClick={() => updateEdge({ style: "dashed" })}>Dashed (async)</Button>
                </div>
                <Button size="sm" variant="secondary" onClick={() => updateEdge({ from: selEdge.to, to: selEdge.from })}>Reverse direction</Button>
              </>
            ) : null}
            <Button size="sm" variant="ghost" onClick={del}><Trash2 /> Delete</Button>
          </div>
        ) : null}
      </div>
      {!readOnly && mode === "connect" ? <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{connectFrom ? "Now click the target component." : "Click the source component, then the target."}</div> : null}
    </div>
  );
}

/** Read-only UML preview generated from content definitions. */
export function umlToDiagram(uml: { classes: { name: string; members?: string[]; stereotype?: string }[]; relations: [string, string, string][] }): DiagramData {
  const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(uml.classes.length))));
  const nodes: DiagramNode[] = uml.classes.map((c, i) => {
    const members = c.members ?? [];
    return {
      id: c.name, kind: "class", label: c.stereotype ? `«${c.stereotype}» ${c.name}` : c.name, body: members.join("\n"),
      x: 40 + (i % cols) * 300, y: 40 + Math.floor(i / cols) * 190, w: 230, h: Math.max(56, 40 + members.length * 15),
    };
  });
  const edges: DiagramEdge[] = uml.relations.filter(([a, b]) => a !== b).map(([a, b, label], i) => ({ id: `e${i}`, from: a, to: b, label, style: /implements|uses|dependency/.test(label) ? "dashed" : "solid" }));
  return { nodes, edges };
}
