import mermaid from "mermaid";
import type { Drawn } from "../engines/index";
import type { Theme } from "../theme";

let drawn = 0;

// draw lays out a Mermaid diagram from the theme's tokens: strict, labels
// as SVG text so a label's HTML is never markup, and dagre's layout, as
// the build leaves ELK out.
export async function draw(source: string, t: Theme): Promise<Drawn> {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    layout: "dagre",
    htmlLabels: false,
    theme: "base",
    fontFamily: t.font,
    themeVariables: {
      darkMode: t.dark,
      background: t.bg,
      fontFamily: t.font,
      primaryColor: t.panel,
      primaryTextColor: t.fg,
      primaryBorderColor: t.fg,
      secondaryColor: t.sel,
      tertiaryColor: t.bg,
      lineColor: t.fg,
      textColor: t.fg,
      noteBkgColor: t.sel,
      noteTextColor: t.fg,
      noteBorderColor: t.muted,
    },
  });
  const { svg } = await mermaid.render(`piperun-mermaid-${++drawn}`, source);
  return { svg };
}
