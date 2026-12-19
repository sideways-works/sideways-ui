import { toHtml } from "hast-util-to-html";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { expect, test } from "vitest";
import { render } from "../src/markdown/render";
import { type Example, examples, normalize } from "./gfm/spec";

// cmark-gfm's spec examples, through the parser alone and through the whole
// renderer. Each example that differs is one of these, on purpose.
const parserDiffers: Record<string, number[]> = {
  // CommonMark 0.31 keeps nested strong emphasis that the 0.29 text of the
  // GFM spec folds into one, as github.com does today.
  "nested strong emphasis": [398, 426, 434, 435, 436, 473, 474, 475, 477],
  // github.com links bare URLs and addresses inside angle brackets too, and
  // no longer links ftp:// addresses.
  "GitHub's autolinks": [610, 614, 616, 619, 620, 628],
  // the sanitizer drops the tags tagfilter would only escape
  "tagfilter's tags": [652],
};

// The whole renderer differs further where GitHub's allowlist drops what
// isn't on it, and where a document with no repository loads no relative
// image.
function rendererDiffers(e: Example): string | undefined {
  for (const [why, ns] of Object.entries(parserDiffers)) if (ns.includes(e.n)) return why;
  // MAILTO:, a+b+c:, localhost: and foo): are no protocol the allowlist has
  if ([508, 605, 606, 609].includes(e.n)) return "a link protocol off the allowlist";
  if (/<[a-z!/?]/i.test(e.markdown)) return "raw HTML off GitHub's allowlist";
  if (e.markdown.includes("![")) return "a relative image with no repository";
  // [[name]] is a wikilink here, linked where GitHub leaves it as text
  if (/\[\[[^[\]\n]+\]\]/.test(e.markdown)) return "wikilinks";
  return undefined;
}

const all = examples();

// parsed is an example as the renderer reads it, before the sanitizer and
// GitHub's own markup: what the spec describes.
async function parsed(md: string): Promise<string> {
  const p = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true, clobberPrefix: "" });
  return toHtml(await p.run(p.parse(md)), { allowDangerousHtml: true });
}

test("the GFM spec's examples pass but for the known differences", {
  timeout: 300_000,
}, async () => {
  const core: number[] = [];
  const full: Example[] = [];
  for (const e of all) {
    const want = normalize(e.html, true);
    if (normalize(await parsed(e.markdown), true) !== want) core.push(e.n);
    if (normalize(toHtml(await render(e.markdown)), true) !== want) full.push(e);
  }
  const why = new Map<string, number>();
  for (const e of full) {
    const w = rendererDiffers(e) ?? "unexplained";
    why.set(w, (why.get(w) ?? 0) + 1);
  }
  console.log(
    `GFM spec: ${all.length} examples; parser passes ${all.length - core.length}, renderer passes ${all.length - full.length}`,
    Object.fromEntries(why),
  );
  expect(core).toEqual(
    Object.values(parserDiffers)
      .flat()
      .sort((a, b) => a - b),
  );
  expect(full.filter((e) => !rendererDiffers(e)).map((e) => e.n)).toEqual([]);
});
