// The words the flow elements show and say, in English unless the host
// hands its own through the labels property. {name} and the like are
// filled in where they are used.
export const flowLabels = {
  canvas: "Flow",
  canvasHelp:
    "Drag to pan; pinch, or hold Control and turn the wheel, to zoom. With the canvas focused, arrow keys move the selected nodes, Delete removes them and Escape clears the selection.",
  controls: "Zoom",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Fit",
  // The Fit button's title: its name is the word it shows, fit.
  fitLabel: "Show the whole flow",
  fitSelection: "Show the selection",
  zoomReset: "{zoom}, back to 100%",
  moved: "{name} moved to {x}, {y}",
  movedMany: "{count} nodes moved",
  close: "Close",
  list: "Nodes and links",
  listHelp:
    "Arrow keys move through the nodes and select them; Right opens a node's links. Space adds to the selection, Enter opens, Delete removes. Alt and the arrow keys move the selected nodes. L links the node to another: choose it and press Enter.",
  linkTo: "to {target}",
  linkPort: "{port}",
  linkInput: "into {port}",
  linking: "Linking from {name}. Choose a node and press Enter, or press Escape to stop.",
  linkChoose: "{name} has several inputs. Choose one and press Enter.",
  linked: "Linked {source} to {target}",
  linkStopped: "Stopped linking",
  empty: "Nothing here yet",
};

export type FlowLabels = typeof flowLabels;

// fill puts values into a label's {placeholders}.
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) =>
    key in values ? String(values[key]) : all,
  );
}

// percent formats a zoom in the page's language: 100% in English, 100 % in
// German and French.
export function percent(zoom: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang || undefined, { style: "percent" }).format(
      Math.round(zoom * 100) / 100,
    );
  } catch {
    return `${Math.round(zoom * 100)}%`;
  }
}
