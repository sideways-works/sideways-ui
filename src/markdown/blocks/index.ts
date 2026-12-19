import type { AllLabels } from "../labels";
import type { Drawn } from "./engines/index";
import { type Figure, failed, figure } from "./figure";
import { type Kind, kind, kindOf } from "./kinds";
import { drawInWorker, drawTime } from "./run";
import type { Theme } from "./theme";

// HostRenderer draws a fenced block the app knows how to draw, such as
// Graphviz with the app's own engine or a diagram its server renders. It
// returns SVG, which is sanitized like any engine's.
export type HostRenderer = (
  source: string,
  o: { theme: Theme; language: string },
) => Promise<string | Drawn>;

export type BlockOptions = {
  labels: AllLabels;
  theme: Theme;
  renderers?: Record<string, HostRenderer>;
  // tiles is a map tile URL template with {z}, {x} and {y}, served by the
  // app; without it maps draw their shapes on a plain ground.
  tiles?: string;
};

type PageDraw = (source: string, theme: Theme, o: BlockOptions) => Promise<Drawn | Figure>;

const page: Record<string, () => Promise<{ draw: PageDraw }>> = {
  mermaid: () => import("./page/mermaid"),
  plantuml: () => import("./page/plantuml"),
  abc: () => import("./page/abc"),
  bpmn: () => import("./page/bpmn"),
  geojson: () => import("./page/map"),
  topojson: () => import("./page/map"),
  stl: () => import("./page/stl"),
};

const within = <T>(p: Promise<T>, ms: number) =>
  Promise.race([
    p,
    new Promise<never>((_, fail) => setTimeout(() => fail(new Error("too long")), ms)),
  ]);

async function drawn(d: Drawn | Figure): Promise<Figure> {
  if ("graphic" in d) return d;
  const { sanitizeSVG } = await import("./sanitize");
  const svg = sanitizeSVG(d.svg);
  if (!svg) throw new Error("the engine drew nothing");
  const own = svg.querySelector(":scope > title")?.textContent?.trim();
  return { graphic: svg, title: d.title || own || undefined };
}

async function drawOne(key: string, k: Kind, source: string, o: BlockOptions): Promise<Figure> {
  const host = o.renderers?.[key];
  if (host) {
    const out = await within(host(source, { theme: o.theme, language: key }), drawTime);
    return drawn(typeof out === "string" ? { svg: out } : out);
  }
  if (k.where === "worker") return drawn(await drawInWorker(key, source, o.theme));
  const load = page[key];
  if (!load) throw new Error(`nothing draws ${key}`);
  // a page engine can't be stopped, but the document stops waiting for it
  return drawn(await within((async () => (await load()).draw(source, o.theme, o))(), drawTime));
}

const languageOf = (code: Element) =>
  [...code.classList].find((c) => c.startsWith("language-"))?.slice("language-".length);

// drawBlocks draws each fenced block of a drawn kind in place, loading each
// kind's engine only when a block of it is there. A block too large, or
// one that doesn't draw, stays as its code with a line saying so.
export async function drawBlocks(root: ParentNode, o: BlockOptions): Promise<void> {
  const hosted = (l: string) => !!o.renderers && Object.hasOwn(o.renderers, l);
  for (const code of [...root.querySelectorAll("pre > code[class*='language-']")]) {
    const lang = languageOf(code);
    const key = lang && kindOf(lang, hosted);
    const pre = code.parentElement;
    if (!key || !pre) continue;
    const k = kind(key);
    const source = code.textContent ?? "";
    if (new TextEncoder().encode(source).length > k.limit) {
      failed(pre, k, o.labels);
      continue;
    }
    try {
      figure(pre, k, await drawOne(key, k, source, o), o.labels);
    } catch (err) {
      console.warn(`piperun-markdown: a ${k.name} block stays as its code`, err);
      failed(pre, k, o.labels);
    }
  }
}
