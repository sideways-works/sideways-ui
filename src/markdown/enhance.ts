import { copyText } from "../clipboard";
import { idPrefix } from "./ids";

export type Labels = {
  copy: string;
  copied: string;
  note: string;
  tip: string;
  important: string;
  warning: string;
  caution: string;
};

export const englishLabels: Labels = {
  copy: "Copy",
  copied: "Copied",
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

// target is the element a link to #name reaches: the document's
// user-content-name, as on GitHub, or name itself.
export function target(root: ParentNode, hash: string): Element | null {
  let name = hash.replace(/^#/, "");
  try {
    name = decodeURIComponent(name);
  } catch {}
  if (!name) return null;
  const esc = CSS.escape;
  return (
    root.querySelector(`#${esc(idPrefix + name)}`) ??
    root.querySelector(`[name="${esc(idPrefix + name)}"]`) ??
    root.querySelector(`#${esc(name)}`)
  );
}

// scheme points each image and picture source meant for one color scheme
// at the page's own theme rather than the system's.
export function scheme(root: ParentNode, dark: boolean): void {
  for (const img of root.querySelectorAll<HTMLImageElement>("img[data-only]")) {
    img.hidden = (img.dataset.only === "dark") !== dark;
  }
  for (const picture of root.querySelectorAll("picture")) {
    let changed = false;
    for (const s of picture.querySelectorAll<HTMLSourceElement>("source[media]")) {
      const media = s.dataset.media ?? s.getAttribute("media") ?? "";
      s.dataset.media = media;
      const m = /prefers-color-scheme:\s*(dark|light)/.exec(media);
      const want = m && ((m[1] === "dark") === dark ? "all" : "not all");
      if (want && s.media !== want) {
        s.media = want;
        changed = true;
      }
    }
    // a browser picks a picture's source again only for a new image
    const img = picture.querySelector("img");
    if (changed && img) img.replaceWith(img.cloneNode(true));
  }
}

// alerts names each alert in the page's language.
function alerts(root: ParentNode, labels: Labels): void {
  for (const title of root.querySelectorAll(".markdown-alert-title")) {
    const kind = /markdown-alert-(\w+)/.exec(title.parentElement?.className ?? "")?.[1];
    const word = kind && labels[kind as keyof Labels];
    const text = [...title.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
    if (word && text) text.textContent = word;
  }
}

// copyButtons gives every code block a button that copies its text.
function copyButtons(root: ParentNode, labels: Labels): void {
  for (const pre of root.querySelectorAll("pre")) {
    if (pre.parentElement?.classList.contains("code")) continue;
    const box = document.createElement("div");
    box.className = "code";
    pre.replaceWith(box);
    pre.tabIndex = 0;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = labels.copy;
    button.addEventListener("click", async () => {
      try {
        await copyText(pre.textContent ?? "");
        button.textContent = labels.copied;
        setTimeout(() => {
          button.textContent = labels.copy;
        }, 2000);
      } catch {}
    });
    box.append(pre, button);
  }
}

let diagrams = 0;

// mermaid draws each mermaid block, loading mermaid only when one is
// there; a block that doesn't draw stays as its code.
async function mermaid(root: ParentNode, dark: boolean, font: string): Promise<void> {
  const blocks = [...root.querySelectorAll("pre > code.language-mermaid")];
  if (!blocks.length) return;
  let m: typeof import("mermaid").default;
  try {
    m = (await import("mermaid")).default;
  } catch {
    return;
  }
  m.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    // mermaid draws with ELK unless told otherwise, which the build leaves out
    layout: "dagre",
    // labels as SVG text: a label's HTML is never markup
    htmlLabels: false,
    theme: dark ? "dark" : "default",
    fontFamily: font,
  });
  for (const code of blocks) {
    const pre = code.parentElement;
    if (!pre) continue;
    try {
      const { svg } = await m.render(`piperun-mermaid-${++diagrams}`, code.textContent ?? "");
      const figure = document.createElement("div");
      figure.className = "mermaid";
      figure.setAttribute("role", "img");
      figure.innerHTML = svg;
      // clicks off: a node's link becomes a group, placed where the link was
      for (const a of figure.querySelectorAll("a")) {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        for (const at of [...a.attributes]) {
          if (!/(^|:)href$|^target$/.test(at.name)) g.setAttribute(at.name, at.value);
        }
        g.append(...a.childNodes);
        a.replaceWith(g);
      }
      const label = figure.querySelector("svg")?.getAttribute("aria-roledescription");
      if (label) figure.setAttribute("aria-label", label);
      pre.replaceWith(figure);
    } catch (err) {
      console.warn("piperun-markdown: a diagram stays as its code", err);
    }
  }
}

export type Enhance = { labels: Labels; dark: boolean; font: string };

// enhance adds what a rendered document does in the browser: diagrams,
// copy buttons, alert names in the page's language and the theme's images.
export async function enhance(root: ParentNode, o: Enhance): Promise<void> {
  scheme(root, o.dark);
  alerts(root, o.labels);
  await mermaid(root, o.dark, o.font);
  copyButtons(root, o.labels);
}
