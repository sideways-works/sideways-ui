import { Base, upgrade } from "./base";

const css = `
:host { display: inline-block; width: 150px; height: 24px; }
svg {
  width: 100%; height: 100%;
  background-color: var(--line);
  background-color: color-mix(in oklab, var(--line) 40%, transparent);
}
`;

const NS = "http://www.w3.org/2000/svg";

// <piperun-spark label="CPU, last 15 minutes" max="8" values="1 2 3">: a
// small line of recent values over the whole range up to max; the number
// beside it carries the meaning. limit draws a dashed line at a limit.
export class PiperunSpark extends Base {
  static observedAttributes = ["values", "max", "limit", "color", "label"];
  #values: number[] | null = null;

  constructor() {
    super(css);
    upgrade(this, ["values", "max", "limit", "color", "label"]);
  }

  get values(): number[] {
    if (this.#values) return this.#values;
    return (this.getAttribute("values") ?? "")
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
      .filter(Number.isFinite);
  }
  set values(v: number[]) {
    this.#values = v;
    if (this.isConnected) this.render();
  }

  get max(): number {
    return this.num("max", 0);
  }
  set max(v: number) {
    this.setAttribute("max", String(v));
  }

  get limit(): number | undefined {
    return this.hasAttribute("limit") ? this.num("limit", 0) : undefined;
  }
  set limit(v: number | undefined) {
    if (v === undefined) this.removeAttribute("limit");
    else this.setAttribute("limit", String(v));
  }

  get color(): string {
    return this.getAttribute("color") ?? "var(--fg)";
  }
  set color(v: string) {
    this.setAttribute("color", v);
  }

  get label(): string {
    return this.getAttribute("label") ?? "";
  }
  set label(v: string) {
    this.setAttribute("label", v);
  }

  protected render(): void {
    const values = this.values;
    const max = this.max;
    if (values.length < 2 || max <= 0) {
      this.root.replaceChildren();
      return;
    }
    const w = 150;
    const ht = 24;
    const y = (v: number) => (ht - 2 - (Math.min(v, max) / max) * (ht - 4)).toFixed(1);
    const pts = values
      .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${y(v)}`)
      .join(" ");
    const svg = el("svg", {
      viewBox: `0 0 ${w} ${ht}`,
      preserveAspectRatio: "none",
      role: "img",
      "aria-label": this.label,
    });
    // The frame is the whole capacity, so a quiet worker reads as low, not flat.
    svg.append(
      el("polygon", {
        points: `0,${ht - 1} ${pts} ${w},${ht - 1}`,
        fill: this.color,
        "fill-opacity": "0.25",
      }),
    );
    const limit = this.limit;
    if (limit !== undefined) {
      svg.append(
        el("line", {
          x1: "0",
          x2: String(w),
          y1: y(limit),
          y2: y(limit),
          stroke: "var(--fail)",
          "stroke-dasharray": "4 3",
          "vector-effect": "non-scaling-stroke",
        }),
      );
    }
    svg.append(
      el("polyline", {
        points: pts,
        fill: "none",
        stroke: this.color,
        "stroke-width": "2",
        "vector-effect": "non-scaling-stroke",
      }),
    );
    this.root.replaceChildren(svg);
  }
}

function el(tag: string, attrs: Record<string, string>): SVGElement {
  const e = document.createElementNS(NS, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
