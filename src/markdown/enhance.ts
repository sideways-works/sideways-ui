import { copyText, offerText } from "../clipboard";
import type { BlockOptions } from "./blocks/index";
import type { Theme } from "./blocks/theme";
import { idPrefix } from "./ids";
import type { AllLabels } from "./labels";

export { englishLabels, type Labels } from "./labels";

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
function alerts(root: ParentNode, labels: AllLabels): void {
  for (const title of root.querySelectorAll(".markdown-alert-title")) {
    const kind = /markdown-alert-(\w+)/.exec(title.parentElement?.className ?? "")?.[1];
    const word = kind && labels[kind as keyof AllLabels];
    const text = [...title.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
    if (word && text) text.textContent = word;
  }
}

// copyButtons gives every code block a button that copies its text.
function copyButtons(root: ParentNode, labels: AllLabels): void {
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
      const text = pre.textContent ?? "";
      try {
        await copyText(text);
      } catch {
        // No way to copy here: the reader copies the text from a sheet.
        offerText(
          text,
          { title: labels.copyTitle, hint: labels.copyHint, close: labels.close },
          button,
        );
        return;
      }
      button.textContent = labels.copied;
      setTimeout(() => {
        button.textContent = labels.copy;
      }, 2000);
    });
    box.append(pre, button);
  }
}

// theme is asked for only when a block is drawn: reading the tokens makes
// the browser work out the page's styles.
export type Enhance = Omit<BlockOptions, "labels" | "theme"> & {
  labels: AllLabels;
  dark: boolean;
  theme: () => Theme;
};

// hasDrawing is true when a block of the document may be drawn, so the
// renderer loads the drawing code only for such a document.
const hasDrawing = (root: ParentNode) => !!root.querySelector("pre > code[class*='language-']");

// enhance adds what a rendered document does in the browser: drawings,
// copy buttons, alert names in the page's language and the theme's images.
export async function enhance(root: ParentNode, o: Enhance): Promise<void> {
  scheme(root, o.dark);
  alerts(root, o.labels);
  if (hasDrawing(root))
    await (await import("./blocks/index")).drawBlocks(root, { ...o, theme: o.theme() });
  const tables = [...root.querySelectorAll<HTMLElement>("figure.data")].filter(
    (f) => !f.querySelector(":scope > .tools"),
  );
  if (tables.length) {
    const { sourceSwitch } = await import("./blocks/figure");
    for (const f of tables) {
      const shown = f.querySelector<HTMLElement>(":scope > .table");
      const source = f.querySelector<HTMLElement>(":scope > .source");
      if (shown && source) sourceSwitch(f, shown, source, o.labels);
    }
  }
  copyButtons(root, o.labels);
}
