import { Base, h } from "./base";

const css = `
:host { display: block; }
p { padding: 2rem 1.25rem; color: var(--muted); }
:host([loading]) p { font-family: var(--type-mono); }
.quiet { visibility: hidden; }
`;

// <piperun-empty>Nothing ran yet.</piperun-empty> says a list is empty, in
// the caller's words. With loading it says it is still loading, but only
// once the wait has lasted delay milliseconds (400 by default), so a quick
// answer never flashes.
export class PiperunEmpty extends Base {
  static observedAttributes = ["loading", "delay"];
  #p = h("p", { part: "text" }, h("slot"));
  #timer: ReturnType<typeof setTimeout> | undefined;
  #slow = false;

  constructor() {
    super(css);
    this.root.append(this.#p);
  }

  get loading(): boolean {
    return this.hasAttribute("loading");
  }
  set loading(v: boolean) {
    this.toggleAttribute("loading", v);
  }

  get delay(): number {
    return Math.max(0, this.num("delay", 400));
  }
  set delay(v: number) {
    this.setAttribute("delay", String(v));
  }

  disconnectedCallback(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  protected render(): void {
    if (!this.loading) {
      clearTimeout(this.#timer);
      this.#timer = undefined;
      this.#slow = false;
    } else if (!this.#slow && this.#timer === undefined) {
      this.#timer = setTimeout(() => {
        this.#slow = true;
        this.render();
      }, this.delay);
    }
    if (this.loading) this.#p.setAttribute("aria-busy", "true");
    else this.#p.removeAttribute("aria-busy");
    this.#p.classList.toggle("quiet", this.loading && !this.#slow);
  }
}
