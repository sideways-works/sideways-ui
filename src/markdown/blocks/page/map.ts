import type { Drawn } from "../engines/index";
import type { Figure } from "../figure";
import type { BlockOptions } from "../index";
import type { Theme } from "../theme";
import { esc, num } from "./svg";

type Position = number[];
type Geometry =
  | { type: "Point"; coordinates: Position }
  | { type: "MultiPoint" | "LineString"; coordinates: Position[] }
  | { type: "MultiLineString" | "Polygon"; coordinates: Position[][] }
  | { type: "MultiPolygon"; coordinates: Position[][][] }
  | { type: "GeometryCollection"; geometries: Geometry[] };
type Feature = {
  type: "Feature";
  geometry: Geometry | null;
  properties?: Record<string, unknown> | null;
};

// The most points a map draws.
const maxPoints = 200_000;

// features reads GeoJSON (a geometry, a feature or a collection) or
// TopoJSON (every object of the topology) as features.
async function features(source: string, topo: boolean): Promise<Feature[]> {
  const json = JSON.parse(source);
  if (topo || json?.type === "Topology") {
    const { feature } = await import("topojson-client");
    return Object.values(json.objects ?? {}).flatMap((o) => {
      const f = feature(json, o as never) as unknown as Feature | { features: Feature[] };
      return "features" in f ? f.features : [f];
    });
  }
  if (json?.type === "FeatureCollection") return json.features ?? [];
  if (json?.type === "Feature") return [json];
  return [{ type: "Feature", geometry: json, properties: {} }];
}

// Web Mercator, as tiled maps use: longitude and latitude to the unit square.
const project = ([lon = 0, lat = 0]: Position): [number, number] => {
  const phi = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2];
};

// draw draws a map's shapes over no tiles, or over the app's own tiles
// when it serves them: points as dots, lines as strokes, areas filled.
export async function draw(source: string, t: Theme, o: BlockOptions): Promise<Drawn | Figure> {
  const all = await features(source, source.includes('"Topology"'));
  const shapes: { kind: "point" | "line" | "area"; rings: [number, number][][]; name?: string }[] =
    [];
  let points = 0;
  const add = (g: Geometry | null, name?: string) => {
    if (!g) return;
    const line = (c: Position[]) => {
      points += c.length;
      if (points > maxPoints) throw new Error("the map has too many points");
      return c.map(project);
    };
    switch (g.type) {
      case "Point":
        shapes.push({ kind: "point", rings: [line([g.coordinates])], name });
        break;
      case "MultiPoint":
        for (const c of g.coordinates) shapes.push({ kind: "point", rings: [line([c])], name });
        break;
      case "LineString":
        shapes.push({ kind: "line", rings: [line(g.coordinates)], name });
        break;
      case "MultiLineString":
        shapes.push({ kind: "line", rings: g.coordinates.map(line), name });
        break;
      case "Polygon":
        shapes.push({ kind: "area", rings: g.coordinates.map(line), name });
        break;
      case "MultiPolygon":
        for (const p of g.coordinates) shapes.push({ kind: "area", rings: p.map(line), name });
        break;
      case "GeometryCollection":
        for (const c of g.geometries ?? []) add(c, name);
        break;
    }
  };
  const names: string[] = [];
  for (const f of all) {
    const p = f.properties ?? {};
    const name = [p.name, p.title, p.NAME].find((v): v is string => typeof v === "string");
    if (name && names.length < 40 && !names.includes(name)) names.push(name);
    add(f.geometry, name);
  }
  if (!shapes.length) throw new Error("the map has no shapes");

  let [x0, y0, x1, y1] = [1, 1, 0, 0];
  for (const s of shapes) {
    for (const r of s.rings) {
      for (const [x, y] of r) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  // a lone point or a tiny area still shows its surroundings
  const least = 0.0005;
  if (x1 - x0 < least) [x0, x1] = [(x0 + x1) / 2 - least / 2, (x0 + x1) / 2 + least / 2];
  if (y1 - y0 < least) [y0, y1] = [(y0 + y1) / 2 - least / 2, (y0 + y1) / 2 + least / 2];
  const width = 800;
  const pad = 24;
  const span = Math.max(x1 - x0, ((y1 - y0) * width) / 600);
  const scale = (width - 2 * pad) / span;
  const height = Math.max(200, Math.min(600, (y1 - y0) * scale + 2 * pad));
  const ox = (x0 + x1) / 2 - width / 2 / scale;
  const oy = (y0 + y1) / 2 - height / 2 / scale;
  const at = ([x, y]: [number, number]) => `${num((x - ox) * scale)} ${num((y - oy) * scale)}`;

  const body = shapes
    .map((s) => {
      const title = s.name ? `<title>${esc(s.name)}</title>` : "";
      if (s.kind === "point") {
        const [x, y] = at(s.rings[0]?.[0] ?? [0, 0]).split(" ");
        return `<circle cx="${x}" cy="${y}" r="9" fill="${t.accent}" stroke="${t.bg}" stroke-width="3">${title}</circle>`;
      }
      const d = s.rings
        .map(
          (r) =>
            r.map((p, i) => `${i ? "L" : "M"}${at(p)}`).join(" ") + (s.kind === "area" ? " Z" : ""),
        )
        .join(" ");
      return s.kind === "area"
        ? `<path d="${d}" fill="${t.accent}" fill-opacity="0.25" fill-rule="evenodd" stroke="${t.accent}" stroke-width="2" stroke-linejoin="round">${title}</path>`
        : `<path d="${d}" fill="none" stroke="${t.accent}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${title}</path>`;
    })
    .join("");
  const ground = o.tiles
    ? ""
    : `<rect width="${width}" height="${num(height)}" fill="${t.panel}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${num(height)}" width="${width}" height="${num(height)}">${ground}${body}</svg>`;
  if (!o.tiles) return { svg, title: names.join(", ") || undefined };

  const { sanitizeSVG } = await import("../sanitize");
  const graphic = sanitizeSVG(svg);
  if (!graphic) throw new Error("the map drew nothing");
  graphic.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  return {
    graphic: framed(graphic, tiles(o.tiles, scale, ox, oy, width, height), width, height),
    title: names.join(", ") || undefined,
    words: names,
  };
}

// tiles lays the app's tiles under the shapes, at the zoom whose tiles come
// closest to 256 pixels at the drawing's width.
function tiles(template: string, scale: number, ox: number, oy: number, w: number, h: number) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${num(h)}`);
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  const z = Math.max(0, Math.min(19, Math.round(Math.log2(scale / 256))));
  const n = 2 ** z;
  const size = scale / n;
  for (let x = Math.floor(ox * n); x <= Math.floor((ox + w / scale) * n); x++) {
    for (
      let y = Math.max(0, Math.floor(oy * n));
      y <= Math.min(n - 1, Math.floor((oy + h / scale) * n));
      y++
    ) {
      const tx = ((x % n) + n) % n;
      const img = document.createElementNS(ns, "image");
      img.setAttribute(
        "href",
        template.replace("{z}", String(z)).replace("{x}", String(tx)).replace("{y}", String(y)),
      );
      img.setAttribute("x", String(num((x / n - ox) * scale)));
      img.setAttribute("y", String(num((y / n - oy) * scale)));
      img.setAttribute("width", String(num(size + 0.5)));
      img.setAttribute("height", String(num(size + 0.5)));
      svg.append(img);
    }
  }
  return svg;
}

function framed(shapes: SVGSVGElement, under: SVGSVGElement, w: number, h: number): HTMLElement {
  const frame = document.createElement("div");
  frame.style.cssText = `position:relative;width:100%;max-width:${w}px;aspect-ratio:${w}/${num(h)};margin-inline:auto`;
  frame.append(under, shapes);
  return frame;
}
