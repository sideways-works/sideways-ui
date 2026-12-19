import * as plantuml from "@plantuml/core";
import { type Drawn, family } from "../engines/index";
import type { Theme } from "../theme";

type Engine = {
  renderToString(
    lines: string[],
    ok: (svg: string) => void,
    err: (message: string) => void,
    options?: { dark?: boolean; maxSvgSize?: number },
  ): void;
};

// PlantUML's build draws with the page's document, so it runs on the page,
// not in a worker. It asks the page for its standard library, themes,
// icons and local files; every such request fails.
const g = globalThis as Record<string, unknown>;
g.PLANTUML_STDLIB_LOADER = (_url: string, _ok: () => void, err: (m: string) => void) => {
  err("a diagram includes nothing from outside");
  return true;
};
g.PLANTUML_FILE_LOADER = (_p: string, _f: unknown, _ok: unknown, err: (m: string) => void) =>
  err("a diagram includes nothing from outside");

// What makes PlantUML read a file or a URL: includes, imports, JSON
// loading, images and themes from a folder. A diagram that asks for any of
// them isn't drawn, however it builds the name.
const reaching = /^\s*!(?:include\w*|import)\b|%load_json|<img\s*:|^\s*!theme\s+\S+\s+from\b/im;

// draw renders a PlantUML diagram with its own light or dark look, on a
// clear ground in the page's face. Diagrams that use Graphviz's layout get
// PlantUML's own port of it.
export async function draw(source: string, t: Theme): Promise<Drawn> {
  if (reaching.test(source)) throw new Error("a diagram includes nothing from outside");
  const e = plantuml as unknown as Engine;
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((l) => /^\s*@start\w+/i.test(l));
  if (start < 0) {
    lines.unshift("@startuml");
    lines.push("@enduml");
  }
  const at = Math.max(start, 0) + 1;
  lines.splice(
    at,
    0,
    "skinparam backgroundColor transparent",
    `skinparam defaultFontName ${family(t.font)}`,
  );
  const title = lines.map((l) => /^\s*title\s+(.+)$/i.exec(l)?.[1]).find(Boolean);
  const svg = await new Promise<string>((ok, err) =>
    e.renderToString(lines, ok, (m) => err(new Error(m)), { dark: t.dark }),
  );
  return { svg, title };
}
