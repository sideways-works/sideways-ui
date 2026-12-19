import JSON5 from "json5";
import wavedrom from "wavedrom";
import dark from "wavedrom/skins/dark.js";
import light from "wavedrom/skins/default.js";
import type { Theme } from "../theme";
import type { Drawn } from "./index";

let drawn = 0;

const words = (v: unknown): string | undefined =>
  typeof v === "string"
    ? v
    : Array.isArray(v)
      ? v.filter((x) => typeof x === "string").join(" ")
      : undefined;

// draw reads WaveJSON as data (never as script) and draws it with the
// skin of the page's theme, in its ink and ground.
export async function draw(source: string, t: Theme): Promise<Drawn> {
  const json = JSON5.parse(source);
  if (!json || typeof json !== "object") throw new Error("WaveJSON is an object");
  const tree = wavedrom.renderAny(drawn++, json, t.dark ? dark : light);
  const svg = wavedrom.onml.stringify(tree);
  const ink = t.dark ? /#(?:fff(?:fff)?)\b/gi : /#(?:000(?:000)?)\b/gi;
  const themed = svg
    .replace(ink, t.fg)
    // the names and markers in the ink, on the page's own ground
    .replace(/#0041c4\b/gi, t.fg)
    .replace(/(<rect [^>]*style="stroke:none;)fill:(?:white|#1f1f1f)"/, '$1fill:none"');
  return { svg: themed, title: words(json.head?.text) };
}
