import {
  defineLanguageFacet,
  foldNodeProp,
  HighlightStyle,
  Language,
  LanguageDescription,
  LanguageSupport,
  ParseContext,
} from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { styleTags, tags as t } from "@lezer/highlight";
import {
  type BlockContext,
  GFM,
  type InlineContext,
  type Line,
  type MarkdownConfig,
  parseCode,
  parser,
} from "@lezer/markdown";

const dollar = 36;
const backslash = 92;

// InlineMath reads $…$ and $$…$$ as the renderer does: a run of dollars
// closed by a run of the same length.
const inlineMath: MarkdownConfig = {
  defineNodes: [
    { name: "InlineMath", style: t.special(t.content) },
    { name: "MathMark", style: t.processingInstruction },
  ],
  parseInline: [
    {
      name: "InlineMath",
      before: "InlineCode",
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== dollar || (pos > cx.offset && cx.char(pos - 1) === backslash)) return -1;
        let open = pos;
        while (cx.char(open) === dollar) open++;
        const len = open - pos;
        if (len > 2) return -1;
        for (let i = open; i < cx.end; i++) {
          const c = cx.char(i);
          if (c === backslash) {
            i++;
            continue;
          }
          if (c !== dollar) continue;
          let close = i;
          while (cx.char(close) === dollar) close++;
          if (close - i === len && i > open) {
            return cx.addElement(
              cx.elt("InlineMath", pos, close, [
                cx.elt("MathMark", pos, open),
                cx.elt("MathMark", i, close),
              ]),
            );
          }
          i = close - 1;
        }
        return -1;
      },
    },
  ],
};

// MathBlock is a $$ fence: lines from a $$ line to the next one.
const mathBlock: MarkdownConfig = {
  defineNodes: [{ name: "MathBlock", block: true, style: t.special(t.content) }],
  parseBlock: [
    {
      name: "MathBlock",
      before: "FencedCode",
      parse(cx: BlockContext, line: Line) {
        if (line.indent - line.baseIndent > 3) return false;
        if (!/^\$\$\s*$/.test(line.text.slice(line.pos))) return false;
        const from = cx.lineStart + line.pos;
        const marks = [cx.elt("MathMark", from, from + 2)];
        // a line that leaves the block's container (a quote, a list item) ends it, as fences do
        const inside = () =>
          (line as unknown as { depth: number }).depth >=
          (cx as unknown as { stack: unknown[] }).stack.length;
        while (cx.nextLine() && inside()) {
          if (/^\$\$\s*$/.test(line.text.slice(line.pos)) && line.indent - line.baseIndent < 4) {
            for (const m of line.markers) marks.push(m);
            marks.push(cx.elt("MathMark", cx.lineStart + line.pos, cx.lineStart + line.pos + 2));
            cx.nextLine();
            break;
          }
        }
        cx.addElement(cx.elt("MathBlock", from, cx.prevLineEnd(), marks));
        return true;
      },
    },
  ],
};

// FootnoteReference is [^label], with its brackets as FootnoteMark.
const footnotes: MarkdownConfig = {
  defineNodes: [
    { name: "FootnoteReference", style: t.link },
    { name: "FootnoteMark", style: t.processingInstruction },
  ],
  parseInline: [
    {
      name: "FootnoteReference",
      before: "Link",
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== 91 || cx.char(pos + 1) !== 94) return -1;
        let end = pos + 2;
        while (end < cx.end && !/[\s\][]/.test(String.fromCharCode(cx.char(end)))) end++;
        if (end === pos + 2 || cx.char(end) !== 93) return -1;
        return cx.addElement(
          cx.elt("FootnoteReference", pos, end + 1, [
            cx.elt("FootnoteMark", pos, pos + 2),
            cx.elt("FootnoteMark", end, end + 1),
          ]),
        );
      },
    },
  ],
};

// FrontMatter is the YAML block a document may start with, between --- lines.
const frontMatter: MarkdownConfig = {
  defineNodes: [{ name: "FrontMatter", block: true, style: t.meta }],
  parseBlock: [
    {
      name: "FrontMatter",
      before: "HorizontalRule",
      parse(cx: BlockContext, line: Line) {
        if (cx.lineStart !== 0 || line.text !== "---") return false;
        while (cx.nextLine()) {
          if (line.text === "---" || line.text === "...") {
            cx.nextLine();
            cx.addElement(cx.elt("FrontMatter", 0, cx.prevLineEnd()));
            return true;
          }
        }
        cx.addElement(cx.elt("FrontMatter", 0, cx.prevLineEnd()));
        return true;
      },
    },
  ],
};

// A fenced block's language comes from @codemirror/language-data, loaded
// when a block names it.
function codeParser(info: string) {
  const found = info && LanguageDescription.matchLanguageName(languages, info, true);
  if (!found) return null;
  if (found.support) return found.support.language.parser;
  return ParseContext.getSkippingParser(found.load());
}

const markdownParser = parser.configure([
  GFM,
  inlineMath,
  mathBlock,
  footnotes,
  frontMatter,
  parseCode({ codeParser }),
  {
    props: [
      styleTags({
        "HeaderMark QuoteMark ListMark LinkMark EmphasisMark CodeMark StrikethroughMark TaskMarker":
          t.processingInstruction,
        "ATXHeading1/... SetextHeading1/...": t.heading,
        Emphasis: t.emphasis,
        StrongEmphasis: t.strong,
        Strikethrough: t.strikethrough,
        "Link Image Autolink": t.link,
        URL: t.url,
        InlineCode: t.monospace,
        Blockquote: t.quote,
        HorizontalRule: t.contentSeparator,
        "HTMLBlock HTMLTag Comment": t.meta,
      }),
      foldNodeProp.add({
        "FencedCode MathBlock Blockquote Table": (n) => ({ from: n.from, to: n.to }),
      }),
    ],
  },
]);

export const markdownLanguage = new Language(
  defineLanguageFacet({ commentTokens: { block: { open: "<!--", close: "-->" } } }),
  markdownParser,
  [],
  "markdown",
);

export const markdownSupport = () => new LanguageSupport(markdownLanguage);

// The fence languages the renderer draws instead of showing as code.
export const drawn = new Set([
  "math",
  "mermaid",
  "plantuml",
  "puml",
  "wavedrom",
  "vega",
  "vega-lite",
  "nomnoml",
  "bpmn",
  "abc",
  "geojson",
  "topojson",
  "stl",
  "dot",
  "graphviz",
  "d2",
  "csv",
  "tsv",
]);

// Markup in the page's colors; code inside fences in GitHub's dark colors,
// as code blocks are dark in both themes.
export const highlight = HighlightStyle.define([
  { tag: t.heading, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: [t.link, t.url], color: "var(--accent)" },
  { tag: t.monospace, fontFamily: "var(--type-mono)" },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: "var(--muted)" },
  { tag: t.quote, color: "var(--muted)" },
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], color: "#ff7b72" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "#a5d6ff" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "#9198a1" },
  { tag: [t.number, t.bool, t.null, t.atom, t.constant(t.name), t.literal], color: "#79c0ff" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className], color: "#d2a8ff" },
  { tag: [t.typeName, t.definition(t.variableName), t.self], color: "#ffa657" },
  { tag: [t.tagName, t.angleBracket], color: "#7ee787" },
  { tag: [t.attributeName, t.propertyName], color: "#79c0ff" },
  { tag: t.inserted, color: "#aff5b4" },
  { tag: t.deleted, color: "#ffdcd7" },
]);
