// The flow canvas, its list view and its side panel: an entry of its own,
// so an app loads the canvas (and its pan, zoom and layout code) only on
// the pages that draw one. The layout code loads on first use.
import { define } from "../base";
import { PiperunFlow } from "./flow";
import { PiperunFlowHandle } from "./handle";
import { PiperunFlowList } from "./list";
import { PiperunFlowPanel } from "./panel";
import type {
  FlowChangeEvent,
  FlowConnectEvent,
  FlowDeleteEvent,
  FlowLayoutEvent,
  FlowMoveEvent,
  FlowOpenEvent,
  FlowSelectEvent,
  FlowViewportEvent,
} from "./types";

export { labelOf } from "./flow";
export { type FlowLabels, fill, flowLabels } from "./labels";
export type { LayoutEdge, LayoutNode, LayoutOptions } from "./layout";
export type * from "./types";
export { PiperunFlow, PiperunFlowHandle, PiperunFlowList, PiperunFlowPanel };

// layout places nodes with dagre without a canvas: every node (all), or
// only those without a position, around the placed ones.
export async function layout(
  ...args: Parameters<typeof import("./layout").layout>
): Promise<ReturnType<typeof import("./layout").layout>> {
  return (await import("./layout")).layout(...args);
}

export const flowElements = {
  "piperun-flow-handle": PiperunFlowHandle,
  "piperun-flow": PiperunFlow,
  "piperun-flow-list": PiperunFlowList,
  "piperun-flow-panel": PiperunFlowPanel,
} as const;

declare global {
  interface HTMLElementEventMap {
    "piperun-flow-select": FlowSelectEvent;
    "piperun-flow-move": FlowMoveEvent;
    "piperun-flow-connect": FlowConnectEvent;
    "piperun-flow-delete": FlowDeleteEvent;
    "piperun-flow-layout": FlowLayoutEvent;
    "piperun-flow-open": FlowOpenEvent;
    "piperun-flow-viewport": FlowViewportEvent;
    "piperun-flow-change": FlowChangeEvent;
  }
  interface HTMLElementTagNameMap {
    "piperun-flow": PiperunFlow;
    "piperun-flow-handle": PiperunFlowHandle;
    "piperun-flow-list": PiperunFlowList;
    "piperun-flow-panel": PiperunFlowPanel;
  }
}

// The handle first: the canvas measures handles when it sees its nodes.
if (typeof customElements !== "undefined") {
  for (const [name, ctor] of Object.entries(flowElements)) define(name, ctor);
}
