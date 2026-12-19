// The plain data the flow elements take and send. Every event's detail is
// one of these, so it survives JSON.stringify and structuredClone.

// row runs from the start of the line to its end (left to right, or right
// to left in a right-to-left page); column runs from top to bottom.
export type FlowDirection = "row" | "column";

export type PortType = "source" | "target";

// HandleSide is the edge of its node a handle sits on.
export type HandleSide = "start" | "end" | "top" | "bottom";

// A position is logical: x counts from the inline start of the canvas, so
// a right-to-left page draws the same flow mirrored.
export type FlowPosition = { id: string; x: number; y: number };

// A node's size as drawn, in the canvas's own units (unscaled by the zoom).
export type FlowSize = { id: string; width: number; height: number };

export type FlowPort = {
  // null for a node's unnamed port.
  id: string | null;
  type: PortType;
  label: string;
  connectable: boolean;
};

export type FlowNode = {
  id: string;
  label: string;
  description: string;
  x: number;
  y: number;
  width: number;
  height: number;
  // false until the host gives the node a position or the layout places it.
  placed: boolean;
  ports: FlowPort[];
  draggable: boolean;
  selectable: boolean;
  deletable: boolean;
  connectable: boolean;
};

export type FlowEdge = {
  id: string;
  source: string;
  target: string;
  sourcePort?: string | null;
  targetPort?: string | null;
  label?: string;
  look?: "solid" | "dashed";
  selectable?: boolean;
  deletable?: boolean;
};

export type FlowSelection = { nodes: string[]; edges: string[] };

export type FlowConnection = {
  source: string;
  target: string;
  sourcePort: string | null;
  targetPort: string | null;
};

export type FlowViewport = { x: number; y: number; zoom: number };

export type FlowSelectEvent = CustomEvent<FlowSelection>;
export type FlowMoveEvent = CustomEvent<{ nodes: FlowPosition[] }>;
export type FlowConnectEvent = CustomEvent<FlowConnection>;
export type FlowDeleteEvent = CustomEvent<FlowSelection>;
export type FlowLayoutEvent = CustomEvent<{ nodes: FlowPosition[]; all: boolean }>;
export type FlowOpenEvent = CustomEvent<{ id: string }>;
export type FlowViewportEvent = CustomEvent<FlowViewport>;
export type FlowChangeEvent = CustomEvent<{ nodes: FlowSize[] }>;
