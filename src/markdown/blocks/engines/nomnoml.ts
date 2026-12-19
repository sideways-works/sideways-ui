import { renderSvg } from "nomnoml";
import type { Theme } from "../theme";
import { type Drawn, family } from "./index";

// draw lays out a Nomnoml diagram in the theme's colours; the source's own
// directives come after the theme's and win.
export async function draw(source: string, t: Theme): Promise<Drawn> {
  const theme = [
    `#stroke: ${t.fg}`,
    `#fill: ${t.panel}; ${t.sel}`,
    "#background: transparent",
    `#font: ${family(t.font)}`,
  ].join("\n");
  return {
    svg: renderSvg(`${theme}\n${source}`),
    title: /^#title:\s*(.+)$/m.exec(source)?.[1]?.trim(),
  };
}
