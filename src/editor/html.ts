import type { Element, Nodes, Root } from "hast";
import { fromHtml } from "hast-util-from-html";
import { defaultSchema, type Schema, sanitize } from "hast-util-sanitize";
import { toMdast } from "hast-util-to-mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";

// Pasted HTML becomes markdown: parsed as text (no element is ever put in
// the page, so nothing in it runs), cut down to GitHub's allowlist, then
// written as markdown. Scripts, styles, frames, event handlers and
// javascript: links never reach the text.

const schema: Schema = {
  ...defaultSchema,
  strip: [
    ...(defaultSchema.strip ?? []),
    "style",
    "template",
    "noscript",
    "iframe",
    "object",
    "embed",
  ],
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./]],
  } as Schema["attributes"],
};

const formatting =
  /<(?:a|b|strong|em|i|u|s|del|strike|h[1-6]|ul|ol|li|table|pre|code|img|blockquote|hr|sup|sub)\b/i;

// worth says whether HTML carries formatting the plain text doesn't: a
// page's plain paragraphs, or a code editor's colored text, don't.
export function worth(html: string): boolean {
  return formatting.test(html) && !/vscode|monaco/i.test(html);
}

const styleOf = (e: Element) => String(e.properties?.style ?? "");

// office reads the formatting word processors write as styles: bold, italic
// and struck spans, and Google Docs' wrapper that isn't bold at all.
function office(node: Nodes): void {
  if (!("children" in node)) return;
  for (const [i, child] of node.children.entries()) {
    if (child.type !== "element") continue;
    office(child);
    const style = styleOf(child);
    if (child.tagName === "b" && /font-weight:\s*(normal|400)/i.test(style)) {
      child.tagName = "span";
    }
    if (child.tagName !== "span" || !style) continue;
    let wrapped: Element = child;
    const wrap = (tagName: string) => {
      wrapped = { type: "element", tagName, properties: {}, children: [wrapped] };
    };
    if (/font-weight:\s*(bold|[6-9]00)/i.test(style)) wrap("strong");
    if (/font-style:\s*italic/i.test(style)) wrap("em");
    if (/text-decoration[^;]*line-through/i.test(style)) wrap("del");
    if (/font-family:[^;]*(mono|courier|consolas|menlo)/i.test(style)) wrap("code");
    (node.children as Nodes[])[i] = wrapped;
  }
}

// bare unwraps links the sanitizer took the address from: their words stay as text.
function bare(node: Nodes): void {
  if (!("children" in node)) return;
  node.children = node.children.flatMap((child) => {
    bare(child);
    return child.type === "element" && child.tagName === "a" && !child.properties?.href
      ? child.children
      : [child];
  }) as typeof node.children;
}

export function htmlToMarkdown(html: string): string {
  const tree = fromHtml(html, { fragment: true }) as Root;
  office(tree);
  const clean = sanitize(tree, schema) as Root;
  bare(clean);
  const md = toMdast(clean);
  return toMarkdown(md, {
    extensions: [gfmToMarkdown()],
    bullet: "-",
    emphasis: "_",
    strong: "*",
    fence: "`",
    fences: true,
    rule: "-",
    listItemIndent: "one",
  })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
