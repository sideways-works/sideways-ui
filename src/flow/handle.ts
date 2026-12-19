import { adopt } from "../base";
import type { PortType } from "./types";

// The classes and attributes the canvas's connection code looks for on a
// handle; written by the handle onto itself, never by the host.
export const handleClass = "piperun-flow__handle";

const css = `
:host {
  position: absolute; z-index: 1; box-sizing: border-box;
  width: 0.75rem; height: 0.75rem;
  border: 3px solid var(--fg); background: var(--bg);
  cursor: crosshair; touch-action: none;
}
/* The press area: --target across on screen at any zoom (--k is the
   canvas's zoom), reaching out from the node and along its edge but not
   into it, so a small node still has a middle to press and drag. */
:host { --target: 1.5rem; }
@media (pointer: coarse) { :host { --target: 2.75rem; } }
:host::before {
  content: ""; position: absolute;
  --along: calc(-1 * max(0.5rem, var(--target) / 2 / var(--k, 1) - 0.1875rem));
  --out: calc(-1 * max(0.5rem, var(--target) / var(--k, 1) - 0.375rem));
  inset: var(--along);
}
:host([data-side="start"])::before { inset-inline-start: var(--out); inset-inline-end: 0; }
:host([data-side="end"])::before { inset-inline-end: var(--out); inset-inline-start: 0; }
:host([data-side="top"])::before { top: var(--out); bottom: 0; }
:host([data-side="bottom"])::before { bottom: var(--out); top: 0; }
:host([data-side="start"]) { inset-inline-start: -0.4375rem; top: 50%; translate: 0 -50%; }
:host([data-side="end"]) { inset-inline-end: -0.4375rem; top: 50%; translate: 0 -50%; }
:host([data-side="top"]) { top: -0.4375rem; left: 50%; translate: -50% 0; }
:host([data-side="bottom"]) { bottom: -0.4375rem; left: 50%; translate: -50% 0; }
:host([disabled]) { cursor: default; border-color: var(--muted); }
:host([data-state="valid"]) { background: var(--accent); border-color: var(--fg); }
:host([data-state="invalid"]) { background: var(--fail); }
@media (forced-colors: active) {
  :host { border-color: CanvasText; background: Canvas; }
  :host([data-state="valid"]) { background: Highlight; }
}
`;

// <piperun-flow-handle type="source" port="ok" label="On success">: a port
// of the node it sits in, where links start (source) or end (target). It
// sits on the node's edge by side (start, end, top or bottom; a source
// defaults to the end of a row flow or the bottom of a column flow, a
// target to the other end), placed against its nearest positioned
// ancestor, so a host can put one beside a row of its card. disabled keeps
// links from starting or ending on it.
export class PiperunFlowHandle extends HTMLElement {
  static observedAttributes = ["type", "port", "side", "disabled"];

  constructor() {
    super();
    adopt(this.attachShadow({ mode: "open" }), [css]);
  }

  get type(): PortType {
    return this.getAttribute("type") === "target" ? "target" : "source";
  }

  get port(): string | null {
    return this.getAttribute("port");
  }

  connectedCallback(): void {
    this.sync();
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.sync();
  }

  // sync writes the connection contract: the classes the canvas's code
  // matches, the node and the flow, and the physical side it sits on.
  sync(): void {
    // The handle carries a data-id of its own (the contract's), so the node
    // is the nearest one above it whose parent is the flow.
    let node = this.parentElement;
    while (node && node.parentElement?.localName !== "piperun-flow") node = node.parentElement;
    const flow = node?.parentElement;
    const column = flow?.getAttribute("direction") === "column";
    const type = this.type;
    const side =
      this.getAttribute("side") ??
      (column ? (type === "source" ? "bottom" : "top") : type === "source" ? "end" : "start");
    const rtl = getComputedStyle(this).direction === "rtl";
    const physical =
      side === "start"
        ? rtl
          ? "right"
          : "left"
        : side === "end"
          ? rtl
            ? "left"
            : "right"
          : side;
    const on = !this.hasAttribute("disabled");
    for (const [name, want] of [
      [handleClass, true],
      ["source", type === "source"],
      ["target", type === "target"],
      ["nodrag", true],
      ["nopan", true],
      ["connectable", on],
      ["connectableend", on],
    ] as const) {
      this.classList.toggle(name, want);
    }
    this.dataset.side = side;
    this.dataset.handlepos = physical;
    this.dataset.handleid = this.port ?? "";
    if (this.port === null) this.removeAttribute("data-handleid");
    const nodeId = node?.dataset.id;
    const flowId = (flow as { flowId?: string } | null | undefined)?.flowId;
    if (nodeId && flowId) {
      this.dataset.nodeid = nodeId;
      this.dataset.id = `${flowId}-${nodeId}-${this.port}-${type}`;
    }
    this.setAttribute("aria-hidden", "true");
  }
}
