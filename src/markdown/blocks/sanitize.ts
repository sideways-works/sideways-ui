const svgNS = "http://www.w3.org/2000/svg";
const xlinkNS = "http://www.w3.org/1999/xlink";

// The SVG elements a drawing may hold. Script, foreign HTML, animation and
// anything outside SVG's namespace is dropped with what it holds; a link
// becomes a plain group.
const elements = new Set([
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "title",
  "desc",
  "style",
  "switch",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "textPath",
  "image",
  "marker",
  "pattern",
  "clipPath",
  "mask",
  "linearGradient",
  "radialGradient",
  "stop",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feImage",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
]);

// A raster image written into the drawing itself; nothing else may load.
const inlineImage = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]*$/i;

// cleanCSS keeps a style from loading anything: escapes are read first, then
// imports go, and every url(), image-set(), cross-fade() and src() but a
// reference to an element of the drawing.
export function cleanCSS(css: string): string {
  return css
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex: string) => {
      const n = Number.parseInt(hex, 16);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    })
    .replace(/\\(.)/gs, "$1")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*(?!['"]?#)[^)]*\)/gi, "none")
    .replace(/(?:-webkit-)?(?:image-set|cross-fade)\(|\bsrc\(/gi, "not-allowed(");
}

const local = (v: string) => /^#[^\s]*$/.test(v.trim());

function clean(el: Element): void {
  for (const at of [...el.attributes]) {
    const name = at.localName.toLowerCase();
    const value = at.value;
    const ns = at.namespaceURI;
    if (name.startsWith("on") || (ns && ns !== xlinkNS) || at.name.startsWith("xml:")) {
      if (at.name !== "xml:space" && at.name !== "xml:lang") el.removeAttributeNode(at);
      continue;
    }
    if (name === "href" || (ns === xlinkNS && name !== "title")) {
      const image =
        (el.localName === "image" || el.localName === "feImage") && inlineImage.test(value.trim());
      if (!local(value) && !image) el.removeAttributeNode(at);
      continue;
    }
    if (/url\(|@import|image-set|cross-fade|src\(|\\|javascript:/i.test(value)) {
      el.setAttribute(at.name, cleanCSS(value).replace(/javascript:/gi, ""));
    }
  }
}

function walk(node: Element): void {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) {
      if (node.localName === "style") child.textContent = cleanCSS(child.textContent ?? "");
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      child.remove();
      continue;
    }
    const el = child as Element;
    if (el.namespaceURI !== svgNS) {
      el.remove();
      continue;
    }
    if (el.localName === "a") {
      const g = el.ownerDocument.createElementNS(svgNS, "g");
      for (const at of [...el.attributes]) {
        if (!/(^|:)href$|^target$/.test(at.name))
          g.setAttributeNS(at.namespaceURI, at.name, at.value);
      }
      g.append(...el.childNodes);
      el.replaceWith(g);
      clean(g);
      walk(g);
      continue;
    }
    if (!elements.has(el.localName)) {
      el.remove();
      continue;
    }
    clean(el);
    if (el.localName === "style") {
      for (const k of [...el.children]) k.remove();
    }
    walk(el);
  }
}

// parse reads SVG text as XML, which runs nothing and needs no second parse
// once sanitized. HTML-serialized SVG, as some engines hand back, gets its
// namespace and its non-breaking spaces first.
function parse(svg: string): Element | undefined {
  let text = svg.slice(svg.search(/<svg[\s>]/i));
  if (!/^<svg[^>]*\sxmlns=/i.test(text)) text = text.replace(/^<svg/i, `<svg xmlns="${svgNS}"`);
  if (text.includes("xlink:") && !/^<svg[^>]*\sxmlns:xlink=/i.test(text)) {
    text = text.replace(/^<svg/i, `<svg xmlns:xlink="${xlinkNS}"`);
  }
  text = text.replace(/&nbsp;/g, "&#160;");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (root?.localName !== "svg" || root.namespaceURI !== svgNS) return undefined;
  if (doc.getElementsByTagName("parsererror").length) return undefined;
  return root;
}

// sanitizeSVG is an engine's drawing made safe to show: SVG and its
// filters only, no script, handlers, foreign HTML or animation, nothing
// that loads from outside the drawing, and links turned into plain groups.
export function sanitizeSVG(svg: string): SVGSVGElement | undefined {
  if (svg.search(/<svg[\s>]/i) < 0) return undefined;
  const root = parse(svg);
  if (!root) return undefined;
  clean(root);
  walk(root);
  root.removeAttribute("tabindex");
  return document.importNode(root, true) as unknown as SVGSVGElement;
}
