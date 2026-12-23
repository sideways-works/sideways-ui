import { Base, h, reflect } from "./base";
import { type Fit, fitBar } from "./fit";
import { iconSVG } from "./icons";
import { deepActive, focusablesIn, slotted } from "./sheet";

// Below this width, in pixels, the bar folds into the menu unless the page
// sets its own breakpoint.
const defaultBreakpoint = 900;

// The slots that show only when the page fills them, by their wrapper's class.
const optional = ["switcher", "status", "actions", "account"] as const;

// Rules on slotted elements lose to the page's own for normal declarations,
// a reset such as `* { padding: 0 }` included, so the shell's look on the
// page's entries is !important: the page gives the words, the shell the box.
const css = `
:host {
  display: block; position: sticky; top: 0; z-index: 40;
  color: var(--bar-fg);
  --shell-fg: var(--bar-fg); --shell-bg: var(--bar); --shell-muted: var(--term-muted);
}
:host([sticky="none"]), :host([sticky="wide"][collapsed]) { position: relative; }
.bar {
  background: var(--bar); color: var(--bar-fg);
  padding-top: env(safe-area-inset-top, 0px);
  padding-left: env(safe-area-inset-left, 0px);
  padding-right: env(safe-area-inset-right, 0px);
}
.row {
  display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 1rem;
  min-height: calc(var(--target, 2.75rem) + 1rem);
}
:host(:not([collapsed])) .row { gap: 1.25rem; padding: 0.625rem 1.25rem; }
.brand, .switcher, .status, .actions, .account, .new {
  display: flex; align-items: center; gap: 0.75rem; flex: none; min-width: 0;
}
:host([collapsed]) .switcher { flex: 1 1 auto; }
/* What the page puts beside the brand gives way before the bar overflows:
   the switcher is a flex box, so a button in it can narrow too. */
.switcher slot::slotted(*) {
  display: flex !important; align-items: center; min-width: 0 !important; max-width: 100%;
}
.status slot::slotted(*) { min-width: 0 !important; max-width: 100%; }
.end { display: flex; align-items: center; gap: 0.75rem; margin-inline-start: auto; flex: none; white-space: nowrap; }
:host([collapsed]) .wide, :host([collapsed]) .nav { display: none; }
.nav { display: flex; align-items: center; flex: 1 1 0; min-width: 0; }
.nav[data-empty] { display: none; }
.burger { border: 2px solid currentColor; }

slot[name="nav"]::slotted(*) {
  display: inline-flex !important; flex: none !important; align-items: center !important;
  gap: 0.375rem !important; min-height: var(--target, 2.75rem) !important;
  margin: 0 !important; padding: 0 0.5rem !important;
  border: 0 solid transparent !important; border-bottom-width: 3px !important;
  font-weight: 600; white-space: nowrap !important; color: inherit; text-decoration: none;
}
slot[name="nav"]::slotted(:hover) { border-bottom-color: var(--term-muted) !important; }
slot[name="nav"]::slotted([aria-current="page"]),
slot[name="nav"]::slotted([aria-current="true"]) { border-bottom-color: var(--accent-on-bar) !important; }
slot[name="nav"]::slotted([data-over]) {
  position: fixed !important; inset-inline-start: 0 !important; top: 0 !important;
  visibility: hidden !important; pointer-events: none !important;
}
@media (min-width: 1360px) {
  slot[name="nav"]::slotted(*) { padding: 0 0.75rem !important; }
}

.more-wrap, .new { position: relative; }
.more-wrap[data-over] {
  position: fixed; inset-inline-start: 0; top: 0; visibility: hidden; pointer-events: none;
}
.more-button {
  display: inline-flex; align-items: center; gap: 0.375rem; min-height: var(--target, 2.75rem);
  padding-inline: 0.5rem; border-bottom: 3px solid transparent; font-weight: 600;
  white-space: nowrap; cursor: pointer;
}
.more-button:hover { border-bottom-color: var(--term-muted); }
.more-button[data-current] { border-bottom-color: var(--accent-on-bar); }
.more-button svg { rotate: 90deg; transition: rotate 120ms; }
.more-button[aria-expanded="true"] svg { rotate: -90deg; }
.new-button {
  display: inline-flex; align-items: center; gap: 0.5rem; min-height: var(--target, 2.75rem);
  padding-inline: 0.625rem; border: 2px solid var(--bar-fg); font-weight: 600; cursor: pointer;
}
.sr {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);
  white-space: nowrap;
}

.pop {
  position: absolute; top: 100%; margin-top: 0.5rem; z-index: 20;
  display: flex; flex-direction: column; padding-bottom: 0.25rem;
  min-width: 14rem; width: max-content; max-width: min(20rem, calc(100vw - 2rem));
  background: var(--panel); color: var(--fg); border: 2px solid var(--fg);
  box-shadow: var(--lift, 4px 4px 0 var(--stack1));
  white-space: normal; text-align: start;
  --shell-fg: var(--fg); --shell-bg: var(--panel); --shell-muted: var(--muted);
}
.more-wrap .pop { inset-inline-start: 0; }
.new .pop { inset-inline-end: 0; }
.head {
  display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
  border-bottom: 2px solid var(--line); padding-inline-start: 0.75rem;
}
.head span { font-size: 0.875rem; font-weight: 600; color: var(--muted); }
.x {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  border: 2px solid transparent; cursor: pointer;
}
.x:hover { border-color: var(--fg); }
.item, .pop slot::slotted(*) {
  display: flex !important; align-items: center !important; gap: 0.75rem !important;
  min-height: var(--target, 2.75rem) !important; margin: 0 !important;
  padding: 0.25rem 0.75rem !important; border: 0 solid transparent !important;
  border-inline-start-width: 3px !important;
  font-weight: 600; color: inherit; text-decoration: none; text-align: start;
  overflow-wrap: anywhere;
}
.item { width: 100%; cursor: pointer; }
.item:hover, .pop slot::slotted(:hover) { background: var(--sel) !important; }
.pop slot::slotted([aria-current="page"]) { border-inline-start-color: var(--accent) !important; }
.note { margin-inline-start: auto; font-size: 0.8125rem; font-weight: 400; color: var(--muted); white-space: nowrap; }

.sheet-slot { --shell-fg: var(--fg); --shell-bg: var(--bg); --shell-muted: var(--muted); }
slot[name="menu"]::slotted(:is(a, button)) {
  display: flex !important; align-items: center !important; gap: 0.75rem !important;
  min-height: 48px !important; margin: 0 !important; padding: 0 0.25rem !important;
  border: 0 solid var(--line) !important; border-bottom-width: 2px !important;
  background: none; font: inherit; font-size: 1.125rem !important; font-weight: 600 !important;
  color: inherit; text-decoration: none; text-align: start; cursor: pointer;
}
/* The current place is marked by a bar in the gutter before its row, so
   nothing in the row moves: two shadows, the page's ground over the bar's
   colour, leave 4px of it 8px out from the row. */
slot[name="menu"]::slotted([aria-current="page"]),
slot[name="menu"]::slotted([aria-current="true"]) {
  box-shadow: -8px 0 0 0 var(--bg), -20px 0 0 -8px var(--accent) !important;
}
:host(:dir(rtl)) slot[name="menu"]::slotted([aria-current="page"]),
:host(:dir(rtl)) slot[name="menu"]::slotted([aria-current="true"]) {
  box-shadow: 8px 0 0 0 var(--bg), 20px 0 0 -8px var(--accent) !important;
}
slot[name="menu"]::slotted([data-heading]) {
  margin: 1rem 0 0 !important; padding: 0.25rem 0 !important;
  font-size: 0.875rem !important; font-weight: 600 !important; color: var(--muted) !important;
}

/* The profile fills the account's button, up to its chevron. */
slot[name="menu-profile"]::slotted(*) {
  display: flex !important; align-items: center !important; gap: 0.75rem !important;
  flex: 1 1 auto !important; min-width: 0 !important; margin: 0 !important; overflow-wrap: anywhere;
}

.new-row {
  display: flex !important; flex-direction: column; min-height: 0 !important;
  padding: 0 !important; border: 0 !important; font-size: 1rem !important; font-weight: 400 !important;
}
/* With no New to offer the row isn't there at all: its display above
   would otherwise beat hidden, leaving a toggle with no words. */
.new-row[hidden] { display: none !important; }
.new-toggle {
  display: flex; align-items: center; gap: 0.75rem; min-height: 48px; width: 100%;
  padding-inline: 0.25rem; border-bottom: 2px solid var(--line);
  font-size: 1.125rem; font-weight: 600; text-align: start; cursor: pointer;
}
.new-toggle svg { transition: rotate 120ms; }
.new-toggle[aria-expanded="true"] svg { rotate: 45deg; }
.choices[data-layout="across"] {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch;
  gap: 0.5rem; padding-block: 0.5rem;
}
.choices[data-layout="list"] { display: block; padding-block: 0.25rem; padding-inline-start: 2.25rem; }
/* Open, the choices end in a rule as every row does, apart from what follows. */
.new-row:has(> .choices:not([hidden])) { border-bottom: 2px solid var(--line) !important; }
.choices[hidden] { display: none; }
.choices[data-layout="across"] slot::slotted(*) {
  display: flex !important; flex-direction: column !important; align-items: center !important;
  justify-content: center !important; gap: 0.25rem !important; min-width: 0 !important;
  min-height: 56px !important; margin: 0 !important; padding: 0.375rem 0.25rem !important;
  border: 2px solid var(--line) !important; overflow: hidden !important;
  white-space: nowrap !important; text-align: center !important;
  font-size: 0.875rem !important; font-weight: 600 !important; color: inherit; text-decoration: none;
}
.choices[data-layout="list"] slot::slotted(*) {
  display: flex !important; align-items: center !important; gap: 0.75rem !important;
  min-height: var(--target, 2.75rem) !important; margin: 0 !important; padding: 0 !important;
  border: 0 !important; font-weight: 600 !important; color: inherit; text-decoration: none;
}
`;

export type CollapseEvent = CustomEvent<{ collapsed: boolean }>;

let next = 0;

const isCurrent = (el: Element): boolean => {
  const v = el.getAttribute("aria-current");
  return v !== null && v !== "false";
};

// plainClick is a click that moves this tab: no modifier, the main button.
const plainClick = (e: MouseEvent): boolean =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

const chevron = (): SVGSVGElement => iconSVG("chevron", 12);

// Pop is a menu of the bar: a button that shows a panel under it, headed
// by its name and an X. Opening it puts the focus on its first item; the
// arrows, Home and End move between the items; the X or Escape closes it
// and gives the focus back to the button. A link followed inside it, or a
// press or the focus outside it, closes it.
class Pop {
  readonly wrap: HTMLDivElement;
  readonly button: HTMLButtonElement;
  readonly panel: HTMLDivElement;
  readonly title = h("span");
  readonly x: HTMLButtonElement;
  readonly list: HTMLDivElement;
  constructor(cls: string, part: string, id: string, button: HTMLButtonElement) {
    this.button = button;
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", id);
    this.x = h("button", { type: "button", class: "x" }, iconSVG("x", 18));
    this.list = h("div", { class: "list" });
    this.panel = h(
      "div",
      { class: "pop", id, part: `${part}-menu`, hidden: true },
      h("div", { class: "head" }, this.title, this.x),
      this.list,
    );
    this.wrap = h("div", { class: cls, part }, button, this.panel);
    button.addEventListener("click", () => (this.open ? this.close(false) : this.show("first")));
    button.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      this.show(e.key === "ArrowDown" ? "first" : "last");
    });
    this.x.addEventListener("click", () => this.close(true));
    this.panel.addEventListener("click", (e) => {
      if (e.composedPath().some((n) => n instanceof Element && n.matches("a[href]"))) {
        this.close(false);
      }
    });
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  // items are what the arrows move between, in order.
  items(): HTMLElement[] {
    return focusablesIn(this.list).filter((el) => el.getClientRects().length > 0);
  }

  show(from: "first" | "last"): void {
    if (!this.open) {
      this.panel.hidden = false;
      this.button.setAttribute("aria-expanded", "true");
      document.addEventListener("pointerdown", this.#outside, true);
      document.addEventListener("focusin", this.#outside);
      document.addEventListener("keydown", this.#key);
    }
    const items = this.items();
    (from === "first" ? items[0] : items.at(-1))?.focus();
  }

  close(refocus: boolean): void {
    if (!this.open) return;
    this.panel.hidden = true;
    this.button.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", this.#outside, true);
    document.removeEventListener("focusin", this.#outside);
    document.removeEventListener("keydown", this.#key);
    if (refocus) this.button.focus();
  }

  #outside = (e: Event): void => {
    if (!e.composedPath().includes(this.wrap)) this.close(false);
  };

  #key = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      this.close(true);
      return;
    }
    // The key that opened the menu from the button has done its part.
    if (e.composedPath().includes(this.button)) return;
    const all = this.items();
    const i = all.indexOf(deepActive() as HTMLElement);
    if (i < 0) return;
    const to = {
      ArrowDown: (i + 1) % all.length,
      ArrowUp: (i - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[to]?.focus();
  };
}

// <piperun-app-shell label="Main" menu-label="Menu" more-label="More" close-label="Close">
//   <a slot="brand" href="/">…</a>
//   <a slot="nav" href="/pulls" aria-current="page">Pull requests</a>…
//   <div slot="account">…</div>
//   <a slot="menu" href="/pulls" aria-current="page">…</a>…
//   <div slot="menu-profile">…</div>
//   <div slot="menu-account">…</div>
// </piperun-app-shell>
// The app's top bar, sticky at the top of the page, and its phone menu.
// Every word, link, badge and control is the page's, in slots; the shell
// lays them out. From breakpoint pixels wide the bar shows the nav entries
// that fit, and the rest under More from the end (the current one stays);
// below it, or when even the current entry and More don't fit, the bar
// keeps the brand, the switcher and the status, and a burger opens the
// menu over the page. See the README for every slot.
export class PiperunAppShell extends Base {
  static observedAttributes = [
    "label",
    "menu-label",
    "more-label",
    "close-label",
    "new-label",
    "new-menu-label",
    "breakpoint",
    "sticky",
    "open",
    "account-first",
    "account-label",
  ];
  #id = `piperun-shell-${++next}`;
  #bar = h("header", { class: "bar", part: "bar" });
  #row = h("div", { class: "row", part: "row" });
  #nav = h("nav", { class: "nav", part: "nav" });
  #navSlot = h("slot", { name: "nav" });
  #moreSlot = h("slot", { name: "more" });
  #newSlot = h("slot", { name: "new" });
  #moreLabel = h("span");
  #newLabel = h("span");
  #newName = h("span", { class: "sr" });
  #standIns = h("div", { class: "stand-ins" });
  #more: Pop;
  #create: Pop;
  #toggle = document.createElement("piperun-menu-toggle");
  #sheet = document.createElement("piperun-menu-sheet");
  #newRow = h("div", { slot: "places", class: "new-row", part: "new-row" });
  #newToggle = h("button", { type: "button", class: "new-toggle", "aria-expanded": "false" });
  #newRowLabel = h("span");
  #newRowName = h("span", { class: "sr" });
  #choices = h("div", { class: "choices", role: "group", hidden: true, "data-layout": "across" });
  #wide: MediaQueryList | null = null;
  #resize: ResizeObserver | null = null;
  #watch: MutationObserver | null = null;
  #watched = new Set<Element>();
  // needed is the row's width that fits the current entry and More, while
  // the bar is folded because it was too narrow for them; 0 otherwise.
  #needed = 0;
  #last: { fit: Fit; count: number } | null = null;
  #overKey = "";
  #collapsed = false;
  // said is the last state piperun-collapse told the page.
  #said = false;

  constructor() {
    super(css);
    const ids = { more: `${this.#id}-more`, create: `${this.#id}-new`, sheet: `${this.#id}-menu` };
    this.#more = new Pop(
      "more-wrap",
      "more",
      ids.more,
      h("button", { type: "button", class: "more-button" }, this.#moreLabel, chevron()),
    );
    this.#more.list.append(this.#standIns, this.#moreSlot);
    this.#create = new Pop(
      "new wide",
      "new",
      ids.create,
      h(
        "button",
        { type: "button", class: "new-button" },
        iconSVG("plus", 16),
        this.#newLabel,
        this.#newName,
      ),
    );
    this.#create.list.append(this.#newSlot);
    this.#nav.append(this.#navSlot, this.#more.wrap);

    this.#toggle.setAttribute("for", ids.sheet);
    this.#toggle.className = "burger";
    this.#toggle.setAttribute("part", "burger");
    const choices = `${this.#id}-choices`;
    this.#choices.id = choices;
    this.#choices.append(h("slot", { name: "menu-new" }));
    this.#newToggle.setAttribute("aria-controls", choices);
    this.#newToggle.append(iconSVG("plus", 20), this.#newRowLabel, this.#newRowName);
    this.#newToggle.addEventListener("click", () => this.#flipNew());
    this.#newRow.append(this.#newToggle, this.#choices);
    this.#sheet.id = ids.sheet;
    this.#sheet.setAttribute("part", "sheet");
    this.#sheet.append(
      h("slot", { name: "menu", slot: "places", class: "sheet-slot" }),
      this.#newRow,
      h("slot", { name: "menu-primary", slot: "primary", class: "sheet-slot" }),
      h("slot", { name: "menu-profile", slot: "profile", class: "sheet-slot" }),
      h("slot", { name: "menu-account", slot: "account", class: "sheet-slot" }),
    );
    this.#sheet.addEventListener("toggle", (e) => this.#sheetToggled(e as ToggleEvent));

    const box = (cls: string, name: string, wide = false) =>
      h("div", { class: wide ? `${cls} wide` : cls, part: cls }, h("slot", { name }));
    this.#row.append(
      box("brand", "brand"),
      box("switcher", "switcher"),
      this.#nav,
      h(
        "div",
        { class: "end" },
        box("status", "status"),
        box("actions", "actions", true),
        this.#create.wrap,
        box("account", "account", true),
        this.#toggle,
      ),
    );
    this.#bar.append(this.#row, this.#sheet);
    this.root.append(this.#bar);

    for (const s of this.root.querySelectorAll("slot")) {
      s.addEventListener("slotchange", () => this.#refresh());
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === "function" && !this.#resize) {
      this.#resize = new ResizeObserver((records) => {
        if (records.some((r) => r.target === this.#bar)) this.#publish();
        this.#fit();
      });
      for (const el of [this.#bar, this.#row, this.#nav, this.#more.wrap]) {
        this.#resize.observe(el);
      }
      this.#observeEntries();
    }
    if (typeof MutationObserver === "function" && !this.#watch) {
      this.#watch = new MutationObserver(() => this.#refresh());
      this.#watch.observe(this, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-current", "data-label", "data-note", "href", "slot"],
      });
    }
    document.fonts?.addEventListener("loadingdone", this.#onFonts);
    void document.fonts?.ready.then(this.#onFonts);
    this.#publish();
  }

  disconnectedCallback(): void {
    this.#resize?.disconnect();
    this.#resize = null;
    this.#watched.clear();
    this.#watch?.disconnect();
    this.#watch = null;
    this.#wide?.removeEventListener("change", this.#onWide);
    this.#wide = null;
    document.fonts?.removeEventListener("loadingdone", this.#onFonts);
    this.#more.close(false);
    this.#create.close(false);
    document.documentElement.style.removeProperty("--bar-h");
  }

  // open is whether the phone menu is open.
  get open(): boolean {
    return this.hasAttribute("open");
  }
  set open(v: boolean) {
    this.toggleAttribute("open", !!v);
  }

  // collapsed is whether the bar is folded into the menu: under the
  // breakpoint, or too narrow for the current entry and More.
  get collapsed(): boolean {
    return this.#collapsed;
  }

  show(): void {
    this.open = true;
  }

  // close closes the phone menu and the bar's menus.
  close(): void {
    this.#more.close(false);
    this.#create.close(false);
    this.open = false;
  }

  get #breakpoint(): number {
    const bp = this.num("breakpoint", defaultBreakpoint);
    return bp > 0 ? bp : defaultBreakpoint;
  }

  #onWide = (): void => {
    this.#layout();
    this.#fit();
  };

  #onFonts = (): void => {
    if (this.isConnected) this.#fit();
  };

  #entries(): HTMLElement[] {
    return this.#navSlot
      .assignedElements()
      .filter((el): el is HTMLElement => el instanceof HTMLElement);
  }

  #observeEntries(): void {
    const ro = this.#resize;
    if (!ro) return;
    const now = new Set<Element>(this.#entries());
    for (const el of this.#watched) if (!now.has(el)) ro.unobserve(el);
    for (const el of now) if (!this.#watched.has(el)) ro.observe(el);
    this.#watched = now;
  }

  #refresh(): void {
    this.#parts();
    this.#observeEntries();
    this.#retry();
    this.#fit();
  }

  // retry unfolds a bar folded for want of room when what it holds
  // changed (shorter words, an entry fewer), to fit it again: in the same
  // task, so a bar that still doesn't fit folds again before it is drawn.
  // An open menu stays as it is.
  #retry(): void {
    if (this.#needed === 0 || this.open) return;
    this.#needed = 0;
    this.#layout();
  }

  // parts hides the wrappers of the slots the page left empty.
  #parts(): void {
    for (const name of optional) {
      const slot = this.root.querySelector<HTMLSlotElement>(`slot[name="${name}"]`);
      const wrap = slot?.parentElement;
      if (wrap) wrap.hidden = slotted(slot).length === 0;
    }
    this.#create.wrap.hidden = slotted(this.#newSlot).length === 0;
    const menuNew = this.#choices.querySelector("slot");
    this.#newRow.hidden = slotted(menuNew).length === 0;
    const extra = slotted(this.#moreSlot);
    this.#nav.toggleAttribute("data-empty", this.#entries().length === 0 && extra.length === 0);
    this.#more.button.toggleAttribute("data-current", extra.some(isCurrent));
  }

  // layout folds the bar or unfolds it, for the width and the room.
  #layout(): void {
    const bp = this.#breakpoint;
    const media = `(min-width: ${bp}px)`;
    if (this.isConnected && this.#wide?.media !== media && typeof matchMedia === "function") {
      this.#wide?.removeEventListener("change", this.#onWide);
      this.#wide = matchMedia(media);
      this.#wide.addEventListener("change", this.#onWide);
    }
    // While the bar is too narrow, the menu stays the way in at any width.
    const at = String(this.#needed > 0 ? 1e6 : bp);
    for (const el of [this.#toggle, this.#sheet]) {
      if (el.getAttribute("breakpoint") !== at) el.setAttribute("breakpoint", at);
    }
    const collapsed = !(this.#wide?.matches ?? true) || this.#needed > 0;
    if (collapsed === this.#collapsed) return;
    this.#collapsed = collapsed;
    this.toggleAttribute("collapsed", collapsed);
    if (collapsed) {
      this.#more.close(false);
      this.#create.close(false);
    }
    this.#publish();
    // After the task that changed it: a page that renders the shell hears
    // its first state once it has finished rendering.
    queueMicrotask(() => {
      if (this.#collapsed !== collapsed || this.#said === collapsed) return;
      this.#said = collapsed;
      this.emit("piperun-collapse", { collapsed });
    });
  }

  // publish keeps --bar-h on the page's root at the height of the bar
  // while it sticks, and 0 while it doesn't, for what sticks below it.
  #publish(): void {
    if (!this.isConnected) return;
    const sticky = this.getAttribute("sticky");
    const sticks = sticky !== "none" && !(sticky === "wide" && this.#collapsed);
    const height = sticks ? this.#bar.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty("--bar-h", `${height}px`);
  }

  // fit shows the entries that fit in the bar and puts the rest under
  // More, measured where they are: an entry under More is lifted out of
  // the row unseen and keeps its width, so its size never changes with
  // the fit and the measures don't feed back.
  #fit(): void {
    if (!this.isConnected) return;
    if (this.#needed > 0) {
      if (this.#row.clientWidth >= this.#needed) {
        this.#needed = 0;
        this.#layout();
      }
      return;
    }
    if (this.#collapsed || this.#nav.getClientRects().length === 0) return;
    const entries = this.#entries();
    const forced = slotted(this.#moreSlot).length > 0;
    const width = (el: Element) => el.getBoundingClientRect().width;
    const room = width(this.#nav);
    const more = width(this.#more.wrap);
    const widths = entries.map(width);
    const active = entries.findIndex(isCurrent);
    // Fonts landing one by one would tip the bar back and forth: hold
    // within the gap while they load.
    const now = this.#last;
    if (
      now &&
      now.count === entries.length &&
      (active < 0 || now.fit.shown.includes(active)) &&
      document.fonts?.status === "loading"
    ) {
      const used = now.fit.shown.reduce((a, i) => a + (widths[i] ?? 0), now.fit.more ? more : 0);
      const gap = Number.parseFloat(getComputedStyle(this.#row).columnGap) || 0;
      if (used - room <= gap) return;
    }
    const fit = fitBar({ widths, room, more, forced, active });
    if (fit.short && entries.length > 0) {
      const least = (active >= 0 ? (widths[active] ?? 0) : (widths[0] ?? 0)) + more;
      this.#needed = Math.ceil(this.#row.clientWidth + least - room);
      this.#layout();
      return;
    }
    this.#last = { fit, count: entries.length };
    const over: HTMLElement[] = [];
    entries.forEach((el, i) => {
      const out = !fit.shown.includes(i);
      if (out) over.push(el);
      if (el.hasAttribute("data-over") !== out) el.toggleAttribute("data-over", out);
    });
    this.#more.wrap.toggleAttribute("data-over", !fit.more);
    this.#standInsFor(over);
  }

  // standInsFor draws, under More, a row for each entry that didn't fit. A
  // plain click on one clicks the entry itself, so the page's own handler
  // (its router) takes it; any other click goes to the link as it is.
  #standInsFor(over: HTMLElement[]): void {
    const label = (el: Element) => el.getAttribute("data-label") ?? el.textContent?.trim() ?? "";
    const key = over
      .map(
        (el) => `${label(el)}\n${el.getAttribute("data-note") ?? ""}\n${el.getAttribute("href")}`,
      )
      .join("\n\n");
    const same = key === this.#overKey && this.#standIns.children.length === over.length;
    if (same) {
      over.forEach((el, i) => {
        (this.#standIns.children[i] as HTMLElement & { entry?: HTMLElement }).entry = el;
      });
      return;
    }
    this.#overKey = key;
    const rows = over.map((el) => {
      const href = el.getAttribute("href");
      const row: HTMLElement & { entry?: HTMLElement } =
        href !== null
          ? h("a", { href, class: "item" })
          : h("button", { type: "button", class: "item" });
      row.entry = el;
      row.append(h("span", {}, label(el)));
      const note = el.getAttribute("data-note");
      // bdi: the note's words in their own direction, its place the row's.
      if (note) row.append(h("span", { class: "note" }, h("bdi", {}, note)));
      row.addEventListener("click", (e) => {
        if (href !== null && !plainClick(e)) return;
        e.preventDefault();
        this.#more.close(false);
        row.entry?.click();
      });
      return row;
    });
    this.#standIns.replaceChildren(...rows);
  }

  #sheetToggled(e: ToggleEvent): void {
    const open = this.#sheet.open;
    if (!open) this.#foldNew();
    if (this.open !== open) this.toggleAttribute("open", open);
    const states = { oldState: e.oldState, newState: e.newState };
    this.dispatchEvent(
      typeof ToggleEvent === "function"
        ? new ToggleEvent("toggle", states)
        : Object.assign(new Event("toggle"), states),
    );
  }

  // flipNew opens New's choices in the menu, or closes them. They open as
  // one row of buttons when every word fits its button, else as a list.
  #flipNew(): void {
    const open = this.#choices.hidden;
    this.#choices.hidden = !open;
    this.#newToggle.setAttribute("aria-expanded", String(open));
    if (!open) return;
    this.#choices.dataset.layout = "across";
    const items = slotted(this.#choices.querySelector("slot"));
    const cut =
      items.some((el) => el.scrollWidth > el.clientWidth + 1) ||
      this.#choices.scrollWidth > this.#choices.clientWidth + 1;
    if (cut) this.#choices.dataset.layout = "list";
  }

  #foldNew(): void {
    this.#choices.hidden = true;
    this.#newToggle.setAttribute("aria-expanded", "false");
  }

  protected render(): void {
    const text = (name: string) => this.getAttribute(name) ?? "";
    reflect(this.#nav, "aria-label", this.getAttribute("label"));
    this.#moreLabel.textContent = text("more-label");
    this.#more.title.textContent = text("more-label");
    this.#newLabel.textContent = text("new-label");
    this.#newRowLabel.textContent = text("new-label");
    // The menu's name follows its word, for a screen reader, when it says more.
    const newName = text("new-menu-label");
    this.#newName.textContent = newName ? ` ${newName}` : "";
    this.#newRowName.textContent = newName ? ` ${newName}` : "";
    this.#create.title.textContent = newName || text("new-label");
    reflect(this.#choices, "aria-label", newName || this.getAttribute("new-label"));
    for (const x of [this.#more.x, this.#create.x]) {
      reflect(x, "aria-label", this.getAttribute("close-label"));
    }
    const menu = this.getAttribute("menu-label");
    reflect(this.#toggle, "label", menu);
    reflect(this.#sheet, "label", menu);
    this.#sheet.toggleAttribute("account-first", this.hasAttribute("account-first"));
    reflect(this.#sheet, "account-label", this.getAttribute("account-label"));
    this.#layout();
    if (this.#sheet.open !== this.open) {
      this.#sheet.open = this.open;
      // The sheet stays shut over the breakpoint: so does the shell.
      if (this.open && !this.#sheet.open) this.removeAttribute("open");
    }
    this.#parts();
    this.#retry();
    this.#publish();
    this.#fit();
  }
}
