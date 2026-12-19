import uPlot from "uplot";
import uplotCSS from "uplot/dist/uPlot.min.css?inline";
import { Base, h, reflect, upgrade } from "./base";

export type Line = {
  label: string;
  values: (number | null)[];
  // A colour, a var(--token) or "fg" for the text colour.
  color: string;
  dash?: number[];
};

export type ZoomEvent = CustomEvent<{ from: number; to: number }>;

const css = `
${uplotCSS}
:host { display: block; position: relative; min-width: 0; }
figure { position: relative; min-width: 0; }
figcaption { margin-bottom: 0.25rem; font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
.title { font-weight: 600; }
.capacity { color: var(--muted); }
.capacity::before { content: " · "; }
.capacity:empty { display: none; }
.plot {
  width: 100%;
  background-color: var(--line);
  background-color: color-mix(in oklab, var(--line) 40%, transparent);
}
.plot .u-select { border-inline: 2px solid var(--fg); }
.ends {
  display: flex; justify-content: space-between; gap: 1rem; margin-top: 0.25rem;
  font-size: 0.75rem; color: var(--muted); font-variant-numeric: tabular-nums;
}
.ends[hidden] { display: none; }
.tip {
  pointer-events: none; position: absolute; top: 2rem; z-index: 20; min-width: 10rem;
  border: 2px solid var(--fg); background: var(--panel); padding: 0.375rem 0.625rem;
  font-size: 0.75rem; line-height: calc(1 / 0.75); box-shadow: 4px 4px 0 var(--stack1);
}
`;

// nice are the steps a glance reads easily: 1, 2, 5 at every power of ten,
// and the quarter hours, minutes and hours of a duration in seconds.
const nice = [15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];

// niceStep is the largest easily read step at most half of top.
function niceStep(top: number): number {
  if (!(top > 0)) return 0;
  const half = top / 2;
  let best = 0;
  for (let p = 10 ** Math.floor(Math.log10(half)) / 10; p <= half; p *= 10) {
    for (const m of [1, 2, 5]) if (m * p <= half) best = Math.max(best, m * p);
  }
  for (const n of nice) if (n <= half) best = Math.max(best, n);
  return best;
}

// touched is the chart a finger last picked: only it shows its values.
let touched: PiperunChart | null = null;

const atISO = (s: number) => new Date(s * 1000).toISOString();

const props = ["x", "lines", "format", "at", "tick", "range", "floor", "ceiling", "sync"] as const;

// <piperun-chart label="CPU busy, in cores" capacity="of 8 cores">: a quiet
// filled chart over wall-clock time. At rest it shows only its shape;
// hovering shows the axes, a crosshair every chart sharing sync follows,
// and the values at that moment. Dragging across it picks a range
// (piperun-zoom); a double click asks to zoom back out (piperun-reset). On
// a touch screen, which never hovers, the axes always show and a tap or a
// slide shows the values. With the axes attribute the chart is one read at
// a glance: the values axis always shows two or three easily read marks,
// and under the plot only the first and the last moment are named. Data
// and formatting are properties: x (Unix seconds), lines, range, format,
// at, tick, floor, ceiling.
export class PiperunChart extends Base {
  static observedAttributes = ["label", "capacity", "sync", "floor", "ceiling", "axes"];

  #x: number[] = [];
  #lines: Line[] = [];
  #format: (v: number) => string = String;
  #at: (seconds: number) => string = atISO;
  #tick: ((seconds: number) => string) | undefined;
  #range: [number, number] | undefined;

  // x are Unix seconds.
  get x(): number[] {
    return this.#x;
  }
  // React sets null or undefined where a prop is taken away: back to none.
  set x(v: number[] | null | undefined) {
    this.#x = v ?? [];
    this.update();
  }

  get lines(): Line[] {
    return this.#lines;
  }
  set lines(v: Line[] | null | undefined) {
    this.#lines = v ?? [];
    this.update();
  }

  // format names a value with its unit.
  get format(): (v: number) => string {
    return this.#format;
  }
  set format(v: ((v: number) => string) | null | undefined) {
    this.#format = v ?? String;
  }

  // at names a moment as the page does; tick an axis mark, shorter.
  get at(): (seconds: number) => string {
    return this.#at;
  }
  set at(v: ((seconds: number) => string) | null | undefined) {
    this.#at = v ?? atISO;
  }

  get tick(): ((seconds: number) => string) | undefined {
    return this.#tick;
  }
  set tick(v: ((seconds: number) => string) | null | undefined) {
    this.#tick = v ?? undefined;
  }

  // range is the shown span, so an empty stretch reads as empty.
  get range(): [number, number] | undefined {
    return this.#range;
  }
  set range(v: [number, number] | null | undefined) {
    this.#range = v ?? undefined;
    this.update();
  }

  #title = h("span", { class: "title", part: "title" });
  #capacity = h("span", { class: "capacity", part: "capacity" });
  #box = h("div", { class: "plot", dir: "ltr", role: "img", part: "plot" });
  #tip = h("div", { class: "tip", "data-tip": "", hidden: true, part: "tip" });
  // time runs left to right on every page, as in the plot above it
  #ends = h("div", { class: "ends", part: "ends", dir: "ltr", hidden: true }, h("span"), h("span"));
  #plot: uPlot | null = null;
  #built = "";
  #queued = false;
  #watch: MutationObserver | null = null;
  #scheme: MediaQueryList | null = null;
  #resize: ResizeObserver | null = null;

  constructor() {
    super(css);
    this.root.append(
      h(
        "figure",
        { part: "figure" },
        h("figcaption", {}, this.#title, this.#capacity),
        this.#box,
        this.#ends,
        this.#tip,
      ),
    );
    upgrade(this, props);
  }

  get sync(): string {
    return this.getAttribute("sync") ?? "piperun-timeline";
  }
  set sync(v: string | null) {
    reflect(this, "sync", v);
  }

  get floor(): number {
    return this.num("floor", 0);
  }
  set floor(v: number | null) {
    reflect(this, "floor", v);
  }

  get ceiling(): number | undefined {
    const v = this.num("ceiling", 0);
    return v > 0 ? v : undefined;
  }
  set ceiling(v: number | null | undefined) {
    reflect(this, "ceiling", v);
  }

  override connectedCallback(): void {
    this.render();
    this.#watch = new MutationObserver(() => this.update());
    this.#watch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    this.#scheme = matchMedia("(prefers-color-scheme: dark)");
    this.#scheme.addEventListener("change", this.#onScheme);
    this.update();
  }

  disconnectedCallback(): void {
    this.#watch?.disconnect();
    this.#scheme?.removeEventListener("change", this.#onScheme);
    this.#destroy();
  }

  #onScheme = () => this.update();

  // update redraws on the next microtask, rebuilding the plot only when
  // the series, the sync key or the theme changed.
  update(): void {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => {
      this.#queued = false;
      if (!this.isConnected) return;
      const key = [
        this.lines.length,
        this.sync,
        document.documentElement.dataset.theme ?? "",
        this.#scheme?.matches ?? "",
        this.hasAttribute("axes"),
      ].join("|");
      if (!this.#plot || key !== this.#built) {
        this.#destroy();
        this.#build();
        this.#built = key;
      }
      this.#plot?.setData(this.#data());
      this.#nameEnds();
      const r = this.range;
      if (r) this.#plot?.setScale("x", { min: r[0], max: r[1] });
    });
  }

  protected render(): void {
    const label = this.getAttribute("label") ?? "";
    this.#title.textContent = label;
    this.#box.setAttribute("aria-label", label);
    this.#capacity.textContent = this.getAttribute("capacity") ?? "";
    if (this.isConnected && this.#plot) this.update();
  }

  hideTip(): void {
    this.#tip.hidden = true;
  }

  // nameEnds names the first and the last moment under a chart read at a
  // glance, lined up with the plot.
  #nameEnds(): void {
    const glance = this.hasAttribute("axes");
    this.#ends.hidden = !glance;
    if (!glance || !this.#plot) return;
    const [first, last] = [this.x[0], this.x.at(-1)];
    const [a, b] = Array.from(this.#ends.children);
    const name = this.tick ?? this.at;
    if (a) a.textContent = first === undefined ? "" : name(first);
    if (b) b.textContent = last === undefined || last === first ? "" : name(last);
    this.#ends.style.paddingLeft = `${this.#plot.over.offsetLeft}px`;
  }

  #data(): uPlot.AlignedData {
    return [this.x, ...this.lines.map((l) => l.values)] as uPlot.AlignedData;
  }

  #var(name: string): string {
    return getComputedStyle(this).getPropertyValue(name).trim();
  }

  #destroy(): void {
    this.#resize?.disconnect();
    this.#resize = null;
    if (touched === this) touched = null;
    this.#plot?.destroy();
    this.#plot = null;
    this.#built = "";
  }

  #build(): void {
    const el = this.#box;
    const ink = this.#var("--fg");
    const muted = this.#var("--muted");
    const colour = (c: string) =>
      c === "fg" ? ink : c.startsWith("var(") ? this.#var(c.slice(4, -1)) : c;
    // At rest the axes draw in no colour, keeping their room so nothing
    // moves; the hovered chart draws them, and every chart on a touch screen.
    const touch = matchMedia("(hover: none)").matches;
    let hovered = false;
    // the axes attribute rebuilds the plot: React sets it after the chart is built
    const glance = this.hasAttribute("axes");
    const shown = () => (hovered || touch || glance ? muted : "transparent");
    const axis = {
      stroke: shown,
      grid: { stroke: `${muted}22`, width: 1 },
      ticks: { show: false },
      // A canvas can't read CSS variables: the family is resolved here.
      font: `12px ${this.#var("--type-sans") || "sans-serif"}`,
    };
    const tip = this.#tip;

    // explain shows the values at idx, beside left, or hides them.
    const explain = (p: uPlot, idx: number | null | undefined, left: number) => {
      if (idx == null || left < 0) {
        tip.hidden = true;
        return;
      }
      const rows = this.lines.map((l, i) => {
        const v = p.data[i + 1]?.[idx];
        const mark = h("span", {}, "■");
        mark.style.color = colour(l.color);
        return h("div", {}, mark, ` ${l.label} `, h("b", {}, v == null ? "–" : this.format(v)));
      });
      tip.replaceChildren(h("div", { class: "mono" }, this.at(p.data[0][idx] ?? 0)), ...rows);
      tip.hidden = false;
      const flip = left > p.over.clientWidth / 2;
      tip.style.left = flip ? "" : `${left + 16}px`;
      tip.style.right = flip ? `${p.over.clientWidth - left + 16}px` : "";
    };

    const u = new uPlot(
      {
        width: el.clientWidth,
        height: 120,
        // with no time axis under it, the lowest value mark keeps its room
        padding: [8, 4, glance ? 8 : 0, 4],
        cursor: {
          // Only the moment is shared; a level line across other charts means nothing.
          y: false,
          sync: { key: this.sync },
          drag: { x: true, y: false, setScale: false },
          points: { size: 6 },
        },
        select: { show: true, left: 0, top: 0, width: 0, height: 0 },
        legend: { show: false },
        scales: {
          x: { time: true, range: (_u, min, max) => this.range ?? [min, max] },
          y: {
            // The frame is the capacity when there is one, so a quiet worker reads as low.
            range: (_u, _min, max) => {
              const floor = this.floor;
              const cap = this.ceiling;
              if (cap) return [floor, Math.max(cap, max)];
              // A series of zeros keeps a readable frame, not one a billionth high.
              return [floor, max > floor ? max * 1.1 : floor + 1];
            },
          },
        },
        axes: [
          {
            ...axis,
            // a chart read at a glance names its ends under the plot instead
            show: !glance,
            space: 80,
            size: 24,
            values: (_u, vals) => vals.map((v) => (this.tick ?? this.at)(v)),
          },
          {
            ...axis,
            // As wide as the widest mark, so a phone's narrow chart keeps its room.
            size: (u, values) => {
              if (!values?.length) return 24;
              const ctx = u.ctx;
              ctx.save();
              // uPlot keeps each axis's font scaled to the screen's pixels.
              ctx.font = (u.axes[1]?.font as unknown as [string] | undefined)?.[0] ?? axis.font;
              const widest = Math.max(...values.map((v) => ctx.measureText(String(v)).width));
              ctx.restore();
              return Math.ceil(widest / devicePixelRatio) + 12;
            },
            // With a capacity, the marks are 0, half and the capacity itself.
            splits: (u) => {
              const top = u.scales.y?.max ?? 0;
              const cap = this.ceiling;
              if (cap) return [0, cap / 2, cap];
              const step = glance ? niceStep(top) : 0;
              if (step > 0) return [0, step, ...(2 * step <= top ? [2 * step] : [])];
              return [0, top / 2, top];
            },
            values: (_u, vals) => {
              // Marks the unit rounds to the same text show once, never as bare numbers.
              const labels = vals.map((v) => this.format(v));
              return labels.map((l, i) => (labels.indexOf(l) === i ? l : ""));
            },
          },
        ],
        series: [
          {},
          ...this.lines.map((l) => ({
            label: l.label,
            stroke: colour(l.color),
            width: 2,
            dash: l.dash,
            fill: l.dash ? undefined : `${colour(l.color)}40`,
            spanGaps: false,
          })),
        ],
        hooks: {
          setCursor: [
            (p) => {
              // On a touch screen the finger's handler explains; uPlot's own mouse handling, which a tap emulates, would hide it again.
              if (touch) return;
              // Only the chart under the pointer explains itself; the others follow its crosshair.
              explain(p, hovered ? p.cursor.idx : null, p.cursor.left ?? -1);
            },
          ],
          setSelect: [
            (p) => {
              if (p.select.width < 4) return;
              const from = p.posToVal(p.select.left, "x");
              const to = p.posToVal(p.select.left + p.select.width, "x");
              p.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
              this.emit("piperun-zoom", { from, to });
            },
          ],
        },
      },
      this.#data(),
      el,
    );

    u.over.addEventListener("dblclick", () => this.emit("piperun-reset", {}));
    if (touch) {
      // A finger moving sideways reads the chart; one moving up or down scrolls the page.
      u.over.style.touchAction = "pan-y";
      const pick = (e: TouchEvent) => {
        const f = e.touches[0];
        if (!f) return;
        const r = u.over.getBoundingClientRect();
        const left = f.clientX - r.left;
        if (touched && touched !== this) touched.hideTip();
        touched = this;
        u.setCursor({ left, top: f.clientY - r.top });
        explain(u, u.posToIdx(left), left);
      };
      u.over.addEventListener("touchstart", pick, { passive: true });
      u.over.addEventListener("touchmove", pick, { passive: true });
    }
    u.over.addEventListener("mouseenter", () => {
      hovered = true;
      u.redraw(false, true);
    });
    u.over.addEventListener("mouseleave", () => {
      hovered = false;
      // A tap's emulated mouse leaves at once; on a touch screen the values stay.
      if (!touch) tip.hidden = true;
      u.redraw(false, true);
    });
    this.#plot = u;

    this.#resize = new ResizeObserver(() => {
      u.setSize({ width: el.clientWidth, height: 120 });
      this.#nameEnds();
    });
    this.#resize.observe(el);
  }
}
