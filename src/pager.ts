import { Base, h } from "./base";

const css = `
:host { display: block; }
nav {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0.75rem;
  padding: 0.75rem 1rem; font-size: 0.875rem; line-height: calc(1.25 / 0.875);
}
nav[hidden] { display: none; }
[part~="summary"] { text-align: center; }
button {
  min-height: var(--target, 2.75rem); min-width: 6rem; border: 2px solid currentColor;
  padding-inline: 0.75rem; font-weight: 600;
}
button:disabled { border-color: var(--line); color: var(--muted); }
`;

export type PageEvent = CustomEvent<{ page: number }>;

// <piperun-pager page="1" pages="3" label="Runs, by page" previous="Previous"
// next="Next" summary="Page 1 of 3">: moves between a list's pages. Every
// word is the caller's. A move sends piperun-page with the new page
// (counted from 1); unless cancelled, the pager shows it.
export class PiperunPager extends Base {
  static observedAttributes = ["page", "pages", "label", "previous", "next", "summary"];
  #nav = h("nav");
  #prev = h("button", { type: "button", part: "button previous" });
  #next = h("button", { type: "button", part: "button next" });
  #where = h("span", { "aria-live": "polite", part: "summary" });

  constructor() {
    super(css);
    this.#nav.append(this.#prev, this.#where, this.#next);
    this.root.append(this.#nav);
    this.#prev.addEventListener("click", () => this.#go(this.page - 1));
    this.#next.addEventListener("click", () => this.#go(this.page + 1));
  }

  get page(): number {
    return Math.min(Math.max(1, Math.trunc(this.num("page", 1))), this.pages);
  }
  set page(v: number) {
    this.setAttribute("page", String(v));
  }

  get pages(): number {
    return Math.max(1, Math.trunc(this.num("pages", 1)));
  }
  set pages(v: number) {
    this.setAttribute("pages", String(v));
  }

  #go(page: number): void {
    const to = Math.min(Math.max(1, page), this.pages);
    if (to === this.page) return;
    if (this.emit("piperun-page", { page: to }, true)) this.page = to;
  }

  protected render(): void {
    const page = this.page;
    const pages = this.pages;
    this.#nav.hidden = pages <= 1;
    this.#nav.setAttribute("aria-label", this.getAttribute("label") ?? "");
    this.#prev.textContent = this.getAttribute("previous") ?? "";
    this.#next.textContent = this.getAttribute("next") ?? "";
    this.#where.textContent = this.getAttribute("summary") ?? "";
    this.#prev.disabled = page <= 1;
    this.#next.disabled = page >= pages;
  }
}
