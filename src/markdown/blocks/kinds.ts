// The fenced block languages drawn rather than shown as code, and how
// each is drawn: in the engine worker (a string engine that needs no
// page), on the page, or only by a renderer the app gives.
export type Where = "worker" | "page" | "host";

export type Kind = {
  // name is the kind's own name, as the reader knows it.
  name: string;
  where: Where;
  // what the drawing is, for its text alternative: a diagram, a chart, a
  // map, a model or music.
  is: "diagram" | "chart" | "map" | "model" | "music";
  // limit is the largest source, in bytes, the renderer draws.
  limit: number;
};

const KiB = 1024;

const kinds: Record<string, Kind> = {
  mermaid: { name: "Mermaid", where: "page", is: "diagram", limit: 64 * KiB },
  plantuml: { name: "PlantUML", where: "page", is: "diagram", limit: 64 * KiB },
  wavedrom: { name: "WaveDrom", where: "worker", is: "diagram", limit: 64 * KiB },
  vega: { name: "Vega", where: "worker", is: "chart", limit: 256 * KiB },
  "vega-lite": { name: "Vega-Lite", where: "worker", is: "chart", limit: 256 * KiB },
  nomnoml: { name: "Nomnoml", where: "worker", is: "diagram", limit: 64 * KiB },
  abc: { name: "ABC", where: "page", is: "music", limit: 64 * KiB },
  bpmn: { name: "BPMN", where: "page", is: "diagram", limit: 1024 * KiB },
  geojson: { name: "GeoJSON", where: "page", is: "map", limit: 1024 * KiB },
  topojson: { name: "TopoJSON", where: "page", is: "map", limit: 1024 * KiB },
  stl: { name: "STL", where: "page", is: "model", limit: 2048 * KiB },
  graphviz: { name: "Graphviz", where: "host", is: "diagram", limit: 64 * KiB },
  d2: { name: "D2", where: "host", is: "diagram", limit: 64 * KiB },
};

const aliases: Record<string, string> = {
  puml: "plantuml",
  uml: "plantuml",
  vegalite: "vega-lite",
  dot: "graphviz",
  gv: "graphviz",
};

// kindOf is the drawn kind a fence's language names, if any. A kind drawn
// only by the app's renderer counts only when the app gives one.
export function kindOf(lang: string, hosted: (key: string) => boolean): string | undefined {
  const l = lang.toLowerCase();
  const key = aliases[l] ?? l;
  if (hosted(l)) return l;
  if (hosted(key)) return key;
  const k = kinds[key];
  return k && k.where !== "host" ? key : undefined;
}

export function kind(key: string): Kind {
  return kinds[key] ?? { name: key, where: "host", is: "diagram", limit: 64 * KiB };
}

// drawnLanguages are the languages the package draws itself, which the
// highlighter leaves alone: their source shows plain behind the drawing.
export const drawnLanguages = new Set(
  [...Object.keys(kinds), ...Object.keys(aliases)].filter(
    (l) => kinds[aliases[l] ?? l]?.where !== "host",
  ),
);
