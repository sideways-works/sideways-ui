import type { Root } from "hast";
import { toString as text } from "hast-util-to-string";
import { visit } from "unist-util-visit";

// A colour as GitHub shows a chip for it: hex, rgb() or hsl().
const colour =
  /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{6})|rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*(?:,\s*(?:0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(?:,\s*(?:0|1|0?\.\d+))?\s*\))$/i;

// rehypeColourChips puts a swatch after a code span that is only a colour.
export const rehypeColourChips = () => (tree: Root) => {
  visit(tree, "element", (code, _i, parent) => {
    if (code.tagName !== "code" || (parent?.type === "element" && parent.tagName === "pre")) return;
    const value = text(code).trim();
    if (!colour.test(value)) return;
    code.children.push({
      type: "element",
      tagName: "span",
      properties: {
        className: ["swatch"],
        ariaHidden: "true",
        style: `background-color: ${value}`,
      },
      children: [],
    });
  });
};
