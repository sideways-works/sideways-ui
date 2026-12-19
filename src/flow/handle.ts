import { adopt, reflect, upgrade } from "../base";
import type { HandleSide, PortType } from "./types";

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
:host([data-side="start"]) { inset-inline-start: -0.4375rem; top: 50%; translate: 0 -50%; }
:host([data-side="end"]) { inset-inline-end: -0.4375rem; top: 50%; translate: 0 -50%; }
:host([data-side="top"]) { top: -0.4375rem; left: 50%; translate: -50% 0; }
:host([data-side="bottom"]) { bottom: -0.4375rem; left: 50%; translate: -50% 0; }
:host([disabled]) { cursor: default; border-color: var(--muted); }
:host([data-linking]), :host([data-state="valid"]) { background: var(--accent); border-color: var(--fg); }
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
    upgrade(this, ["type", "port", "side"]);
  }

  get type(): PortType {
    return this.getAttribute("type") === "target" ? "target" : "source";
  }
  set type(v: PortType | null) {
    reflect(this, "type", v);
  }

  get port(): string | null {
    return this.getAttribute("port");
  }
  set port(v: string | null) {
    reflect(this, "port", v);
  }

  // side is the side asked for; null leaves it to the flow's direction.
  get side(): HandleSide | null {
    return this.getAttribute("side") as HandleSide | null;
  }
  set side(v: HandleSide | null) {
    reflect(this, "side", v);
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
