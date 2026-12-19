import GithubSlugger from "github-slugger";
import type { Element, ElementContent, Root } from "hast";
import { toString as text } from "hast-util-to-string";
import type { Link, Root as MdRoot } from "mdast";
import { findAndReplace } from "mdast-util-find-and-replace";
import { visit } from "unist-util-visit";
import { idPrefix } from "./ids";

const slug = (s: string) => new GithubSlugger().slug(s);

// wikiHref is where [[Page]], [[Page#Heading]] or [[#Heading]] leads: the
// app's wiki when it has one, else the page's markdown file beside the
// document.
export function wikiHref(target: string, wiki?: string): string {
  const at = target.indexOf("#");
  const page = (at < 0 ? target : target.slice(0, at)).trim();
  const heading = at < 0 ? "" : `#${slug(target.slice(at + 1).trim())}`;
  if (!page) return heading;
  if (wiki) return `${wiki}${encodeURIComponent(page.replace(/\s+/g, "-"))}${heading}`;
  const file = /\.[a-z0-9]+$/i.test(page) ? page : `${page}.md`;
  return `${file.split("/").map(encodeURIComponent).join("/")}${heading}`;
}

// remarkWikilinks reads [[Page]] and [[Page|words]] as links; [[toc]] alone
// in a paragraph is left for the table of contents.
export const remarkWikilinks =
  (o: { wiki?: string } = {}) =>
  (tree: MdRoot) => {
    findAndReplace(tree, [
      /\[\[([^[\]\n|]+)(?:\|([^[\]\n]+))?\]\]/g,
      (all: string, target: string, words?: string) => {
        if (/^toc$/i.test(target.trim()) && !words) return all;
        const link: Link = {
          type: "link",
          url: wikiHref(target, o.wiki),
          children: [{ type: "text", value: (words ?? target).trim() }],
        };
        return link;
      },
    ]);
  };

// rehypeToc puts a table of contents, linking every heading below the
// first, where a paragraph says only [[toc]].
export const rehypeToc =
  (o: { label: string }) =>
  (tree: Root): void => {
    const marks: { parent: Root | Element; index: number }[] = [];
    visit(tree, "element", (e, index, parent) => {
      if (e.tagName !== "p" || index === undefined || !parent) return;
      if (/^\s*\[\[toc\]\]\s*$/i.test(text(e))) marks.push({ parent, index });
    });
    if (!marks.length) return;
    const headings: { depth: number; id: string; words: string }[] = [];
    visit(tree, "element", (e) => {
      const depth = /^h([1-6])$/.exec(e.tagName)?.[1];
      if (!depth) return;
      const id = headingId(e, tree);
      if (id) headings.push({ depth: Number(depth), id, words: text(e) });
    });
    const top = Math.min(...headings.map((h) => h.depth));
    const items = headings.filter(
      (h, i) =>
        !(i === 0 && h.depth === top && headings.filter((x) => x.depth === top).length === 1),
    );
    for (const { parent, index } of marks) {
      parent.children[index] = {
        type: "element",
        tagName: "nav",
        properties: { className: ["toc"], ariaLabel: o.label },
        children: [list(items)],
      };
    }
  };

// headingId is the id GitHub's heading anchor gives the heading.
function headingId(h: Element, tree: Root): string | undefined {
  let id: string | undefined;
  visit(tree, "element", (e) => {
    if (id || e.tagName !== "div" || !e.children.includes(h)) return;
    const a = e.children.find((k): k is Element => k.type === "element" && k.tagName === "a");
    const v = a?.properties.id;
    if (typeof v === "string") id = v.slice(idPrefix.length);
  });
  return id;
}

// list nests the headings by depth as lists of links.
function list(items: { depth: number; id: string; words: string }[]): Element {
  const ul = (): Element => ({ type: "element", tagName: "ul", properties: {}, children: [] });
  const root = ul();
  const stack: { depth: number; ul: Element }[] = [{ depth: 0, ul: root }];
  for (const h of items) {
    while (stack.length > 1 && (stack.at(-1)?.depth ?? 0) >= h.depth) stack.pop();
    const under = ul();
    const li: Element = {
      type: "element",
      tagName: "li",
      properties: {},
      children: [
        {
          type: "element",
          tagName: "a",
          properties: { href: `#${h.id}` },
          children: [{ type: "text", value: h.words }],
        },
        under,
      ],
    };
    stack.at(-1)?.ul.children.push(li as ElementContent);
    stack.push({ depth: h.depth, ul: under });
  }
  prune(root);
  return root;
}

// prune drops the lists no heading filled.
function prune(e: Element): void {
  e.children = e.children.filter(
    (k) => !(k.type === "element" && k.tagName === "ul" && !k.children.length),
  );
  for (const k of e.children) if (k.type === "element") prune(k);
}
