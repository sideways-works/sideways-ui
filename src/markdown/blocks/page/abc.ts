import abcjs from "abcjs";
import type { Drawn } from "../engines/index";
import type { Theme } from "../theme";

// draw engraves ABC notation in the page's ink. abcjs measures its text
// on the page, so it engraves in a hidden box there and hands back the SVG.
export async function draw(source: string, t: Theme): Promise<Drawn> {
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;visibility:hidden;inset-inline-start:-10000px;width:800px";
  document.body.append(box);
  try {
    const [tune] = abcjs.renderAbc(box, source, {
      foregroundColor: t.fg,
      add_classes: false,
      paddingtop: 0,
      paddingbottom: 0,
    });
    const svg = box.querySelector("svg");
    if (!tune || !svg || !tune.lines?.length) throw new Error("no tune in the block");
    if (tune.warnings?.length) console.warn("piperun-markdown: abc", tune.warnings);
    // scales with the page's width, as the engraving is drawn at a fixed one
    const w = svg.getAttribute("width");
    const h = svg.getAttribute("height");
    if (!svg.getAttribute("viewBox") && w && h)
      svg.setAttribute("viewBox", `0 0 ${Number.parseFloat(w)} ${Number.parseFloat(h)}`);
    const title = (tune.metaText?.title ?? "").trim() || undefined;
    return { svg: svg.outerHTML, title };
  } finally {
    box.remove();
  }
}
