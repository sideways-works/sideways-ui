import { layout as dagreLayout, Graph } from "@dagrejs/dagre";
import type { FlowDirection, FlowPosition } from "./types";

// A node as the layout sees it: its size and, once placed, where it is.
export type LayoutNode = { id: string; width: number; height: number; x?: number; y?: number };
export type LayoutEdge = { source: string; target: string };
export type LayoutOptions = {
  direction?: FlowDirection;
  // all places every node anew, keeping only sizes; otherwise only the
  // nodes without a position are placed, around the ones that have one.
  all?: boolean;
  nodeGap?: number;
  rankGap?: number;
};

type Rect = { x: number; y: number; width: number; height: number };

const margin = 24;

// layout places nodes with dagre and returns the positions it chose, for
// every node (all) or for the unplaced ones only. Nodes and edges go to
// dagre in the order given, so the same graph always draws the same
// picture. An unplaced node is put where dagre would have it relative to a
// placed neighbour, then nudged off any node it would cover, so adding a
// node never moves the others.
export function layout(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  options: LayoutOptions = {},
): FlowPosition[] {
  const row = (options.direction ?? "row") === "row";
  const nodeGap = options.nodeGap ?? 36;
  const rankGap = options.rankGap ?? 72;
  const ids = new Set(nodes.map((n) => n.id));
  const g = new Graph();
  g.setGraph({
    rankdir: row ? "LR" : "TB",
    nodesep: nodeGap,
    ranksep: rankGap,
    marginx: margin,
    marginy: margin,
  });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) g.setNode(n.id, { width: n.width, height: n.height });
  for (const e of edges) {
    if (e.source !== e.target && ids.has(e.source) && ids.has(e.target))
      g.setEdge(e.source, e.target);
  }
  dagreLayout(g);
  const drawn = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    const p = g.node(n.id) as { x: number; y: number };
    drawn.set(n.id, { x: Math.round(p.x - n.width / 2), y: Math.round(p.y - n.height / 2) });
  }
  const has = (n: LayoutNode) => Number.isFinite(n.x) && Number.isFinite(n.y);
  if (options.all || !nodes.some(has)) {
    return nodes
      .filter((n) => options.all || !has(n))
      .map((n) => ({ id: n.id, ...(drawn.get(n.id) ?? { x: 0, y: 0 }) }));
  }

  const placed = new Map<string, Rect>();
  for (const n of nodes) {
    if (has(n)) placed.set(n.id, { x: n.x ?? 0, y: n.y ?? 0, width: n.width, height: n.height });
  }
  const before = new Map<string, string[]>();
  const after = new Map<string, string[]>();
  for (const e of edges) {
    if (e.source === e.target) continue;
    before.set(e.target, [...(before.get(e.target) ?? []), e.source]);
    after.set(e.source, [...(after.get(e.source) ?? []), e.target]);
  }
  const out: FlowPosition[] = [];
  let pending = nodes.filter((n) => !has(n));
  // Nodes next to a placed one go first, so a chain of new nodes grows
  // from the placed end; the rest wait a round.
  while (pending.length > 0) {
    const next: LayoutNode[] = [];
    let progressed = false;
    for (const n of pending) {
      const anchor = [...(before.get(n.id) ?? []), ...(after.get(n.id) ?? [])].find((id) =>
        placed.has(id),
      );
      const linked = (before.get(n.id)?.length ?? 0) + (after.get(n.id)?.length ?? 0) > 0;
      if (!anchor && linked && pending.some((p) => p !== n && isNeighbour(p.id, n.id, edges))) {
        next.push(n);
        continue;
      }
      let at: { x: number; y: number };
      const mine = drawn.get(n.id) ?? { x: 0, y: 0 };
      if (anchor) {
        const theirs = drawn.get(anchor) ?? { x: 0, y: 0 };
        const real = placed.get(anchor) ?? { x: 0, y: 0 };
        at = { x: real.x + mine.x - theirs.x, y: real.y + mine.y - theirs.y };
      } else {
        // Alone: past the end of everything placed, across the flow.
        const box = bounds([...placed.values()]);
        at = row
          ? { x: box.x, y: box.y + box.height + rankGap }
          : { x: box.x + box.width + rankGap, y: box.y };
      }
      const rect = clear({ ...at, width: n.width, height: n.height }, placed, nodeGap, row);
      placed.set(n.id, rect);
      out.push({ id: n.id, x: Math.round(rect.x), y: Math.round(rect.y) });
      progressed = true;
    }
    if (!progressed) {
      // Only new nodes linked to each other: start from the first one where dagre put it.
      const [first, ...rest] = next;
      if (!first) break;
      const box = bounds([...placed.values()]);
      const mine = drawn.get(first.id) ?? { x: 0, y: 0 };
      const at = row
        ? { x: box.x + mine.x - margin, y: box.y + box.height + rankGap }
        : { x: box.x + box.width + rankGap, y: box.y + mine.y - margin };
      const rect = clear({ ...at, width: first.width, height: first.height }, placed, nodeGap, row);
      placed.set(first.id, rect);
      out.push({ id: first.id, x: Math.round(rect.x), y: Math.round(rect.y) });
      pending = rest;
      continue;
    }
    pending = next;
  }
  return out;
}

function isNeighbour(a: string, b: string, edges: LayoutEdge[]): boolean {
  return edges.some(
    (e) => (e.source === a && e.target === b) || (e.source === b && e.target === a),
  );
}

function overlaps(a: Rect, b: Rect, gap: number): boolean {
  return (
    a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap
  );
}

// clear moves rect across the flow (down in a row, toward the end in a
// column) until it covers no placed node.
function clear(rect: Rect, placed: Map<string, Rect>, gap: number, row: boolean): Rect {
  const r = { ...rect };
  for (let i = 0; i <= placed.size; i++) {
    const hit = [...placed.values()].find((p) => overlaps(r, p, gap / 2));
    if (!hit) return r;
    if (row) r.y = hit.y + hit.height + gap;
    else r.x = hit.x + hit.width + gap;
  }
  return r;
}

function bounds(rects: Rect[]): Rect {
  if (rects.length === 0) return { x: margin, y: margin, width: 0, height: 0 };
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const x2 = Math.max(...rects.map((r) => r.x + r.width));
  const y2 = Math.max(...rects.map((r) => r.y + r.height));
  return { x, y, width: x2 - x, height: y2 - y };
}
