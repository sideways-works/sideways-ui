// Every drawn block kind, in each theme and direction: npm run showcase,
// then open markdown.html.
import "./fonts";
import "../../src/index";
import type { MarkdownRenderer, MarkdownTheme } from "../../src/index";
import sample from "./markdown.md?raw";

const doc = document.querySelector("piperun-markdown");
const switches = document.querySelector<HTMLFormElement>(".switches");
const root = document.documentElement;

// A grid drawn as a tile for every z/x/y, standing in for the app's tiles.
const grid = (ink: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="none" stroke="${ink}" stroke-opacity="0.3"/></svg>`)}#{z}/{x}/{y}`;

switches?.addEventListener("change", () => {
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
  if (doc) doc.tiles = view.get("tiles") ? grid("#888") : "";
});

let asked = 0;
const graphviz = new Worker(new URL("./graphviz-worker.ts", import.meta.url), { type: "module" });
const dot: MarkdownRenderer = (source: string, { theme }: { theme: MarkdownTheme }) =>
  new Promise((ok, fail) => {
    const id = ++asked;
    const answer = (e: MessageEvent<{ id: number; svg?: string; error?: string }>) => {
      if (e.data.id !== id) return;
      graphviz.removeEventListener("message", answer);
      if (e.data.svg) ok(e.data.svg);
      else fail(new Error(e.data.error));
    };
    graphviz.addEventListener("message", answer);
    graphviz.postMessage({
      id,
      source,
      ink: theme.fg,
      font: theme.font.split(",")[0]?.replace(/"/g, ""),
    });
  });

if (doc) {
  doc.renderers = { graphviz: dot };
  doc.context = {
    forge: { kind: "github", url: "https://example.com" },
    repository: "acme/tools",
    ref: "main",
    items: { keys: ["API"], url: "#item-{key}-{number}" },
    wiki: "#wiki/",
  };
  doc.snippets = async (link) => ({
    text: Array.from(
      { length: link.end - link.start + 1 },
      (_, i) => `// line ${link.start + i} of ${link.path}`,
    ).join("\n"),
  });
  doc.source = sample;
}
