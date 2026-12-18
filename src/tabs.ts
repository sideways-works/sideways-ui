import { Base, h } from "./base";

const css = `
:host { display: flex; flex-direction: column; min-height: 0; }
[role="tablist"] {
  display: flex; gap: 0.25rem; border-bottom: 2px solid var(--line);
  padding-inline: 0.75rem; overflow-x: auto;
}
::slotted([slot="tab"]) {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem;
  min-width: var(--target, 2.75rem); margin: 0 0 -2px; min-height: var(--target, 2.75rem); border: 0 solid transparent; border-bottom-width: 3px;
  background: transparent; padding-inline: 0.5rem; font: inherit; font-size: 13.5px;
  font-weight: 600; color: var(--muted); cursor: pointer; white-space: nowrap;
}
::slotted([slot="tab"][aria-selected="true"]) { border-bottom-color: var(--fg); color: var(--fg); }
.panels { display: flex; flex-direction: column; min-height: 0; flex: 1; }
`;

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
// icon needs its own aria-label.
export class PiperunTabs extends Base {
  static observedAttributes = ["selected", "label"];
  #list = h("div", { role: "tablist", part: "tablist" }, h("slot", { name: "tab" }));
  #id = `piperun-tabs-${++next}`;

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
    this.setAttribute("selected", v);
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
    tab.focus();
    this.#choose(tab);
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
