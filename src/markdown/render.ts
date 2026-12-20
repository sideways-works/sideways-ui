import type { Element, ElementContent, Root } from "hast";
import type { Root as MdRoot } from "mdast";
import rehypeGithubAlert from "rehype-github-alert";
import rehypeGithubHeading, { defaultBuild } from "rehype-github-heading";
import rehypeGithubImage from "rehype-github-image";
import rehypeGithubLink from "rehype-github-link";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkGithub from "remark-github";
import remarkGithubYamlMetadata from "remark-github-yaml-metadata";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { type PluggableList, unified } from "unified";
import { visit } from "unist-util-visit";
import { rehypeColourChips } from "./chips";
import { type MarkdownContext, referenceURL } from "./context";
import { rehypeDataTables } from "./data";
import { idPrefix } from "./ids";
import { englishLabels, type Labels } from "./labels";
import { rehypePictures, rehypePlace } from "./place";
import { remarkItems, remarkNestedRefs } from "./refs";
import { rehypeSnippets, type SnippetLoader } from "./snippets";
import { rehypeToc, remarkWikilinks } from "./wiki";

export type RenderOptions = {
  context?: MarkdownContext;
  // proxy is the image proxy's link for an outside image.
  proxy?: (url: string) => string | Promise<string>;
  // inline renders a single paragraph as its words alone.
  inline?: boolean;
  // breaks makes every line break in a paragraph a break, as in comments.
  breaks?: boolean;
  // labels are the words the document itself writes, such as Footnotes.
  labels?: Partial<Labels>;
  // snippet reads the lines a permalink to code points at.
  snippet?: SnippetLoader;
};

// GitHub's allowlist, with the classes math and the code blocks need.
export const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./, "math-inline", "math-display"]],
  },
};

const heading = (id: string, node: Element) => {
  const out = defaultBuild(id, node);
  const anchor = out.children[1];
  if (anchor?.type === "element") anchor.properties.id = idPrefix + id;
  return out;
};

// remarkMathTicks reads GitHub's $`…`$ as the math between the ticks.
const remarkMathTicks = () => (tree: MdRoot) => {
  visit(tree, "inlineMath", (node) => {
    const m = /^`([\s\S]*)`$/.exec(node.value);
    if (!m) return;
    node.value = m[1] ?? "";
    if (node.data) node.data.hChildren = [{ type: "text", value: node.value }];
  });
};

const shortcode = /:[a-z0-9_+-]+:/i;

const has = (tree: Root, test: (e: Element) => boolean) => {
  let found = false;
  visit(tree, "element", (e) => {
    if (test(e)) found = true;
    return found ? false : undefined;
  });
  return found;
};

const classes = (e: Element): string[] =>
  Array.isArray(e.properties.className) ? e.properties.className.map(String) : [];

// render turns markdown into a sanitized tree as GitHub renders it. Raw
// HTML, emoji, highlighting and math load only for a document that has
// them.
export async function render(source: string, o: RenderOptions = {}): Promise<Root> {
  const c = o.context ?? {};
  const raw = /<[a-z!/?]/i.test(source);
  const labels = { ...englishLabels, ...o.labels };
  const [rehypeRaw, emoji, breaks] = await Promise.all([
    raw ? import("rehype-raw").then((m) => m.default) : undefined,
    shortcode.test(source) ? import("rehype-github-emoji").then((m) => m.default) : undefined,
    o.breaks ? import("remark-breaks").then((m) => m.default) : undefined,
  ]);
  const [user = "", ...rest] = (c.repository ?? "").split("/");
  const project = rest.join("/");
  // remark-github knows a repository by owner and name only, so a nested
  // one's name (platform/dns) goes in as a stand-in no repository can have
  const stand = rest.length > 1 ? ".." : project;
  const plugins: PluggableList = [
    remarkGfm,
    remarkFrontmatter,
    remarkGithubYamlMetadata,
    remarkMath,
    remarkMathTicks,
    [remarkWikilinks, { wiki: c.wiki }],
    [remarkItems, { items: c.items }],
  ];
  if (breaks) plugins.push(breaks);
  if (c.forge) plugins.push([remarkNestedRefs, { forge: c.forge }]);
  if (c.forge && user && project) {
    const forge = c.forge;
    type Ref = Parameters<typeof referenceURL>[1];
    const ours = (v: Ref): Ref =>
      v.type !== "mention" && v.user === user && v.project === stand ? { ...v, project } : v;
    plugins.push([
      remarkGithub,
      {
        repository: `${user}/${stand}`,
        mentionStrong: false,
        buildUrl: (v: never) => referenceURL(forge, ours(v)),
      },
    ]);
  }
  plugins.push([
    remarkRehype,
    {
      allowDangerousHtml: raw,
      clobberPrefix: "",
      footnoteLabel: labels.footnotes,
      footnoteBackLabel: (i: number, again: number) =>
        labels.backToReference.replace("{n}", `${i + 1}${again > 1 ? `-${again}` : ""}`),
    },
  ]);
  if (rehypeRaw) plugins.push(rehypeRaw);
  plugins.push([rehypeSanitize, schema]);
  // what follows is the renderer's and the plugins' own markup, past the sanitizer
  plugins.push(
    rehypeGithubAlert,
    [rehypeGithubHeading, { build: heading }],
    [rehypeToc, { label: labels.contents }],
  );
  if (emoji) plugins.push([emoji, { custom: [] }]);
  plugins.push(rehypeDataTables, rehypeColourChips);
  const rel = ["nofollow", "noopener", "noreferrer", "ugc"];
  // an image the app serves itself stays as it is; only an outside one goes through the proxy
  const proxy = o.proxy;
  const toProxyUrl = proxy && ((u: string) => (/^https?:/i.test(u) ? proxy(u) : u));
  plugins.push(
    [rehypeGithubLink, { internal: [], rel }],
    [rehypePlace, { context: c, proxy }],
    [rehypeGithubImage, { toProxyUrl, rel }],
    rehypePictures,
    [rehypeSnippets, { context: c, load: o.snippet, lines: labels.lines, line: labels.line }],
  );
  const processor = unified().use(remarkParse).use(plugins);
  let tree = (await processor.run(processor.parse(source))) as Root;

  const code = (e: Element) =>
    e.tagName === "code" && classes(e).some((k) => k.startsWith("language-"));
  if (has(tree, (e) => code(e) && classes(e).includes("language-math"))) {
    const katex = (await import("rehype-katex")).default;
    tree = (await unified()
      .use(katex, { output: "mathml", strict: false, trust: false })
      .run(tree)) as Root;
  }
  if (has(tree, (e) => code(e) && !classes(e).includes("language-math"))) {
    const { highlight } = await import("./highlight");
    await highlight(tree);
  }
  if (o.inline) {
    const [only, ...rest] = tree.children.filter((n) => n.type !== "text" || n.value.trim());
    if (only?.type === "element" && only.tagName === "p" && !rest.length) {
      tree.children = only.children as ElementContent[];
    }
  }
  return tree;
}
