import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Element, ElementContent, Nodes, Root } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";

export type Example = {
  n: number;
  section: string;
  extension: string;
  markdown: string;
  html: string;
};

const fence = "`".repeat(32);

// examples reads cmark-gfm's spec.txt: each example's markdown and the HTML
// it must give, with → standing for a tab.
export function examples(): Example[] {
  const lines = readFileSync(join(import.meta.dirname, "spec.txt"), "utf8").split("\n");
  const out: Example[] = [];
  let section = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const h = /^#{1,6} (.*)$/.exec(line);
    if (h) section = h[1] ?? "";
    const open = line.startsWith(`${fence} example`);
    if (!open) continue;
    const extension = line.slice(`${fence} example`.length).trim();
    const md: string[] = [];
    const html: string[] = [];
    let into = md;
    for (i++; i < lines.length && lines[i] !== fence; i++) {
      if (lines[i] === ".") into = html;
      else into.push(lines[i] ?? "");
    }
    const tabs = (s: string[]) => (s.length ? `${s.join("\n")}\n` : "").replaceAll("→", "\t");
    out.push({ n: out.length + 1, section, extension, markdown: tabs(md), html: tabs(html) });
  }
  return out;
}

const blocks = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "br",
  "caption",
  "center",
  "col",
  "colgroup",
  "dd",
  "details",
  "dir",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hr",
  "html",
  "iframe",
  "legend",
  "li",
  "link",
  "main",
  "menu",
  "meta",
  "nav",
  "ol",
  "optgroup",
  "option",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "title",
  "tr",
  "ul",
]);

const block = (n: Nodes | undefined) => n?.type === "element" && blocks.has(n.tagName);

// clean collapses whitespace outside pre, drops it around block elements and
// sorts attributes, as cmark's own normalize.py does before comparing.
function clean(node: Root | Element, pre: boolean): void {
  if (node.type === "element") {
    node.properties = Object.fromEntries(
      Object.entries(node.properties).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  const inPre = pre || (node.type === "element" && node.tagName === "pre");
  const kids = node.children;
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i];
    if (!k) continue;
    if (k.type === "element") clean(k, inPre);
    if (k.type !== "text" || inPre) continue;
    let v = k.value.replace(/\s+/g, " ");
    if (i === 0 || block(kids[i - 1] as Nodes)) v = v.replace(/^ /, "");
    if (i === kids.length - 1 || block(kids[i + 1] as Nodes)) v = v.replace(/ $/, "");
    if (block(node as Nodes) || node.type === "root") {
      if (i === 0) v = v.replace(/^ /, "");
      if (i === kids.length - 1) v = v.replace(/ $/, "");
    }
    k.value = v;
  }
  node.children = kids.filter((k) => k.type !== "text" || k.value !== "") as typeof kids;
}

// plain takes away the markup GitHub adds past the spec: a heading's
// wrapper and anchor, a link around each image, link relations, task list
// classes and the prefix on ids.
function plain(node: Root | Element): void {
  const kids = node.children as ElementContent[];
  node.children = kids.flatMap((k): ElementContent[] => {
    if (k.type !== "element") return [k];
    const cls = Array.isArray(k.properties.className) ? k.properties.className.map(String) : [];
    if (k.tagName === "div" && cls.includes("markdown-heading")) {
      const h = k.children.find((c) => c.type === "element");
      return h ? [h] : [];
    }
    const only = k.children.length === 1 ? k.children[0] : undefined;
    if (k.tagName === "a" && only?.type === "element" && only.tagName === "img") return [only];
    if (k.tagName === "span" && cls.some((c) => c.startsWith("pl-"))) {
      const inner: Root = { type: "root", children: k.children };
      plain(inner);
      return inner.children as ElementContent[];
    }
    return [k];
  });
  for (const k of node.children) {
    if (k.type !== "element") continue;
    const p = k.properties;
    for (const a of ["rel", "target", "style", "dataCanonicalSrc"]) delete p[a];
    const cls = (Array.isArray(p.className) ? p.className.map(String) : []).filter(
      (c) => !["heading-element", "contains-task-list", "task-list-item"].includes(c),
    );
    if (cls.length) p.className = cls;
    else delete p.className;
    for (const a of ["id", "ariaDescribedBy"]) {
      if (typeof p[a] === "string") p[a] = p[a].replace(/^user-content-/, "");
    }
    plain(k);
  }
}

// normalize is HTML in a form two renderings of the same document share;
// github takes away GitHub's own markup first.
export function normalize(html: string, github = false): string {
  const tree = fromHtml(html.trim(), { fragment: true });
  if (github) plain(tree);
  clean(tree, false);
  return toHtml(tree);
}
