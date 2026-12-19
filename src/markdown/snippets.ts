import type { Element, ElementContent, Root } from "hast";
import { toString as text } from "hast-util-to-string";
import { visit } from "unist-util-visit";
import type { MarkdownContext } from "./context";

// A permalink to lines of a file at a commit, as a forge writes it.
export type Permalink = {
  url: string;
  repository: string;
  ref: string;
  path: string;
  start: number;
  end: number;
};

// A snippet is the lines a permalink points at, which the app reads.
export type Snippet = { text: string; language?: string };

export type SnippetLoader = (link: Permalink) => Promise<Snippet | undefined>;

// The most lines a snippet shows.
const maxLines = 100;

// permalink reads a link to lines of a file at a commit on the document's
// forge: GitHub's #L10-L20, GitLab's #L10-20 and Bitbucket's #lines-10:20.
export function permalink(href: string, c: MarkdownContext): Permalink | undefined {
  const forge = c.forge;
  if (!forge || !href.startsWith(`${forge.url}/`)) return undefined;
  const m =
    /^\/([^/]+\/[^/]+)\/(?:-\/blob|blob|src)\/([0-9a-f]{7,64})\/([^#?]+)#(?:L(\d+)(?:-L?(\d+))?|lines-(\d+)(?::(\d+))?)$/i.exec(
      href.slice(forge.url.length),
    );
  if (!m) return undefined;
  const start = Number(m[4] ?? m[6]);
  const end = Math.max(start, Number(m[5] ?? m[7] ?? start));
  let path: string;
  try {
    path = decodeURIComponent(m[3] ?? "");
  } catch {
    return undefined;
  }
  return {
    url: href,
    repository: m[1] ?? "",
    ref: m[2] ?? "",
    path,
    start,
    end: Math.min(end, start + maxLines - 1),
  };
}

const el = (
  tagName: string,
  properties: Element["properties"],
  children: ElementContent[],
): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});

const fill = (t: string, v: Record<string, string | number>) =>
  t.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

// rehypeSnippets shows a permalink that stands alone in a paragraph as the
// lines it points at, with a heading that links to them, as GitHub does.
export const rehypeSnippets =
  (o: { context: MarkdownContext; load?: SnippetLoader; lines: string; line: string }) =>
  async (tree: Root) => {
    const load = o.load;
    if (!load) return;
    const found: { parent: Root | Element; index: number; link: Permalink }[] = [];
    visit(tree, "element", (p, index, parent) => {
      if (p.tagName !== "p" || index === undefined || !parent) return;
      const kids = p.children.filter((k) => k.type !== "text" || k.value.trim());
      const a = kids[0];
      if (kids.length !== 1 || a?.type !== "element" || a.tagName !== "a") return;
      const href = typeof a.properties.href === "string" ? a.properties.href : "";
      const link = text(a).trim() === href ? permalink(href, o.context) : undefined;
      if (link) found.push({ parent, index, link });
    });
    await Promise.all(
      found.map(async ({ parent, index, link }) => {
        let snippet: Snippet | undefined;
        try {
          snippet = await load(link);
        } catch {
          return;
        }
        if (!snippet) return;
        const lines = snippet.text
          .replace(/\r\n?/g, "\n")
          .replace(/\n$/, "")
          .split("\n")
          .slice(0, maxLines);
        const numbers = lines.map((_, i) => String(link.start + i)).join("\n");
        const file = link.path.split("/").pop() ?? link.path;
        const short = /^[0-9a-f]{40,}$/i.test(link.ref) ? link.ref.slice(0, 7) : link.ref;
        const words = fill(link.end > link.start ? o.lines : o.line, {
          start: link.start,
          end: link.start + lines.length - 1,
          ref: short,
          path: link.path,
        });
        parent.children[index] = el("figure", { className: ["snippet"] }, [
          el("figcaption", {}, [
            el("a", { href: link.url }, [{ type: "text", value: link.path }]),
            el("span", {}, [{ type: "text", value: words }]),
          ]),
          el("div", { className: ["snippet-code"] }, [
            el("div", { className: ["gutter"], ariaHidden: "true" }, [
              { type: "text", value: numbers },
            ]),
            el("pre", {}, [
              el("code", { className: [`language-${snippet.language ?? file}`] }, [
                { type: "text", value: lines.join("\n") },
              ]),
            ]),
          ]),
        ]);
      }),
    );
  };
