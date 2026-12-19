import { Base, h, reflect } from "./base";

// How wide the fade is at an end of the row with more tabs past it, in pixels.
const fade = 24;

// The page's own rules win over slotted ones for normal declarations, a
// reset among them, so the tab's box is !important: the page gives the
// words, the row the look.
const css = `
:host { display: block; background: var(--bg); }
:host([sticky]) { position: sticky; top: var(--bar-h, 0px); z-index: 30; }
nav {
  display: flex; gap: 0.125rem; padding-inline: 0.25rem;
  overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: none;
  box-shadow: inset 0 -2px 0 var(--line);
}
nav::-webkit-scrollbar { display: none; }
nav[data-fade] {
  --fade-mask: linear-gradient(to right, transparent, #000 var(--fade-left, 0px),
    #000 calc(100% - var(--fade-right, 0px)), transparent);
  -webkit-mask-image: var(--fade-mask); mask-image: var(--fade-mask);
}
::slotted(*) {
  display: inline-flex !important; flex-shrink: 0 !important; align-items: center !important;
  gap: 0.25rem !important; min-height: var(--target, 2.75rem) !important;
  margin: 0 !important; padding: 0 0.25rem !important;
  border: 0 solid transparent !important; border-bottom-width: 3px !important;
  white-space: nowrap !important; font-size: 0.84rem; font-weight: 600;
  color: var(--muted); text-decoration: none;
}
::slotted(:hover) { color: var(--fg); }
::slotted([aria-current="page"]), ::slotted([aria-current="true"]) {
  border-bottom-color: var(--accent, var(--fg)) !important; color: var(--fg) !important;
}
@media (min-width: 900px) {
  nav { gap: 0.25rem; padding-inline: 0.75rem; }
  ::slotted(*) { gap: 0.375rem !important; padding: 0 0.5rem !important; }
}
`;

// <piperun-nav-tabs label="Repository" sticky>
//   <a href="/o/r" aria-current="page">Code</a>
//   <a href="/o/r/pulls">Pull requests <span>3</span></a>
// </piperun-nav-tabs>
// A row of tabs that are links to pages, in piperun-tabs' look; the page
// marks the current one aria-current="page". The row never wraps and never
// scrolls up or down: tabs wider than it scroll sideways, an end with more
// tabs past it fades out, and the current tab is kept clear of the fade by
// moving the row alone, never the page. sticky keeps the row under the
// app shell's bar as the page scrolls (top: var(--bar-h)), and keeps
// --tabs-h on the page's root at its height, for what sticks below it.
export class PiperunNavTabs extends Base {
  static observedAttributes = ["label", "sticky"];
  #nav = h("nav", { part: "row" }, h("slot"));
  #resize: ResizeObserver | null = null;
  #watch: MutationObserver | null = null;
  #shown: Element | null = null;
  #words = "";
  // published is whether this row set --tabs-h, so only it takes it away.
  #published = false;

  constructor() {
    super(css);
    this.root.append(this.#nav);
    this.#nav.addEventListener("scroll", () => this.#measure(), { passive: true });
    this.#nav.querySelector("slot")?.addEventListener("slotchange", () => this.#update());
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === "function" && !this.#resize) {
      this.#resize = new ResizeObserver(() => {
        this.#publish();
        this.#measure();
      });
      this.#resize.observe(this);
      this.#resize.observe(this.#nav);
    }
    if (typeof MutationObserver === "function" && !this.#watch) {
      this.#watch = new MutationObserver(() => this.#update());
      this.#watch.observe(this, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-current"],
      });
    }
  }

  disconnectedCallback(): void {
    this.#resize?.disconnect();
    this.#resize = null;
    this.#watch?.disconnect();
    this.#watch = null;
    if (this.#published) document.documentElement.style.removeProperty("--tabs-h");
    this.#published = false;
  }

  get tabs(): HTMLElement[] {
    return [...this.children].filter((el): el is HTMLElement => el instanceof HTMLElement);
  }

  get current(): HTMLElement | undefined {
    return this.tabs.find((t) => {
      const v = t.getAttribute("aria-current");
      return v !== null && v !== "false";
    });
  }

  // update scrolls the current tab into view when it, or the tabs' words,
  // changed: reading the layout on every draw would slow a long page.
  #update(): void {
    const current = this.current ?? null;
    const words = this.textContent ?? "";
    if (current !== this.#shown || words !== this.#words) {
      this.#shown = current;
      this.#words = words;
      this.#reveal(current);
    }
    this.#measure();
  }

  // reveal scrolls the row, and only the row, so the tab sits clear of the fades.
  #reveal(tab: Element | null): void {
    const row = this.#nav;
    if (!tab || row.scrollWidth <= row.clientWidth) return;
    const box = row.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    if (at.left < box.left + fade) row.scrollLeft -= box.left + fade - at.left;
    else if (at.right > box.right - fade) row.scrollLeft += at.right - (box.right - fade);
  }

  // measure fades out each end of the row that has tabs past it.
  #measure(): void {
    const row = this.#nav;
    const rtl = getComputedStyle(row).direction === "rtl";
    // scrollLeft counts from the start edge: down from 0 in right to left.
    const fromStart = Math.abs(row.scrollLeft);
    const start = fromStart > 1;
    const end = fromStart + row.clientWidth < row.scrollWidth - 1;
    const left = rtl ? end : start;
    const right = rtl ? start : end;
    row.toggleAttribute("data-fade", left || right);
    row.style.setProperty("--fade-left", left ? `${fade}px` : "0px");
    row.style.setProperty("--fade-right", right ? `${fade}px` : "0px");
  }

  #publish(): void {
    if (!this.isConnected) return;
    const root = document.documentElement.style;
    if (this.hasAttribute("sticky")) {
      root.setProperty("--tabs-h", `${this.getBoundingClientRect().height}px`);
      this.#published = true;
    } else if (this.#published) {
      root.removeProperty("--tabs-h");
      this.#published = false;
    }
  }

  protected render(): void {
    reflect(this.#nav, "aria-label", this.getAttribute("label"));
    this.#publish();
    this.#update();
  }
}
