import type { AllLabels } from "../labels";
import type { Kind } from "./kinds";

let figures = 0;

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

// The drawing's own styles stay in its shadow root, and its ids with them.
// Engines lay their text out left to right, whatever the page's direction.
const graphicCSS = `
:host { display: block; direction: ltr; }
svg { display: block; max-width: 100%; height: auto; margin-inline: auto; }
canvas { display: block; width: 100%; touch-action: none; }
`;

// textOf is the words a drawing shows, once each, as its description.
export function textOf(svg: Element, max = 40): string[] {
  const seen = new Set<string>();
  for (const t of svg.querySelectorAll("text")) {
    // lines a label was wrapped into are words apart
    const lines = [...t.querySelectorAll("tspan")];
    const wrapped = new Set(lines.map((l) => l.getAttribute("y"))).size > 1;
    const words = wrapped ? lines.map((l) => l.textContent).join(" ") : t.textContent;
    const s = (words ?? "").replace(/\s+/g, " ").trim();
    // a number alone, such as an axis tick, says nothing by itself
    if (s && !/^[-+−]?[\d.,\s%]+[kMGT%]?$/.test(s)) seen.add(s);
    if (seen.size >= max) break;
  }
  return [...seen];
}

export type Figure = {
  // graphic is the drawing: a sanitized SVG, or an element the package built.
  graphic: Element;
  title?: string;
  // words describe the drawing beyond its title.
  words?: string[];
  // under is put under the drawing in the graphic's root, such as a map's tiles.
  under?: Element;
};

// figure puts a drawing in place of its code block: the drawing, named for
// assistive technology by its title and its kind and described by its
// words, and a Source switch that shows the code instead.
export function figure(pre: Element, kind: Kind, f: Figure, labels: AllLabels): HTMLElement {
  const n = ++figures;
  const out = document.createElement("figure");
  out.className = "drawn";
  out.dataset.kind = kind.name;

  const graphic = document.createElement("div");
  graphic.className = "graphic";
  const what = fill(labels[kind.is], { kind: kind.name });
  if (kind.is !== "model") {
    graphic.setAttribute("role", "img");
    graphic.setAttribute("aria-label", f.title ? `${f.title} (${what})` : what);
  }
  const root = graphic.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = graphicCSS;
  root.append(style, ...(f.under ? [f.under] : []), f.graphic);

  const words = f.words ?? (f.graphic instanceof SVGElement ? textOf(f.graphic) : []);
  const described = words.filter((w) => w !== f.title);
  if (described.length) {
    const desc = document.createElement("span");
    desc.id = `drawn-desc-${n}`;
    desc.className = "sr-only";
    desc.textContent = described.join(", ");
    graphic.setAttribute("aria-describedby", desc.id);
    out.append(desc);
  }

  const source = document.createElement("div");
  source.className = "source";
  source.id = `drawn-source-${n}`;
  source.hidden = true;

  pre.replaceWith(out);
  source.append(pre);
  out.append(graphic, source);
  sourceSwitch(out, graphic, source, labels);
  return out;
}

// sourceSwitch gives a figure a Source switch: pressed, it shows the
// source in place of what was drawn from it.
export function sourceSwitch(
  out: Element,
  shown: HTMLElement,
  source: HTMLElement,
  labels: AllLabels,
) {
  source.id ||= `drawn-source-${++figures}`;
  const tools = document.createElement("div");
  tools.className = "tools";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "view-source";
  toggle.textContent = labels.source;
  toggle.setAttribute("aria-pressed", "false");
  toggle.setAttribute("aria-controls", source.id);
  toggle.addEventListener("click", () => {
    const show = toggle.getAttribute("aria-pressed") !== "true";
    toggle.setAttribute("aria-pressed", String(show));
    source.hidden = !show;
    shown.hidden = show;
  });
  tools.append(toggle);
  out.prepend(tools);
}

// failed leaves a block that didn't draw as its code, with a line saying so.
export function failed(pre: Element, kind: Kind, labels: AllLabels): void {
  const note = document.createElement("p");
  note.className = "not-drawn";
  note.textContent = fill(labels.notDrawn, { kind: kind.name });
  pre.before(note);
}

export { fill };
