import type { VEdge, VFlow, VKind, VNode } from "../schema.ts";

/** Node shorthand: n("lb", "lb", "Load balancer", 330, 200, { sub: "L7" }). */
export const n = (id: string, kind: VKind, label: string, x: number, y: number, o: Partial<VNode> = {}): VNode => ({
  id, kind, label, x, y, ...o, w: Math.max(o.w ?? 0, autoWidth(label)),
});

/** Wide enough for the label on one line (12.5px semibold + icon + padding), never under 150. */
export function autoWidth(label: string): number {
  return Math.max(150, Math.ceil(label.length * 7.4 + 48));
}

/** Edge shorthand: e("c", "lb", { label: "HTTPS" }). */
export const e = (from: string, to: string, o: Partial<VEdge> = {}): VEdge => ({ from, to, ...o });

/** Flow shorthand: f("c lb s1", "GET /", { tone: "ok" }). */
export const f = (path: string, label?: string, o: Partial<VFlow> = {}): VFlow => ({ path: path.split(" "), label, ...o });

/** Edges along a chain of node ids: chain("c lb s1"). */
export const chain = (path: string, o: Partial<VEdge> = {}): VEdge[] => {
  const ids = path.split(" ");
  return ids.slice(1).map((id, i) => e(ids[i], id, o));
};
