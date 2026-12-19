import {
  type Connection,
  ConnectionMode,
  type ConnectionState,
  getBezierPath,
  getHandlePosition,
  getNodesInside,
  getViewportForBounds,
  type HandleBounds,
  type InternalNodeBase,
  infiniteExtent,
  type NodeDragItem,
  PanOnScrollMode,
  type PanZoomInstance,
  Position,
  panBy,
  pointToRendererPoint,
  type Transform,
  XYDrag,
  type XYDragInstance,
  XYHandle,
  XYPanZoom,
} from "@xyflow/system";
import { adopt, baseCSS, reflect, upgrade } from "../base";
import { handleClass, type PiperunFlowHandle } from "./handle";
import { type FlowLabels, fill, flowLabels, percent } from "./labels";
import type {
  FlowConnection,
  FlowDirection,
  FlowEdge,
  FlowNode,
  FlowPort,
  FlowPosition,
  FlowSelection,
  FlowSize,
  FlowViewport,
  PortType,
} from "./types";

const lib = "piperun";
// What a drag never starts from: the host's own fields and anything it marks.
const noDrag = "nodrag,[data-nodrag],input,textarea,select,[contenteditable]";
const nodeAttrs = [
  "data-id",
  "data-x",
  "data-y",
  "data-label",
  "data-description",
  "data-draggable",
  "data-selectable",
  "data-deletable",
  "data-connectable",
  "aria-label",
  "port",
  "type",
  "side",
  "disabled",
  "label",
];

const css = `
:host {
  display: block; position: relative; overflow: hidden; min-height: 16rem;
  background: var(--bg); color: var(--fg); --grid: 22px;
}
.viewport {
  position: absolute; inset: 0; overflow: hidden; touch-action: none; cursor: grab;
  background-image: radial-gradient(circle, var(--line) 1.4px, transparent 1.6px);
  background-size: calc(var(--grid) * var(--k, 1)) calc(var(--grid) * var(--k, 1));
  background-position: var(--gx, 0) var(--gy, 0);
}
:host([no-grid]) .viewport { background-image: none; }
.viewport[data-panning] { cursor: grabbing; }
.viewport[data-port] { cursor: crosshair; }
.viewport:focus-visible { outline-offset: -3px; box-shadow: inset 0 0 0 6px var(--ring-halo, #fff); }
.pane { position: absolute; inset: 0; transform-origin: 0 0; pointer-events: none; }
svg.edges { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; }
.edge .line { fill: none; stroke: var(--fg); stroke-width: 2.5; }
.edge.dashed .line { stroke-dasharray: 6 5; }
.edge .hit { fill: none; stroke: transparent; stroke-width: 18; pointer-events: stroke; cursor: pointer; }
.edge.selected .line { stroke: var(--accent); stroke-width: 3.5; }
.connection { fill: none; stroke: var(--fg); stroke-width: 2.5; stroke-dasharray: 4 4; }
.connection[data-valid] { stroke: var(--accent); stroke-dasharray: none; }
.marker { fill: var(--fg); }
.marker.on { fill: var(--accent); }
.labels { position: absolute; left: 0; top: 0; }
.label {
  position: absolute; left: 0; top: 0; pointer-events: auto; cursor: pointer;
  width: max-content; max-width: 14rem; padding: 0.125rem 0.375rem; background: var(--bg); color: var(--fg);
  font-size: 0.6875rem; line-height: 1rem; font-weight: 600; white-space: normal;
  overflow-wrap: anywhere; text-align: center; unicode-bidi: plaintext;
}
.label.selected { box-shadow: 0 0 0 2px var(--accent); }
::slotted([data-id]) {
  pointer-events: auto; width: max-content; max-width: 20rem; user-select: none;
  -webkit-user-select: none; cursor: default;
}
::slotted([data-selected]) { outline: 3px solid var(--accent); outline-offset: 3px; }
::slotted([data-dragging]) { cursor: grabbing; }
::slotted(:not([data-id]):not([slot])) { display: none; }
.overlay { position: absolute; inset: 0; pointer-events: none; }
.overlay ::slotted(*) { pointer-events: auto; }
.box {
  position: absolute; left: 0; top: 0; pointer-events: none;
  border: 2px dashed var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent);
}
.controls {
  position: absolute; bottom: 0.75rem; inset-inline-start: 0.75rem; display: flex;
  border: 2px solid var(--fg); background: var(--panel);
}
:host([no-controls]) .controls { display: none; }
.controls button {
  display: grid; place-items: center; min-width: var(--target, 2.75rem); min-height: var(--target, 2.75rem);
  padding: 0 0.625rem; font-size: 0.875rem; font-weight: 600; cursor: pointer;
  border-inline-end: 2px solid var(--fg); white-space: nowrap;
}
.controls button:last-child { border-inline-end: 0; }
.controls button:hover { background: var(--fg); color: var(--bg); }
.controls svg { width: 1rem; height: 1rem; }
.controls .zoom { font-variant-numeric: tabular-nums; }
.toast {
  position: absolute; top: 0.75rem; inset-inline: 0.75rem; margin-inline: auto; max-width: 36rem;
  display: flex; align-items: start; gap: 0.5rem; padding: 0.5rem 0.25rem 0.5rem 0.75rem;
  border: 2px solid var(--fg); background: var(--panel); box-shadow: 4px 4px 0 var(--fg);
  font-size: 0.875rem; line-height: 1.25rem;
}
.toast[hidden] { display: none; }
.toast p { flex: 1; padding-block: 0.375rem; }
.toast button {
  display: grid; place-items: center; width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  margin-block: -0.5rem; cursor: pointer;
}
.toast button:hover { background: var(--fg); color: var(--bg); }
.toast svg { width: 1rem; height: 1rem; }
.live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (pointer: coarse) { .controls button { min-width: 3rem; min-height: 3rem; } }
@media (forced-colors: active) {
  .edge .line, .connection { stroke: CanvasText; }
  .edge.selected .line { stroke: Highlight; }
  .marker { fill: CanvasText; }
  .marker.on { fill: Highlight; }
  ::slotted([data-selected]) { outline-color: Highlight; }
}
`;

const svgNS = "http://www.w3.org/2000/svg";
const glyph = (d: string) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const glyphs = {
  plus: glyph("M8 3v10M3 8h10"),
  minus: glyph("M3 8h10"),
  frame: glyph("M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5M5.5 5.5h5v5h-5z"),
  close: glyph("M4 4l8 8M12 4l-8 8"),
};

type Item = {
  id: string;
  el: HTMLElement;
  // Logical position: from the inline start.
  x: number;
  y: number;
  placed: boolean;
  // Placed by the layout rather than by the host.
  auto: boolean;
  // The data-x and data-y last read.
  seen: string;
  width: number;
  height: number;
  node: InternalNodeBase;
  drag: XYDragInstance;
  handles: { source: HandleBounds[]; target: HandleBounds[] };
};

type EdgeView = { g: SVGGElement; hit: SVGPathElement; line: SVGPathElement; label?: HTMLElement };

let flows = 0;

const num = (v: string | null | undefined): number => {
  if (v === null || v === undefined || v.trim() === "") return Number.NaN;
  return Number(v);
};

// <piperun-flow label="Pipeline"><div data-id="build" data-x="0" data-y="0">…</div>…</piperun-flow>:
// a canvas of nodes and the links between them. The host draws the nodes:
// each child with data-id is one, placed at data-x/data-y (logical: x from
// the inline start), named by data-label (else aria-label, else its text),
// described by data-description; data-draggable, data-selectable,
// data-deletable and data-connectable="false" turn those off for it.
// piperun-flow-handle elements inside a node are its ports. Links are the
// edges property, plain JSON. The canvas owns the view (pan, zoom, pinch,
// fit), the selection and the positions while they change; it asks the
// host for every change with an event (piperun-flow-select, -move,
// -connect, -delete, -layout, -open, -viewport), cancelable where the
// canvas has already moved something. A node without a position is placed
// by the layout, and the canvas tells the host where with -layout.
export class PiperunFlow extends HTMLElement {
  static observedAttributes = [
    "label",
    "direction",
    "wheel",
    "min-zoom",
    "max-zoom",
    "readonly",
    "start-key",
    "top-inset",
    "lang",
    "dir",
  ];

  // refuse says why a link from one port to another can't be made, if it
  // can't: the canvas refuses it while dragging and shows the reason when
  // the link is dropped there.
  refuse?: (c: FlowConnection) => string | null | undefined | false;

  readonly flowId = `piperun-flow-${++flows}`;
  readonly #root: ShadowRoot;
  readonly #viewport: HTMLDivElement;
  readonly #pane: HTMLDivElement;
  readonly #svg: SVGSVGElement;
  readonly #edgeLayer: SVGGElement;
  readonly #labelLayer: HTMLDivElement;
  readonly #connection: SVGPathElement;
  readonly #box: HTMLDivElement;
  readonly #controls: HTMLDivElement;
  readonly #toast: HTMLDivElement;
  readonly #live: HTMLDivElement;
  readonly #help: HTMLSpanElement;
  #items = new Map<string, Item>();
  #order: string[] = [];
  #lookup = new Map<string, InternalNodeBase>();
  #edges: FlowEdge[] = [];
  #edgeViews = new Map<string, EdgeView>();
  #byNode = new Map<string, FlowEdge[]>();
  #selNodes = new Set<string>();
  #selEdges = new Set<string>();
  #labels: FlowLabels = { ...flowLabels };
  #ownLabels: Partial<FlowLabels> = {};
  #transform: Transform = [0, 0, 1];
  #panZoom: PanZoomInstance | null = null;
  #mutations: MutationObserver;
  #resize: ResizeObserver | null = null;
  #frame = 0;
  #placing = false;
  #started = false;
  #multi = false;
  #zoomKey = false;
  #connecting = false;
  #fromHandle: HandleBounds | null = null;
  #marked: Element | null = null;
  #dragFrom = new Map<string, { x: number; y: number }>();
  #toastTimer = 0;
  // Ends the pointer gesture in progress (a box or a link) when the canvas
  // leaves the page mid-gesture.
  #abort: (() => void) | null = null;
  #rtl = false;
  #lastLang = "";
  #width = 0;
  // The page's direction and language live on the root element.
  #page = new MutationObserver(() => this.#schedule());

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open" });
    adopt(this.#root, [baseCSS, css]);
    const id = this.flowId;
    this.#root.innerHTML = `
      <div class="viewport" part="viewport" tabindex="0" role="group" aria-describedby="help">
        <div class="pane xyflow__viewport">
          <svg class="edges" xmlns="${svgNS}" aria-hidden="true">
            <defs>
              <marker id="${id}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="marker" d="M0 0L10 5L0 10z"/></marker>
              <marker id="${id}-arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="marker on" d="M0 0L10 5L0 10z"/></marker>
            </defs>
            <g class="edge-layer"></g>
            <path class="connection" hidden></path>
          </svg>
          <div class="labels"></div>
          <div class="nodes"><slot></slot></div>
        </div>
        <div class="box" hidden></div>
      </div>
      <div class="overlay"><slot name="overlay"></slot></div>
      <div class="controls" part="controls" role="toolbar">
        <button type="button" data-do="in">${glyphs.plus}</button>
        <button type="button" data-do="out">${glyphs.minus}</button>
        <button type="button" data-do="fit"></button>
        <button type="button" data-do="selection" hidden>${glyphs.frame}</button>
        <button type="button" data-do="reset" class="zoom"></button>
      </div>
      <div class="toast" part="toast" role="status" hidden><p></p><button type="button" data-do="dismiss">${glyphs.close}</button></div>
      <div class="live" aria-live="polite"></div>
      <span id="help" hidden></span>`;
    const q = <T extends Element>(s: string) => this.#root.querySelector(s) as T;
    this.#viewport = q(".viewport");
    this.#pane = q(".pane");
    this.#svg = q("svg.edges");
    this.#edgeLayer = q(".edge-layer");
    this.#labelLayer = q(".labels");
    this.#connection = q(".connection");
    this.#box = q(".box");
    this.#controls = q(".controls");
    this.#toast = q(".toast");
    this.#live = q(".live");
    this.#help = q("#help");
    this.#mutations = new MutationObserver((records) => {
      // The handles write their own contract attributes; those aren't changes.
      const own = (r: MutationRecord) =>
        (r.target as Element).localName === "piperun-flow-handle" &&
        !!r.attributeName?.startsWith("data-");
      if (records.some((r) => !own(r))) this.#schedule();
    });
    this.#wire();
  }

  // --- properties ---------------------------------------------------------

  get edges(): FlowEdge[] {
    return this.#edges.map((e) => ({ ...e }));
  }

  set edges(value: FlowEdge[] | null | undefined) {
    this.#edges = Array.isArray(value) ? value.map((e) => ({ ...e })) : [];
    const ids = new Set(this.#edges.map((e) => e.id));
    for (const id of this.#selEdges) if (!ids.has(id)) this.#selEdges.delete(id);
    this.#index();
    this.#schedule();
  }

  get nodes(): FlowNode[] {
    return this.#order.flatMap((id) => {
      const item = this.#items.get(id);
      return item ? [this.#public(item)] : [];
    });
  }

  get selection(): FlowSelection {
    return { nodes: [...this.#selNodes], edges: [...this.#selEdges] };
  }

  // Setting the selection shows it; only the reader's own picks send
  // piperun-flow-select.
  set selection(value: Partial<FlowSelection> | null | undefined) {
    this.#select(value?.nodes ?? [], value?.edges ?? [], false);
  }

  get labels(): FlowLabels {
    return { ...this.#labels };
  }

  set labels(value: Partial<FlowLabels> | null | undefined) {
    this.#ownLabels = { ...(value ?? {}) };
    this.#labels = { ...flowLabels, ...this.#ownLabels };
    this.#texts();
    this.#changed();
  }

  get viewport(): FlowViewport {
    const [x, y, zoom] = this.#transform;
    return { x, y, zoom };
  }

  get direction(): FlowDirection {
    return this.getAttribute("direction") === "column" ? "column" : "row";
  }
  set direction(v: FlowDirection | null) {
    reflect(this, "direction", v);
  }

  get readOnly(): boolean {
    return this.hasAttribute("readonly");
  }

  // --- lifecycle ------------------------------------------------------------

  connectedCallback(): void {
    upgrade(this, ["edges", "selection", "labels", "refuse", "direction"]);
    this.#rtl = getComputedStyle(this).direction === "rtl";
    this.#resize ??=
      typeof ResizeObserver === "function"
        ? new ResizeObserver((entries) => {
            if (entries.some((e) => e.target === this.#viewport)) this.#resized();
            if (entries.some((e) => e.target !== this.#viewport)) this.#schedule();
            else if (!this.#started) this.#schedule();
          })
        : null;
    this.#resize?.observe(this.#viewport);
    this.#mutations.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: nodeAttrs,
      characterData: false,
    });
    this.#page.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dir", "lang"],
    });
    this.#panZoom ??= XYPanZoom({
      domNode: this.#viewport,
      minZoom: this.#minZoom(),
      maxZoom: this.#maxZoom(),
      translateExtent: infiniteExtent,
      viewport: { x: 0, y: 0, zoom: 1 },
      onDraggingChange: (on) => this.#viewport.toggleAttribute("data-panning", on),
      onPanZoomEnd: () => this.#emit("piperun-flow-viewport", this.viewport),
    });
    this.#updatePanZoom();
    this.#texts();
    this.#scan();
    this.#schedule();
  }

  disconnectedCallback(): void {
    // A gesture in progress keeps listeners on the window or the document
    // until its mouseup: send one, which the canvas, now out of the page,
    // ignores.
    const dragged = [...this.#items.values()].filter((i) => i.el.hasAttribute("data-dragging"));
    for (const i of dragged) i.el.removeAttribute("data-dragging");
    const busy =
      this.#abort !== null || dragged.length > 0 || this.#viewport.hasAttribute("data-panning");
    this.#abort?.();
    this.#abort = null;
    if (busy) document.dispatchEvent(new MouseEvent("mouseup", { view: window }));
    this.#viewport.removeAttribute("data-panning");
    clearTimeout(this.#toastTimer);
    this.#toast.hidden = true;
    this.#mutations.disconnect();
    this.#page.disconnect();
    this.#resize?.disconnect();
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#panZoom?.destroy();
    this.#panZoom = null;
    for (const item of this.#items.values()) item.drag.destroy();
    this.#items.clear();
    this.#lookup.clear();
    this.#order = [];
  }

  attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    if (!this.isConnected || old === value) return;
    if (name === "label") this.#texts();
    if (name === "min-zoom" || name === "max-zoom")
      this.#panZoom?.setScaleExtent([this.#minZoom(), this.#maxZoom()]);
    if (name === "wheel") this.#updatePanZoom();
    if (name === "start-key" || name === "top-inset") this.#started = false;
    if (name === "direction")
      for (const h of this.querySelectorAll<PiperunFlowHandle>("piperun-flow-handle")) h.sync();
    if (name === "lang") this.#texts();
    if (name === "readonly") {
      for (const item of this.#items.values()) this.#flags(item);
      this.#updatePanZoom();
    }
    this.#schedule();
  }

  // --- view -----------------------------------------------------------------

  // Pan and zoom animate for 200 ms, or not at all for a reader who asks
  // for reduced motion.
  zoomIn(): Promise<boolean> {
    return this.#panZoom?.scaleBy(1.2, { duration: motion(200) }) ?? Promise.resolve(false);
  }

  zoomOut(): Promise<boolean> {
    return this.#panZoom?.scaleBy(1 / 1.2, { duration: motion(200) }) ?? Promise.resolve(false);
  }

  zoomTo(zoom: number): Promise<boolean> {
    return this.#panZoom?.scaleTo(zoom, { duration: motion(200) }) ?? Promise.resolve(false);
  }

  setViewport(v: FlowViewport, options: { duration?: number } = {}): Promise<boolean> {
    return (
      this.#panZoom?.setViewport(v, { duration: motion(options.duration ?? 0) }) ??
      Promise.resolve(false)
    );
  }

  // fitView shows the given nodes (all unless named) as large as fits,
  // between minZoom (the canvas's min-zoom unless set) and maxZoom (1
  // unless set), below the top inset.
  fitView(
    options: {
      nodes?: string[];
      padding?: number;
      minZoom?: number;
      maxZoom?: number;
      duration?: number;
    } = {},
  ): Promise<boolean> {
    const items = (options.nodes ?? this.#order)
      .map((id) => this.#items.get(id))
      .filter((i): i is Item => !!i?.placed);
    const b = this.#bounds(items);
    const { width, height, top } = this.#size();
    if (!b || !width || !height || !this.#panZoom) return Promise.resolve(false);
    const max = Math.min(options.maxZoom ?? 1, this.#maxZoom());
    const v = getViewportForBounds(
      b,
      width,
      height,
      Math.min(max, Math.max(this.#minZoom(), options.minZoom ?? 0)),
      max,
      `${Math.round((options.padding ?? 0.1) * 100)}%`,
    );
    return this.#panZoom.setViewport(
      { ...v, y: v.y + top },
      { duration: motion(options.duration ?? 200) },
    );
  }

  // startView is the first view of a flow: the whole of it at up to 100%
  // when it fits at 85% (60% on a narrow screen) or more, else at that zoom
  // from its start, with the rest a pan away.
  startView(): void {
    const items = this.#order
      .map((id) => this.#items.get(id))
      .filter((i): i is Item => !!i?.placed);
    const b = this.#bounds(items);
    const { width, height, top } = this.#size();
    if (!b || !width || !height || !this.#panZoom) return;
    const pad = 28;
    const fitZoom = Math.min(
      (width - 2 * pad) / (b.width || 1),
      (height - 2 * pad) / (b.height || 1),
    );
    const zoom = Math.min(
      this.#maxZoom(),
      Math.max(this.#minZoom(), Math.min(1, Math.max(width < 600 ? 0.6 : 0.85, fitZoom))),
    );
    const fits = b.width * zoom <= width - 2 * pad;
    const x = fits
      ? (width - b.width * zoom) / 2 - b.x * zoom
      : this.#rtl
        ? width - pad - (b.x + b.width) * zoom
        : pad - b.x * zoom;
    // Too tall: the first node level with the middle, without leaving a
    // gap above or below the flow.
    const first = items[0];
    const tall = b.height * zoom > height - 2 * pad;
    const y =
      tall && first
        ? Math.min(
            pad - b.y * zoom,
            Math.max(
              height - pad - (b.y + b.height) * zoom,
              height / 2 - (first.y + first.height / 2) * zoom,
            ),
          )
        : (height - b.height * zoom) / 2 - b.y * zoom;
    void this.#panZoom.setViewport({ x, y: y + top, zoom });
    this.#started = true;
  }

  // reveal pans a node into view, keeping the zoom, when it isn't. Given a
  // zoom, it centres the node at that zoom whether it was in view or not.
  reveal(id: string, options: { zoom?: number } = {}): void {
    const item = this.#items.get(id);
    if (!item?.placed || !this.#panZoom) return;
    const [tx, ty, zoom] = this.#transform;
    const { width, height, top: inset } = this.#size();
    const p = item.node.internals.positionAbsolute;
    const k =
      options.zoom === undefined
        ? zoom
        : Math.min(this.#maxZoom(), Math.max(this.#minZoom(), options.zoom));
    const left = p.x * k + tx;
    const top = p.y * k + ty;
    const m = 24;
    if (
      options.zoom === undefined &&
      left >= m &&
      top >= inset + m &&
      left + item.width * k <= width - m &&
      top + item.height * k <= inset + height - m
    )
      return;
    void this.#panZoom.setViewport(
      {
        x: width / 2 - (p.x + item.width / 2) * k,
        y: inset + height / 2 - (p.y + item.height / 2) * k,
        zoom: k,
      },
      { duration: motion(200) },
    );
  }

  // --- edits the host is asked for -------------------------------------------

  // select changes the selection as the reader would, sending piperun-flow-select.
  select(selection: Partial<FlowSelection>): void {
    this.#select(selection.nodes ?? [], selection.edges ?? [], true);
  }

  // moveBy moves nodes by a logical distance and sends piperun-flow-move;
  // false when the host cancelled it and they went back.
  moveBy(ids: string[], dx: number, dy: number): boolean {
    if (this.readOnly) return false;
    const items = ids
      .map((id) => this.#items.get(id))
      .filter((i): i is Item => !!i?.placed && i.node.draggable !== false);
    if (items.length === 0) return false;
    const from = new Map(items.map((i) => [i.id, { x: i.x, y: i.y }]));
    for (const i of items) this.#put(i, i.x + dx, i.y + dy);
    this.#drawEdges(new Set(from.keys()));
    return this.#moved(items, from);
  }

  // connect asks the host for a link, sending piperun-flow-connect; it
  // returns why not instead when the link is refused.
  connect(c: FlowConnection): string | null {
    const why = this.#refusal(c);
    if (why !== undefined) return why;
    this.#emit("piperun-flow-connect", { ...c });
    return null;
  }

  // deleteSelection asks the host to delete what is selected (or what is
  // given) and can be, sending piperun-flow-delete; the host removes it.
  deleteSelection(selection: FlowSelection = this.selection): boolean {
    if (this.readOnly) return false;
    const nodes = selection.nodes.filter((id) => {
      const item = this.#items.get(id);
      return item && item.node.deletable !== false;
    });
    const edges = selection.edges.filter((id) => {
      const e = this.#edges.find((x) => x.id === id);
      return e && e.deletable !== false;
    });
    if (nodes.length === 0 && edges.length === 0) return false;
    return this.#emit("piperun-flow-delete", { nodes, edges }, true);
  }

  // open sends piperun-flow-open for a node: a double click, or Enter.
  open(id: string): void {
    if (this.#items.has(id)) this.#emit("piperun-flow-open", { id });
  }

  // layout places the nodes with dagre (every node with all, else only the
  // unplaced ones) and sends piperun-flow-layout with the new positions.
  async layout(options: { all?: boolean } = {}): Promise<FlowPosition[]> {
    const { layout } = await import("./layout");
    const items = this.#order.map((id) => this.#items.get(id)).filter((i): i is Item => !!i);
    const placed = layout(
      items.map((i) => ({
        id: i.id,
        width: i.width,
        height: i.height,
        ...(i.placed && !options.all ? { x: i.x, y: i.y } : {}),
      })),
      this.#edges,
      { direction: this.direction, all: !!options.all },
    );
    const from = new Map(items.map((i) => [i.id, { x: i.x, y: i.y, placed: i.placed }]));
    for (const p of placed) {
      const item = this.#items.get(p.id);
      if (!item) continue;
      if (!item.placed) item.auto = true;
      item.placed = true;
      this.#put(item, p.x, p.y);
    }
    this.#drawEdges();
    if (placed.length > 0) {
      const ok = this.#emit("piperun-flow-layout", { nodes: placed, all: !!options.all }, true);
      if (!ok && options.all) {
        for (const p of placed) {
          const item = this.#items.get(p.id);
          const was = from.get(p.id);
          if (item && was?.placed) this.#put(item, was.x, was.y);
        }
        this.#drawEdges();
        return [];
      }
    }
    return placed;
  }

  // --- internals --------------------------------------------------------------

  // resized keeps the inline start where it was when the canvas changes
  // width: in a right-to-left page that start is the right edge.
  #resized(): void {
    const width = this.#viewport.clientWidth;
    const was = this.#width;
    this.#width = width;
    if (!this.#rtl || !this.#started || !was || !width || was === width || !this.#panZoom) return;
    const [x, y, zoom] = this.#transform;
    void this.#panZoom.setViewport({ x: x + width - was, y, zoom });
  }

  #minZoom(): number {
    const v = num(this.getAttribute("min-zoom"));
    return Number.isFinite(v) && v > 0 ? v : 0.2;
  }

  #maxZoom(): number {
    const v = num(this.getAttribute("max-zoom"));
    return Number.isFinite(v) && v > 0 ? v : 2;
  }

  // size is the part of the canvas a view fits into: below the top inset,
  // which a host keeps clear for a toolbar it lays over the canvas.
  #size(): { width: number; height: number; top: number } {
    const inset = num(this.getAttribute("top-inset"));
    const h = this.#viewport.clientHeight;
    const top = Number.isFinite(inset) && inset > 0 ? Math.min(inset, h / 2) : 0;
    return { width: this.#viewport.clientWidth, height: h - top, top };
  }

  #lang(): string {
    return this.closest("[lang]")?.getAttribute("lang") ?? document.documentElement.lang ?? "en";
  }

  #emit<T>(type: string, detail: T, cancelable = false): boolean {
    // A gesture that ends after the canvas left the page changes nothing.
    if (!this.isConnected) return !cancelable;
    return this.dispatchEvent(
      new CustomEvent<T>(type, { detail, bubbles: true, composed: true, cancelable }),
    );
  }

  #schedule(): void {
    if (this.#frame || !this.isConnected) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.#refresh();
    });
  }

  #refresh(): void {
    if (!this.isConnected) return;
    const rtl = getComputedStyle(this).direction === "rtl";
    const flipped = rtl !== this.#rtl;
    if (flipped) {
      this.#rtl = rtl;
      for (const h of this.querySelectorAll<PiperunFlowHandle>("piperun-flow-handle")) h.sync();
      // Mirror the view too, so what was in sight stays in sight.
      if (this.#started && this.#panZoom) {
        const [x, y, zoom] = this.#transform;
        void this.#panZoom.setViewport({ x: this.#size().width - x, y, zoom });
      }
    }
    if (flipped || this.#lang() !== this.#lastLang) {
      this.#lastLang = this.#lang();
      this.#texts();
    }
    this.#scan();
    this.#measure();
    for (const item of this.#items.values()) this.#put(item, item.x, item.y);
    this.#drawEdges();
    this.#paintSelection();
    this.#changed();
    const unplaced = [...this.#items.values()].some((i) => !i.placed);
    if (unplaced && !this.#placing) {
      this.#placing = true;
      void this.layout().finally(() => {
        this.#placing = false;
        if ([...this.#items.values()].some((i) => !i.placed)) this.#schedule();
        else this.#start();
      });
    } else if (!unplaced) this.#start();
  }

  #start(): void {
    if (this.#started || this.#items.size === 0) return;
    const { width, height } = this.#size();
    if (width && height) this.startView();
  }

  // changed tells the list and the host that the canvas drew again: its
  // nodes, their sizes, the links, the words or a selection set from code
  // may have changed. The detail has every node's size.
  #changed(): void {
    const nodes: FlowSize[] = this.#order.flatMap((id) => {
      const item = this.#items.get(id);
      return item ? [{ id, width: item.width, height: item.height }] : [];
    });
    this.#emit("piperun-flow-change", { nodes });
  }

  #index(): void {
    this.#byNode.clear();
    for (const e of this.#edges) {
      for (const id of new Set([e.source, e.target]))
        this.#byNode.set(id, [...(this.#byNode.get(id) ?? []), e]);
    }
  }

  #scan(): void {
    const seen: string[] = [];
    for (const el of this.children) {
      if (!(el instanceof HTMLElement) || el.slot) continue;
      const id = el.dataset.id;
      if (!id || seen.includes(id)) continue;
      seen.push(id);
      let item = this.#items.get(id);
      if (item && item.el !== el) {
        item.drag.destroy();
        this.#resize?.unobserve(item.el);
        item = undefined;
      }
      if (!item) item = this.#adopt(id, el);
      this.#read(item);
    }
    const keep = new Set(seen);
    for (const [id, item] of this.#items) {
      if (keep.has(id)) continue;
      item.drag.destroy();
      this.#resize?.unobserve(item.el);
      this.#items.delete(id);
      this.#lookup.delete(id);
      this.#selNodes.delete(id);
    }
    this.#order = seen;
  }

  #adopt(id: string, el: HTMLElement): Item {
    const node: InternalNodeBase = {
      id,
      position: { x: 0, y: 0 },
      data: {},
      measured: { width: 0, height: 0 },
      internals: {
        positionAbsolute: { x: 0, y: 0 },
        z: 0,
        userNode: { id, position: { x: 0, y: 0 }, data: {} },
        handleBounds: { source: [], target: [] },
        isParent: false,
      },
    };
    const drag = XYDrag({
      getStoreItems: () => this.#store(),
      onNodeMouseDown: (nodeId) => this.#press(nodeId),
      onDragStart: (_e, items) => {
        this.#dragFrom = new Map();
        for (const id of items.keys()) {
          const it = this.#items.get(id);
          if (it) {
            this.#dragFrom.set(id, { x: it.x, y: it.y });
            it.el.toggleAttribute("data-dragging", true);
          }
        }
      },
    });
    drag.update({ domNode: el, nodeId: id, isSelectable: true, noDragClassName: noDrag });
    const item: Item = {
      id,
      el,
      x: 0,
      y: 0,
      placed: false,
      auto: false,
      seen: "",
      width: 0,
      height: 0,
      node,
      drag,
      handles: { source: [], target: [] },
    };
    this.#items.set(id, item);
    this.#lookup.set(id, node);
    el.style.position = "absolute";
    el.style.left = "0";
    el.style.top = "0";
    el.style.visibility = "hidden";
    this.#resize?.observe(el);
    return item;
  }

  #read(item: Item): void {
    const x = num(item.el.dataset.x);
    const y = num(item.el.dataset.y);
    // A position the host wrote is taken once; after that the node stays
    // where the reader put it until the host writes another.
    const seen = `${x},${y}`;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      if (seen !== item.seen && !item.el.hasAttribute("data-dragging")) {
        item.x = x;
        item.y = y;
      }
      item.placed = true;
      item.auto = false;
    } else if (!item.auto) item.placed = false;
    item.seen = seen;
    this.#flags(item);
  }

  #flags(item: Item): void {
    const off = (name: string) => item.el.getAttribute(`data-${name}`) === "false";
    item.node.draggable = !this.readOnly && !off("draggable");
    item.node.selectable = !off("selectable");
    item.node.deletable = !this.readOnly && !off("deletable");
    item.node.connectable = !this.readOnly && !off("connectable");
  }

  #measure(): void {
    const k = this.#transform[2] || 1;
    for (const item of this.#items.values()) {
      item.width = item.el.offsetWidth;
      item.height = item.el.offsetHeight;
      item.node.measured = { width: item.width, height: item.height };
      const box = item.el.getBoundingClientRect();
      const handles: Item["handles"] = { source: [], target: [] };
      for (const h of item.el.querySelectorAll<PiperunFlowHandle>("piperun-flow-handle")) {
        if (typeof h.sync === "function") h.sync();
        const r = h.getBoundingClientRect();
        handles[h.type].push({
          id: h.port,
          type: h.type,
          nodeId: item.id,
          position: (h.dataset.handlepos as Position) ?? Position.Right,
          x: (r.left - box.left) / k,
          y: (r.top - box.top) / k,
          width: r.width / k,
          height: r.height / k,
        });
      }
      item.handles = handles;
      item.node.internals.handleBounds = handles;
    }
  }

  // put places a node at a logical position.
  #put(item: Item, x: number, y: number): void {
    item.x = x;
    item.y = y;
    const px = this.#rtl ? -(x + item.width) : x;
    item.node.position = { x: px, y };
    item.node.internals.positionAbsolute = { x: px, y };
    item.node.internals.userNode = { id: item.id, position: { x: px, y }, data: {} };
    item.el.style.translate = `${px}px ${y}px`;
    item.el.style.visibility = item.placed ? "" : "hidden";
  }

  #bounds(items: Item[]): { x: number; y: number; width: number; height: number } | null {
    if (items.length === 0) return null;
    let x = Number.POSITIVE_INFINITY;
    let y = Number.POSITIVE_INFINITY;
    let x2 = Number.NEGATIVE_INFINITY;
    let y2 = Number.NEGATIVE_INFINITY;
    for (const i of items) {
      const p = i.node.internals.positionAbsolute;
      x = Math.min(x, p.x);
      y = Math.min(y, p.y);
      x2 = Math.max(x2, p.x + i.width);
      y2 = Math.max(y2, p.y + i.height);
    }
    return { x, y, width: x2 - x, height: y2 - y };
  }

  #public(item: Item): FlowNode {
    const el = item.el;
    const ports: FlowPort[] = [];
    for (const h of el.querySelectorAll<PiperunFlowHandle>("piperun-flow-handle")) {
      const port = h.getAttribute("port");
      ports.push({
        id: port,
        type: h.getAttribute("type") === "target" ? "target" : "source",
        label: h.getAttribute("label") ?? port ?? "",
        connectable: !h.hasAttribute("disabled") && item.node.connectable !== false,
      });
    }
    return {
      id: item.id,
      label: labelOf(el),
      description: el.dataset.description ?? "",
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      placed: item.placed,
      ports,
      draggable: item.node.draggable !== false,
      selectable: item.node.selectable !== false,
      deletable: item.node.deletable !== false,
      connectable: item.node.connectable !== false,
    };
  }

  #texts(): void {
    const l = this.#labels;
    this.#viewport.setAttribute("aria-label", this.getAttribute("label") ?? l.canvas);
    this.#help.textContent = l.canvasHelp;
    this.#controls.setAttribute("aria-label", l.controls);
    // A button that shows a word is named by it, and the longer words are
    // its title; one that shows a glyph is named by aria-label.
    const set = (what: string, name: string, text?: string) => {
      const b = this.#controls.querySelector(`[data-do="${what}"]`);
      if (!b) return;
      if (text === undefined) b.setAttribute("aria-label", name);
      else {
        b.removeAttribute("aria-label");
        b.textContent = text;
      }
      b.setAttribute("title", name);
    };
    set("in", l.zoomIn);
    set("out", l.zoomOut);
    set("fit", l.fitLabel, l.fit);
    set("selection", l.fitSelection);
    this.#toast.querySelector("button")?.setAttribute("aria-label", l.close);
    this.#zoomText();
  }

  #zoomText(): void {
    const b = this.#controls.querySelector('[data-do="reset"]');
    if (!b) return;
    const text = percent(this.#transform[2], this.#lang());
    const name = fill(this.#labels.zoomReset, { zoom: text });
    if (b.textContent !== text) b.textContent = text;
    if (b.getAttribute("aria-label") !== name) b.setAttribute("aria-label", name);
  }

  #updatePanZoom(): void {
    const wheel = this.getAttribute("wheel") ?? "pan";
    this.#panZoom?.update({
      noWheelClassName: "nowheel",
      noPanClassName: "nopan",
      preventScrolling: wheel !== "page",
      panOnScroll: wheel === "pan",
      panOnDrag: true,
      panOnScrollMode: PanOnScrollMode.Free,
      panOnScrollSpeed: 0.5,
      userSelectionActive: false,
      zoomOnPinch: true,
      zoomOnScroll: wheel === "zoom",
      zoomOnDoubleClick: false,
      zoomActivationKeyPressed: this.#zoomKey,
      lib,
      onTransformChange: (t) => this.#transformed(t),
      connectionInProgress: this.#connecting,
      paneDragThreshold: 1,
    });
  }

  #transformed(t: Transform): void {
    this.#transform = t;
    const [x, y, k] = t;
    this.#pane.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    this.#viewport.style.setProperty("--k", String(k));
    this.#viewport.style.setProperty("--gx", `${x}px`);
    this.#viewport.style.setProperty("--gy", `${y}px`);
    this.#zoomText();
  }

  #store() {
    return {
      nodes: [...this.#lookup.values()].map((n) => n.internals.userNode),
      nodeLookup: this.#lookup,
      edges: [],
      nodeExtent: infiniteExtent,
      snapGrid: [1, 1] as [number, number],
      snapToGrid: false,
      nodeOrigin: [0, 0] as [number, number],
      multiSelectionActive: this.#multi,
      domNode: this.#viewport,
      transform: this.#transform,
      autoPanOnNodeDrag: true,
      nodesDraggable: !this.readOnly,
      selectNodesOnDrag: true,
      nodeDragThreshold: 1,
      panBy: (delta: { x: number; y: number }) => this.#panBy(delta),
      unselectNodesAndEdges: () => this.#select([], [], true),
      updateNodePositions: (
        items: Map<string, NodeDragItem | InternalNodeBase>,
        dragging?: boolean,
      ) => this.#dragged(items, dragging),
      autoPanSpeed: 15,
    };
  }

  #panBy(delta: { x: number; y: number }): Promise<boolean> {
    const { width, height } = this.#size();
    return panBy({
      delta,
      panZoom: this.#panZoom,
      transform: this.#transform,
      translateExtent: infiniteExtent,
      width,
      height,
    });
  }

  #dragged(moved: Map<string, NodeDragItem | InternalNodeBase>, dragging = false): void {
    if (!this.isConnected) return;
    const ids = new Set<string>();
    for (const [id, d] of moved) {
      const item = this.#items.get(id);
      if (!item) continue;
      const px = d.internals.positionAbsolute.x;
      const y = d.internals.positionAbsolute.y;
      this.#put(item, this.#rtl ? -(px + item.width) : px, y);
      ids.add(id);
    }
    this.#drawEdges(ids);
    if (dragging) return;
    const items = [...ids].map((id) => this.#items.get(id)).filter((i): i is Item => !!i);
    for (const i of items) i.el.removeAttribute("data-dragging");
    const from = this.#dragFrom;
    this.#dragFrom = new Map();
    const changed = items.some((i) => {
      const f = from.get(i.id);
      return !f || Math.abs(f.x - i.x) >= 0.5 || Math.abs(f.y - i.y) >= 0.5;
    });
    if (changed) this.#moved(items, from);
  }

  // moved tells the host where nodes went, and puts them back if it says no.
  #moved(items: Item[], from: Map<string, { x: number; y: number }>): boolean {
    const nodes = items.map((i) => ({ id: i.id, x: Math.round(i.x), y: Math.round(i.y) }));
    const ok = this.#emit("piperun-flow-move", { nodes }, true);
    if (!ok) {
      for (const i of items) {
        const f = from.get(i.id);
        if (f) this.#put(i, f.x, f.y);
      }
      this.#drawEdges(new Set(items.map((i) => i.id)));
      return false;
    }
    const [first] = nodes;
    if (first)
      this.#say(
        nodes.length === 1
          ? fill(this.#labels.moved, {
              name: labelOf(items[0]?.el),
              x: first.x,
              y: first.y,
            })
          : fill(this.#labels.movedMany, { count: nodes.length }),
      );
    return true;
  }

  #say(text: string): void {
    this.#live.textContent = "";
    requestAnimationFrame(() => {
      this.#live.textContent = text;
    });
  }

  #show(why: string): void {
    const p = this.#toast.querySelector("p");
    if (p) p.textContent = why;
    this.#toast.hidden = false;
    clearTimeout(this.#toastTimer);
    this.#toastTimer = window.setTimeout(() => {
      this.#toast.hidden = true;
    }, 7000);
  }

  #press(id: string): void {
    if (this.#multi) {
      if (!this.#selNodes.has(id)) this.#select([...this.#selNodes, id], [...this.#selEdges], true);
    } else if (!this.#selNodes.has(id)) this.#select([id], [], true);
  }

  #select(nodes: string[], edges: string[], emit: boolean): void {
    const n = nodes.filter((id) => this.#items.get(id)?.node.selectable !== false);
    const e = edges.filter((id) => this.#edges.some((x) => x.id === id && x.selectable !== false));
    const same =
      n.length === this.#selNodes.size &&
      e.length === this.#selEdges.size &&
      n.every((id) => this.#selNodes.has(id)) &&
      e.every((id) => this.#selEdges.has(id));
    this.#selNodes = new Set(n);
    this.#selEdges = new Set(e);
    this.#paintSelection();
    if (same) return;
    if (emit) this.#emit("piperun-flow-select", this.selection);
    else this.#changed();
  }

  #paintSelection(): void {
    for (const item of this.#items.values()) {
      const on = this.#selNodes.has(item.id);
      item.node.selected = on;
      if (item.el.hasAttribute("data-selected") !== on)
        item.el.toggleAttribute("data-selected", on);
    }
    for (const [id, v] of this.#edgeViews) {
      const on = this.#selEdges.has(id);
      v.g.classList.toggle("selected", on);
      v.label?.classList.toggle("selected", on);
      v.line.setAttribute("marker-end", `url(#${this.flowId}-arrow${on ? "-on" : ""})`);
    }
    const sel = this.#controls.querySelector<HTMLElement>('[data-do="selection"]');
    if (sel) sel.hidden = this.#selNodes.size === 0;
  }

  // side is the physical side a node's links leave (source) or arrive (target) by.
  #side(type: PortType): Position {
    if (this.direction === "column") return type === "source" ? Position.Bottom : Position.Top;
    const end = this.#rtl ? Position.Left : Position.Right;
    const start = this.#rtl ? Position.Right : Position.Left;
    return type === "source" ? end : start;
  }

  #end(item: Item, type: PortType, port: string | null | undefined) {
    const list = item.handles[type];
    const h = port ? list.find((x) => x.id === port) : (list.find((x) => x.id === null) ?? list[0]);
    if (h) {
      const p = getHandlePosition(item.node, h, h.position);
      return { ...p, position: h.position };
    }
    const position = this.#side(type);
    const { x, y } = item.node.internals.positionAbsolute;
    const w = item.width;
    const hgt = item.height;
    const at =
      position === Position.Left
        ? { x, y: y + hgt / 2 }
        : position === Position.Right
          ? { x: x + w, y: y + hgt / 2 }
          : position === Position.Top
            ? { x: x + w / 2, y }
            : { x: x + w / 2, y: y + hgt };
    return { ...at, position };
  }

  #drawEdges(only?: Set<string>): void {
    const edges = only
      ? [...new Set([...only].flatMap((id) => this.#byNode.get(id) ?? []))]
      : this.#edges;
    if (!only) {
      const ids = new Set(this.#edges.map((e) => e.id));
      for (const [id, v] of this.#edgeViews) {
        if (ids.has(id)) continue;
        v.g.remove();
        v.label?.remove();
        this.#edgeViews.delete(id);
      }
    }
    for (const e of edges) {
      const s = this.#items.get(e.source);
      const t = this.#items.get(e.target);
      let v = this.#edgeViews.get(e.id);
      if (!v) {
        const g = document.createElementNS(svgNS, "g");
        g.classList.add("edge");
        g.dataset.edge = e.id;
        const hit = document.createElementNS(svgNS, "path");
        hit.classList.add("hit");
        const line = document.createElementNS(svgNS, "path");
        line.classList.add("line");
        line.setAttribute("marker-end", `url(#${this.flowId}-arrow)`);
        g.append(hit, line);
        this.#edgeLayer.append(g);
        v = { g, hit, line };
        this.#edgeViews.set(e.id, v);
      }
      v.g.classList.toggle("dashed", e.look === "dashed");
      if (e.label) {
        if (!v.label) {
          v.label = document.createElement("div");
          v.label.className = "label";
          v.label.dataset.edge = e.id;
          this.#labelLayer.append(v.label);
        }
        if (v.label.textContent !== e.label) v.label.textContent = e.label;
      } else if (v.label) {
        v.label.remove();
        v.label = undefined;
      }
      const shown = !!(s?.placed && t?.placed);
      v.g.toggleAttribute("hidden", !shown);
      if (v.label) v.label.hidden = !shown;
      if (!shown || !s || !t) continue;
      const a = this.#end(s, "source", e.sourcePort);
      const b = this.#end(t, "target", e.targetPort);
      const [d, lx, ly] = getBezierPath({
        sourceX: a.x,
        sourceY: a.y,
        sourcePosition: a.position,
        targetX: b.x,
        targetY: b.y,
        targetPosition: b.position,
      });
      v.hit.setAttribute("d", d);
      v.line.setAttribute("d", d);
      if (v.label) v.label.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`;
    }
    this.#paintSelection();
  }

  #refusal(c: FlowConnection): string | undefined {
    const s = this.#items.get(c.source);
    const t = this.#items.get(c.target);
    if (!s || !t || this.readOnly) return "";
    if (s.node.connectable === false || t.node.connectable === false) return "";
    const why = this.refuse?.({ ...c });
    return why ? why : undefined;
  }

  #nodeOf(path: EventTarget[]): Item | undefined {
    for (const t of path) {
      if (t instanceof HTMLElement && t.parentElement === this && t.dataset.id)
        return this.#items.get(t.dataset.id);
    }
    return undefined;
  }

  #wire(): void {
    const vp = this.#viewport;
    const nodes = this.#root.querySelector(".nodes") as HTMLElement;
    const modifiers = (e: MouseEvent | TouchEvent | KeyboardEvent) => {
      this.#multi = e.shiftKey || e.ctrlKey || e.metaKey;
    };

    // Presses on nodes: a handle starts a link, a field keeps the canvas still.
    const press = (e: MouseEvent | TouchEvent) => {
      modifiers(e);
      const target = e.target as Element | null;
      const handle = target?.closest?.(`.${handleClass}`) as PiperunFlowHandle | null;
      if (handle) {
        e.stopPropagation();
        if ("button" in e && e.button !== 0) return;
        e.preventDefault();
        this.#link(e, handle);
        return;
      }
      if (target?.closest?.(noDrag.replace(/^nodrag/, ".nodrag"))) e.stopPropagation();
    };
    nodes.addEventListener("mousedown", press);
    nodes.addEventListener("touchstart", press, { passive: false });

    // A press on the canvas near a port starts a link from it: each port
    // answers in a square of 44 px on a touch screen (24 px with a mouse)
    // at any zoom, reaching out from its node, while a node's card always
    // answers for itself, so ports never cover their neighbours.
    const reach = (e: MouseEvent | TouchEvent) => {
      if (this.readOnly || this.#nodeOf(e.composedPath())) return;
      if ("button" in e && (e.button !== 0 || e.shiftKey)) return;
      if ("touches" in e && e.touches.length !== 1) return;
      const p = "touches" in e ? e.touches[0] : e;
      const handle = p && this.#portNear(p.clientX, p.clientY, "touches" in e);
      if (!handle) return;
      // The canvas's own pan listens on the same element: it mustn't start.
      e.stopImmediatePropagation();
      e.preventDefault();
      this.#link(e, handle);
    };
    vp.addEventListener("mousedown", reach, { capture: true });
    vp.addEventListener("touchstart", reach, { capture: true, passive: false });
    // The pointer shows where a press would start a link, once a frame.
    let hover = 0;
    let at = { x: 0, y: 0, card: false };
    vp.addEventListener("mousemove", (e) => {
      if (e.buttons) return;
      at = { x: e.clientX, y: e.clientY, card: !!this.#nodeOf(e.composedPath()) };
      if (hover) return;
      hover = requestAnimationFrame(() => {
        hover = 0;
        const near = !this.readOnly && !at.card && !!this.#portNear(at.x, at.y, false);
        vp.toggleAttribute("data-port", near);
      });
    });

    // Shift and a drag on the empty canvas draws a box that selects.
    vp.addEventListener(
      "mousedown",
      (e) => {
        modifiers(e);
        if (!e.shiftKey || e.button !== 0 || this.#nodeOf(e.composedPath())) return;
        if (e.composedPath().some((t) => t instanceof Element && t.hasAttribute("data-edge")))
          return;
        e.stopPropagation();
        e.preventDefault();
        this.#boxSelect(e);
      },
      { capture: true },
    );

    vp.addEventListener("click", (e) => {
      const path = e.composedPath();
      const edge = path.find((t) => t instanceof Element && t.hasAttribute("data-edge")) as
        | Element
        | undefined;
      const multi = e.shiftKey || e.ctrlKey || e.metaKey;
      if (edge) {
        const id = edge.getAttribute("data-edge") ?? "";
        if (multi) {
          const next = new Set(this.#selEdges);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          this.#select([...this.#selNodes], [...next], true);
        } else this.#select([], [id], true);
        return;
      }
      const item = this.#nodeOf(path);
      if (item) {
        if (multi) {
          const next = new Set(this.#selNodes);
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          this.#select([...next], [...this.#selEdges], true);
        } else this.#select([item.id], [], true);
        const focused = path[0] instanceof Element && path[0].closest(focusableSelector);
        if (!focused) vp.focus({ preventScroll: true });
        return;
      }
      if (path[0] === vp || path[0] === this.#pane || path[0] === this.#svg) {
        if (!multi) this.#select([], [], true);
        vp.focus({ preventScroll: true });
      }
    });

    vp.addEventListener("dblclick", (e) => {
      const item = this.#nodeOf(e.composedPath());
      if (item) this.open(item.id);
    });

    vp.addEventListener("keydown", (e) => this.#key(e));

    // Control or Command held turns the wheel to zoom where it scrolls the page.
    const zoomKey = (e: KeyboardEvent) => {
      const on = e.ctrlKey || e.metaKey;
      if (on !== this.#zoomKey) {
        this.#zoomKey = on;
        if (this.getAttribute("wheel") === "page") this.#updatePanZoom();
      }
    };
    this.addEventListener("keydown", zoomKey);
    this.addEventListener("keyup", zoomKey);
    vp.addEventListener("mouseleave", () => {
      if (this.#zoomKey) {
        this.#zoomKey = false;
        if (this.getAttribute("wheel") === "page") this.#updatePanZoom();
      }
    });

    this.#controls.addEventListener("click", (e) => {
      const b = (e.target as Element).closest("[data-do]");
      switch (b?.getAttribute("data-do")) {
        case "in":
          void this.zoomIn();
          break;
        case "out":
          void this.zoomOut();
          break;
        case "fit":
          void this.fitView();
          break;
        case "selection":
          void this.fitView({ nodes: [...this.#selNodes], padding: 0.4, maxZoom: 1.25 });
          break;
        case "reset":
          void this.zoomTo(1);
          break;
      }
    });
    this.#toast.addEventListener("click", (e) => {
      if ((e.target as Element).closest('[data-do="dismiss"]')) this.#toast.hidden = true;
    });
  }

  #key(e: KeyboardEvent): void {
    if (e.composedPath()[0] !== this.#viewport) return;
    const k = e.key;
    const step = e.shiftKey ? 20 : 5;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const dir = arrows[k];
    if (dir) {
      e.preventDefault();
      const ids = [...this.#selNodes];
      if (ids.length > 0 && !this.readOnly) {
        const dx = dir[0] * step * (this.#rtl ? -1 : 1);
        this.moveBy(ids, dx, dir[1] * step);
      } else void this.#panBy({ x: -dir[0] * 40, y: -dir[1] * 40 });
      return;
    }
    if ((k === "a" || k === "A") && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.#select([...this.#order], [], true);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (k) {
      case "+":
      case "=":
        e.preventDefault();
        void this.zoomIn();
        return;
      case "-":
        e.preventDefault();
        void this.zoomOut();
        return;
      case "0":
        e.preventDefault();
        void this.zoomTo(1);
        return;
      case "Escape":
        if (this.#selNodes.size + this.#selEdges.size === 0) return;
        e.preventDefault();
        this.#select([], [], true);
        return;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        this.deleteSelection();
        return;
      case "Enter": {
        const [only, ...rest] = this.#selNodes;
        if (only && rest.length === 0) {
          e.preventDefault();
          this.open(only);
        }
        return;
      }
    }
  }

  #boxSelect(start: MouseEvent): void {
    const vb = this.#viewport.getBoundingClientRect();
    const x0 = start.clientX - vb.left;
    const y0 = start.clientY - vb.top;
    const keep = { nodes: [...this.#selNodes], edges: [...this.#selEdges] };
    const box = this.#box;
    let rect = { x: x0, y: y0, width: 0, height: 0 };
    const draw = (e: MouseEvent) => {
      const x1 = e.clientX - vb.left;
      const y1 = e.clientY - vb.top;
      rect = {
        x: Math.min(x0, x1),
        y: Math.min(y0, y1),
        width: Math.abs(x1 - x0),
        height: Math.abs(y1 - y0),
      };
      box.hidden = false;
      box.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      const inside = getNodesInside(this.#lookup, rect, this.#transform, true, true).map(
        (n) => n.id,
      );
      this.#select([...new Set([...keep.nodes, ...inside])], keep.edges, false);
    };
    const stopBox = () => {
      box.hidden = true;
      window.removeEventListener("mousemove", draw);
      window.removeEventListener("mouseup", end);
      if (this.#abort === stopBox) this.#abort = null;
    };
    const end = (e: MouseEvent) => {
      draw(e);
      stopBox();
      // The click that ends the box isn't a click on the canvas.
      const stop = (c: Event) => {
        c.stopPropagation();
      };
      this.#viewport.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => this.#viewport.removeEventListener("click", stop, { capture: true }), 0);
      this.#emit("piperun-flow-select", this.selection);
    };
    this.#abort?.();
    this.#abort = stopBox;
    window.addEventListener("mousemove", draw);
    window.addEventListener("mouseup", end);
  }

  // pressSize is how wide a port answers on screen: 44 px for a finger,
  // 24 px for a mouse.
  #pressSize(touch: boolean): number {
    return touch || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches)
      ? 44
      : 24;
  }

  // portNear is the port whose press square holds a point on screen, the
  // nearest when several do. The square spans the port along its node's
  // edge and reaches out from the node.
  #portNear(x: number, y: number, touch: boolean): PiperunFlowHandle | null {
    const size = this.#pressSize(touch);
    let best: PiperunFlowHandle | null = null;
    let far = Number.POSITIVE_INFINITY;
    for (const h of this.querySelectorAll<PiperunFlowHandle>(`.${handleClass}.connectable`)) {
      const item = h.dataset.nodeid ? this.#items.get(h.dataset.nodeid) : undefined;
      if (!item?.placed || item.node.connectable === false) continue;
      const r = h.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const side = h.dataset.handlepos;
      const across = side === "left" || side === "right" ? y - cy : x - cx;
      const out =
        side === "left"
          ? r.right - x
          : side === "right"
            ? x - r.left
            : side === "top"
              ? r.bottom - y
              : y - r.top;
      if (Math.abs(across) > size / 2 || out < 0 || out > size) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < far) {
        far = d;
        best = h;
      }
    }
    return best;
  }

  #link(e: MouseEvent | TouchEvent, handle: PiperunFlowHandle): void {
    if (this.readOnly || handle.hasAttribute("disabled")) return;
    const nodeId = handle.dataset.nodeid;
    if (!nodeId) return;
    const item = this.#items.get(nodeId);
    if (!item || item.node.connectable === false) return;
    this.#measure();
    const type = handle.type;
    this.#fromHandle =
      item.handles[type].find((h) => h.id === handle.port) ?? item.handles[type][0] ?? null;
    // The link's listeners are on the handle's document (or shadow root)
    // until a mouseup or touchend there. Ending it early mutes its callbacks,
    // so the mouseup the canvas then sends makes no link.
    const doc = handle.getRootNode();
    let muted = false;
    const abort = () => {
      muted = true;
      handle.removeAttribute("data-linking");
      if (this.#abort === abort) this.#abort = null;
      if (doc !== document) doc.dispatchEvent(new MouseEvent("mouseup", { view: window }));
    };
    const done = () => {
      handle.removeAttribute("data-linking");
      if (this.#abort === abort) this.#abort = null;
    };
    this.#abort?.();
    this.#abort = abort;
    const toConnection = (c: Connection): FlowConnection => ({
      source: c.source,
      target: c.target,
      sourcePort: c.sourceHandle ?? null,
      targetPort: c.targetHandle ?? null,
    });
    // The link code finds its document from the press's target and reads only
    // where the press was, so a press near the port starts from the port.
    const touches = "touches" in e ? e.touches : null;
    const start: MouseEvent | TouchEvent = touches
      ? ({ target: handle, touches } as unknown as TouchEvent)
      : new MouseEvent("mousedown", {
          clientX: (e as MouseEvent).clientX,
          clientY: (e as MouseEvent).clientY,
        });
    if (!touches) Object.defineProperty(start, "target", { value: handle });
    // A drop lands on the nearest port within half a press square on screen.
    const radius = Math.max(24, this.#pressSize(!!touches) / 2 / (this.#transform[2] || 1));
    XYHandle.onPointerDown(start, {
      autoPanOnConnect: true,
      connectionMode: ConnectionMode.Strict,
      connectionRadius: radius,
      domNode: this.#viewport,
      handleId: handle.port,
      nodeId,
      isTarget: type === "target",
      nodeLookup: this.#lookup,
      lib,
      flowId: this.flowId,
      panBy: (d) => this.#panBy(d),
      updateConnection: (c) => this.#drawConnection(c),
      cancelConnection: () => {
        this.#drawConnection(null);
        done();
      },
      onConnectStart: () => {
        handle.toggleAttribute("data-linking", true);
        this.#connecting = true;
        this.#updatePanZoom();
      },
      onConnect: (c) => {
        if (muted) return;
        const why = this.connect(toConnection(c));
        if (why) this.#show(why);
      },
      onConnectEnd: (_e, state) => {
        if (muted) return;
        if (state.isValid !== false || !state.fromNode || !state.toNode) return;
        const from = state.fromHandle;
        const to = state.toHandle;
        const c: FlowConnection =
          from?.type === "target"
            ? {
                source: state.toNode.id,
                target: state.fromNode.id,
                sourcePort: to?.id ?? null,
                targetPort: from?.id ?? null,
              }
            : {
                source: state.fromNode.id,
                target: state.toNode.id,
                sourcePort: from?.id ?? null,
                targetPort: to?.id ?? null,
              };
        const why = this.#refusal(c);
        if (why) this.#show(why);
      },
      isValidConnection: (c) => {
        if (!("source" in c) || !c.source || !c.target) return false;
        return this.#refusal(toConnection(c as Connection)) === undefined;
      },
      getTransform: () => this.#transform,
      getFromHandle: () => this.#fromHandle,
      dragThreshold: 1,
      handleDomNode: handle,
    });
  }

  #drawConnection(c: ConnectionState | null): void {
    if (this.#marked) {
      this.#marked.removeAttribute("data-state");
      this.#marked = null;
    }
    if (!c?.inProgress) {
      this.#connection.setAttribute("hidden", "");
      if (this.#connecting) {
        this.#connecting = false;
        this.#fromHandle = null;
        this.#updatePanZoom();
      }
      return;
    }
    const to = pointToRendererPoint(c.to, this.#transform);
    const [d] = getBezierPath({
      sourceX: c.from.x,
      sourceY: c.from.y,
      sourcePosition: c.fromPosition,
      targetX: to.x,
      targetY: to.y,
      targetPosition: c.toPosition,
    });
    this.#connection.setAttribute("d", d);
    this.#connection.removeAttribute("hidden");
    this.#connection.toggleAttribute("data-valid", c.isValid === true);
    if (c.toHandle) {
      const el = this.querySelector(
        `.${handleClass}[data-id="${CSS.escape(`${this.flowId}-${c.toHandle.nodeId}-${c.toHandle.id}-${c.toHandle.type}`)}"]`,
      );
      if (el && c.isValid !== null) {
        el.setAttribute("data-state", c.isValid ? "valid" : "invalid");
        this.#marked = el;
      }
    }
  }
}

// motion is how long a pan or zoom animates: none for a reader who asks
// for reduced motion.
function motion(ms: number): number {
  if (ms <= 0 || typeof matchMedia !== "function") return Math.max(0, ms);
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
}

const focusableSelector =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable]';

// labelOf is what a node is called: data-label, else aria-label, else its text.
export function labelOf(el: Element | undefined): string {
  if (!el) return "";
  const named = el.getAttribute("data-label") ?? el.getAttribute("aria-label");
  if (named) return named;
  return (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
}
