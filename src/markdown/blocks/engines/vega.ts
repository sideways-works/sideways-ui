import { parse, type Spec, View } from "vega";
import { expressionInterpreter } from "vega-interpreter";
import { compile, type TopLevelSpec } from "vega-lite";
import type { Theme } from "../theme";
import type { Drawn } from "./index";

const refused = () => Promise.reject(new Error("a chart loads nothing from outside"));

// A loader that loads nothing: data, images and links all stay inside the spec.
const loader = { load: refused, sanitize: refused, http: refused, file: refused };

// The theme as a Vega config, which Vega-Lite reads too.
const config = (t: Theme) => ({
  background: "transparent",
  font: t.font,
  title: { color: t.fg, subtitleColor: t.muted },
  style: { "guide-label": { fill: t.muted }, "guide-title": { fill: t.fg } },
  axis: {
    domainColor: t.fg,
    tickColor: t.fg,
    gridColor: t.line,
    labelColor: t.muted,
    titleColor: t.fg,
  },
  legend: { labelColor: t.muted, titleColor: t.fg },
  view: { stroke: t.line },
  range: { category: t.palette },
  mark: { color: t.accent },
  arc: { fill: t.accent },
  area: { fill: t.accent },
  line: { stroke: t.accent },
  rect: { fill: t.accent },
  symbol: { fill: t.accent, stroke: t.accent },
  text: { fill: t.fg },
});

const words = (v: unknown): string | undefined => {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.join(" ");
  if (v && typeof v === "object" && "text" in v) return words(v.text);
  return undefined;
};

// draw renders a Vega or Vega-Lite spec to SVG with the theme as its base
// config (the spec's own config wins), its expressions interpreted rather
// than compiled to code, and no outside data.
export async function draw(source: string, t: Theme, key: string): Promise<Drawn> {
  const spec = JSON.parse(source);
  if (!spec || typeof spec !== "object") throw new Error("a spec is an object");
  if (spec.usermeta) delete spec.usermeta;
  const vega: Spec =
    key === "vega-lite" ? compile(spec as TopLevelSpec, { config: config(t) as never }).spec : spec;
  const view = new View(
    parse(vega, key === "vega-lite" ? undefined : (config(t) as never), { ast: true }),
    {
      renderer: "none",
      expr: expressionInterpreter,
      loader: loader as never,
    },
  );
  try {
    const svg = await view.toSVG();
    return { svg, title: words(spec.description) ?? words(spec.title) };
  } finally {
    view.finalize();
  }
}
