// The page's own Graphviz, in a worker of its own, as an app that carries
// Graphviz would draw dot blocks.
import { instance } from "@viz-js/viz";

const viz = instance();

addEventListener(
  "message",
  async (e: MessageEvent<{ id: number; source: string; ink: string; font: string }>) => {
    const { id, source, ink, font } = e.data;
    try {
      const svg = (await viz).renderString(source, {
        format: "svg",
        graphAttributes: { bgcolor: "transparent", fontname: font, fontcolor: ink, color: ink },
        nodeAttributes: { fontname: font, fontcolor: ink, color: ink },
        edgeAttributes: { fontname: font, fontcolor: ink, color: ink },
      });
      postMessage({ id, svg });
    } catch (err) {
      postMessage({ id, error: String(err) });
    }
  },
);
