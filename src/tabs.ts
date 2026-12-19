import { Base, h, reflect } from "./base";

const css = `
:host { display: flex; flex-direction: column; min-height: 0; }
[role="tablist"] {
  display: flex; gap: 0.25rem; box-shadow: inset 0 -2px 0 var(--line);
  padding-inline: 0.75rem; overflow-x: auto; overflow-y: hidden;
  overscroll-behavior-x: contain; scrollbar-width: none;
}
[role="tablist"]::-webkit-scrollbar { display: none; }
[role="tablist"][data-fade] {
  --fade-mask: linear-gradient(to right, transparent, #000 var(--fade-left, 0px),
    #000 calc(100% - var(--fade-right, 0px)), transparent);
  -webkit-mask-image: var(--fade-mask); mask-image: var(--fade-mask);
}
::slotted([slot="tab"]) {
  display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center; gap: 0.375rem;
  min-width: var(--target, 2.75rem); margin: 0; min-height: var(--target, 2.75rem); border: 0 solid transparent; border-bottom-width: 3px;
  background: transparent; padding-inline: 0.5rem; font: inherit; font-size: 13.5px;
  font-weight: 600; color: var(--muted); cursor: pointer; white-space: nowrap;
}
::slotted([slot="tab"][aria-selected="true"]) { border-bottom-color: var(--accent, var(--fg)); color: var(--fg); }
.panels { display: flex; flex-direction: column; min-height: 0; flex: 1; }
`;

// How wide the fade is at an end of the row with more tabs past it, in pixels.
const fade = 24;

export type SelectEvent = CustomEvent<{ value: string }>;

let next = 0;

// <piperun-tabs label="Job" selected="settings">
//   <button slot="tab" value="settings">Settings</button>
//   <section slot="panel" data-tab="settings">…</section>
// </piperun-tabs>
// Tabs and panels are the caller's; the element gives them their roles,
// shows the selected panel and moves with the arrow keys (mirrored right
// to left), Home and End. A choice sends piperun-select with the tab's
// value; unless cancelled, the element shows it. A tab's icon (or
// data-icon) attribute puts that icon before its label; a tab with only an
// icon needs its own aria-label. The row never wraps and never scrolls up
// or down: tabs wider than it scroll sideways, an end with more tabs past
// it fades out, and the selected tab is kept clear of the fade.
export class PiperunTabs extends Base {
  static observedAttributes = ["selected", "label"];
  #list = h("div", { role: "tablist", part: "tablist" }, h("slot", { name: "tab" }));
  #id = `piperun-tabs-${++next}`;
  #shown = "";
  #resize: ResizeObserver | null = null;

  constructor() {
    super(css);
    this.root.append(
      this.#list,
      h("div", { class: "panels", part: "panels" }, h("slot", { name: "panel" })),
    );
    for (const s of this.root.querySelectorAll("slot")) {
      s.addEventListener("slotchange", () => this.render());
    }
    this.addEventListener("click", (e) => {
      const tab = this.tabs.find((t) => t.contains(e.target as Node));
      if (tab) this.#choose(tab);
    });
    this.addEventListener("keydown", (e) => this.#key(e));
    this.#list.addEventListener("scroll", () => this.#measure(), { passive: true });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === "function" && !this.#resize) {
      this.#resize = new ResizeObserver(() => {
        this.#reveal();
        this.#measure();
      });
      this.#resize.observe(this.#list);
    }
  }

  disconnectedCallback(): void {
    this.#resize?.disconnect();
    this.#resize = null;
  }

  get tabs(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(':scope > [slot="tab"]')];
  }

  get panels(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(':scope > [slot="panel"]')];
  }

  get selected(): string {
    const s = this.getAttribute("selected");
    const tabs = this.tabs;
    return s !== null && tabs.some((t) => value(t) === s) ? s : value(tabs[0]);
  }
  set selected(v: string) {
    reflect(this, "selected", v);
  }

  #choose(tab: HTMLElement): void {
    const v = value(tab);
    if (v === this.selected) return;
    if (this.emit("piperun-select", { value: v }, true)) this.selected = v;
  }

  #key(e: KeyboardEvent): void {
    const tabs = this.tabs;
    const at = tabs.findIndex((t) => t === e.target || t.contains(e.target as Node));
    if (at < 0) return;
    const rtl = this.closest("[dir]")?.getAttribute("dir") === "rtl";
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
    };
    let to: number;
    if (e.key in step) to = (at + (step[e.key] ?? 0) + tabs.length) % tabs.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = tabs.length - 1;
    else return;
    e.preventDefault();
    const tab = tabs[to];
    if (!tab) return;
    // Focus would scroll the page to the tab too; only the row moves.
    tab.focus({ preventScroll: true });
    this.#choose(tab);
    this.#reveal(tab);
    this.#measure();
  }

  // reveal scrolls the row, and only the row, so the tab (the selected one
  // unless given) sits clear of the fades.
  #reveal(tab = this.tabs.find((t) => value(t) === this.selected)): void {
    const list = this.#list;
    if (!tab || list.scrollWidth <= list.clientWidth) return;
    const row = list.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    if (at.left < row.left + fade) list.scrollLeft -= row.left + fade - at.left;
    else if (at.right > row.right - fade) list.scrollLeft += at.right - (row.right - fade);
  }

  // measure fades out each end of the row that has tabs past it.
  #measure(): void {
    const list = this.#list;
    const rtl = getComputedStyle(list).direction === "rtl";
    // scrollLeft counts from the start edge: down from 0 in right to left.
    const fromStart = Math.abs(list.scrollLeft);
    const start = fromStart > 1;
    const end = fromStart + list.clientWidth < list.scrollWidth - 1;
    const left = rtl ? end : start;
    const right = rtl ? start : end;
    list.toggleAttribute("data-fade", left || right);
    list.style.setProperty("--fade-left", left ? `${fade}px` : "0px");
    list.style.setProperty("--fade-right", right ? `${fade}px` : "0px");
  }

  protected render(): void {
    const label = this.getAttribute("label");
    if (label) this.#list.setAttribute("aria-label", label);
    else this.#list.removeAttribute("aria-label");
    const selected = this.selected;
    const ids = new Map<string, string>();
    this.tabs.forEach((t, i) => {
      if (!t.id) t.id = `${this.#id}-tab-${i}`;
      ids.set(value(t), t.id);
      const on = value(t) === selected;
      set(t, "role", "tab");
      set(t, "aria-selected", String(on));
      set(t, "tabindex", on ? "0" : "-1");
      tabIcon(t);
    });
    this.panels.forEach((p, i) => {
      if (!p.id) p.id = `${this.#id}-panel-${i}`;
      const v = p.dataset.tab ?? "";
      const tab = ids.get(v);
      set(p, "role", "tabpanel");
      if (tab) {
        set(p, "aria-labelledby", tab);
        const t = this.tabs.find((x) => x.id === tab);
        if (t) set(t, "aria-controls", p.id);
      }
      if (!p.hasAttribute("tabindex")) p.setAttribute("tabindex", "0");
      p.hidden = v !== selected;
    });
    if (selected !== this.#shown) {
      this.#shown = selected;
      this.#reveal();
    }
    this.#measure();
  }
}

function value(t: HTMLElement | undefined): string {
  return t?.getAttribute("value") ?? t?.dataset.tab ?? t?.textContent?.trim() ?? "";
}

// tabIcon keeps a tab's icon, the tab's first child, in step with its attribute.
function tabIcon(t: HTMLElement): void {
  const name = t.getAttribute("icon") ?? t.dataset.icon ?? "";
  let icon = t.querySelector<HTMLElement>(":scope > piperun-icon[data-tab-icon]");
  if (!name) {
    icon?.remove();
    return;
  }
  if (!icon) {
    icon = document.createElement("piperun-icon");
    icon.dataset.tabIcon = "";
    icon.setAttribute("size", "16");
    t.prepend(icon);
  }
  set(icon, "name", name);
}

function set(el: Element, name: string, v: string): void {
  if (el.getAttribute(name) !== v) el.setAttribute(name, v);
}
