import type { Root } from "hast";
import { toHtml } from "hast-util-to-html";

// What <piperun-markdown> loads on its first document.
export { enhance } from "./enhance";
export { render } from "./render";
export { syntaxCSS } from "./syntax";

// toFragment is the sanitized tree as nodes, read by the browser's own
// parser so MathML and SVG get their namespaces; nothing parsed this way
// runs.
export function toFragment(tree: Root): DocumentFragment {
  const t = document.createElement("template");
  t.innerHTML = toHtml(tree);
  return t.content;
}
