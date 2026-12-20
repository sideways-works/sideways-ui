import { Base, h, reflect, upgrade } from "./base";

const css = `
:host { display: block; }
:host([shape="block"]) { height: var(--skeleton-height, 4rem); }
.lines { display: flex; flex-direction: column; }
.quiet { visibility: hidden; }
.line { display: flex; align-items: center; height: 1.5em; height: 1lh; }
.line:last-child:not(:only-child) { width: 60%; }
.bar { width: 100%; height: 0.75em; }
:host([shape="block"]) .lines, :host([shape="block"]) .line { height: 100%; width: 100%; }
:host([shape="block"]) .bar { height: 100%; }
.bar {
  --ground: color-mix(in srgb, var(--fg) 12%, var(--bg));
  background: var(--ground) linear-gradient(90deg, var(--ground) 30%,
    color-mix(in srgb, var(--fg) 4%, var(--bg)) 50%, var(--ground) 70%) 0 0 / 300% 100%;
  animation: shimmer 1.6s linear infinite;
}
:host(:dir(rtl)) .bar { animation-direction: reverse; }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) { .bar { background: var(--ground); } }
@media (forced-colors: active) { .bar { forced-color-adjust: none; background: GrayText; } }
`;

export type SkeletonShape = "text" | "block";

// <piperun-skeleton lines="3"></piperun-skeleton> holds the place of
// something still loading: lines of text, the last one shorter, in the
// text's own size and rhythm, or with shape="block" a box as tall as
// --skeleton-height (4rem unless set; width and height from the page work
// too). It shows only once the wait has lasted delay milliseconds (400 by
// default), so a quick answer never flashes, and keeps its room meanwhile.
// It says nothing to assistive technology: mark the region it stands in
// aria-busy and say it is loading there, in the page's words.
export class PiperunSkeleton extends Base {
  static observedAttributes = ["lines", "shape", "delay"];
  #lines = h("div", { class: "lines quiet", part: "lines" });
  #timer: ReturnType<typeof setTimeout> | undefined;
  #slow = false;

  constructor() {
    super(css);
    this.root.append(this.#lines);
    upgrade(this, ["lines", "shape", "delay"]);
  }

  get lines(): number {
    return Math.min(50, Math.max(1, Math.floor(this.num("lines", 1))));
  }
  set lines(v: number) {
    reflect(this, "lines", v);
  }

  get shape(): SkeletonShape {
    return this.getAttribute("shape") === "block" ? "block" : "text";
  }
  set shape(v: SkeletonShape) {
    reflect(this, "shape", v);
  }

  get delay(): number {
    return Math.max(0, this.num("delay", 400));
  }
  set delay(v: number) {
    reflect(this, "delay", v);
  }

  connectedCallback(): void {
    this.setAttribute("aria-hidden", "true");
    super.connectedCallback();
    if (!this.#slow && this.#timer === undefined) {
      this.#timer = setTimeout(() => {
        this.#slow = true;
        this.render();
      }, this.delay);
    }
  }

  disconnectedCallback(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#slow = false;
  }

  protected render(): void {
    const n = this.shape === "block" ? 1 : this.lines;
    if (this.#lines.childElementCount !== n) {
      this.#lines.replaceChildren(
        ...Array.from({ length: n }, () =>
          h("div", { class: "line", part: "line" }, h("div", { class: "bar", part: "bar" })),
        ),
      );
    }
    this.#lines.classList.toggle("quiet", !this.#slow);
  }
}
