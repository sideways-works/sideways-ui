import type { Theme } from "../theme";

// What an engine draws: the SVG, and what its text alternative says.
export type Drawn = {
  svg: string;
  // title is the drawing's own title or description, when it has one.
  title?: string;
};

export type Draw = (source: string, theme: Theme, key: string) => Promise<Drawn>;

// The engines that need no page, each loaded only for a block of its kind;
// each runs in a worker of its own, and on the page in tests.
export const engines: Record<string, () => Promise<{ draw: Draw }>> = {
  wavedrom: () => import("./wavedrom"),
  vega: () => import("./vega"),
  "vega-lite": () => import("./vega"),
  nomnoml: () => import("./nomnoml"),
};

// family is a font stack's first face, unquoted, for engines that take one name.
export const family = (stack: string) =>
  (stack.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "") || "sans-serif";

export async function drawWith(key: string, source: string, theme: Theme): Promise<Drawn> {
  const load = engines[key];
  if (!load) throw new Error(`no engine draws ${key}`);
  return (await load()).draw(source, theme, key);
}
