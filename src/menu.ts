import { Base, h } from "./base";
import { iconSVG } from "./icons";
import { deepActive, focusablesIn, slotted } from "./sheet";

// The slots in the order the sheet shows them, which is the focus order.
const lastAccount = ["places", "primary", "account"] as const;
const firstAccount = ["account", "places", "primary"] as const;

// How long an opening sheet waits for the app's content before it gives up
// on placing the first focus, in milliseconds.
const settleFor = 500;

// nextFrame runs f at the next frame, or after a moment where frames
// don't come (a hidden tab), whichever is first.
const nextFrame = (f: () => void): void => {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    f();
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(once);
  setTimeout(once, 50);
};

// treeOf is the document or shadow root el is in, where its partner is
// found by id: a shell can hold a toggle and its sheet in its own shadow root.
const treeOf = (el: Element): Document | ShadowRoot => {
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root : document;
};

const breakpointOf = (el: Element | null): number => {
  const v = Number(el?.getAttribute("breakpoint") ?? Number.NaN);
  return Number.isFinite(v) && v > 0 ? v : 768;
};

const sheetCSS = `
:host { display: contents; }
.sheet {
  position: fixed; inset-inline: 0; bottom: 0; top: var(--top, 0px); z-index: 50;
  display: none; flex-direction: column;
  overflow-y: auto; overscroll-behavior: contain;
  background: var(--bg); color: var(--fg); border-top: var(--rule, 2px) solid var(--fg);
  padding-top: var(--space-2, 0.5rem);
  padding-left: max(var(--space-4, 1rem), env(safe-area-inset-left));
  padding-right: max(var(--space-4, 1rem), env(safe-area-inset-right));
  padding-bottom: max(var(--space-4, 1rem), env(safe-area-inset-bottom));
}
:host([open]) .sheet { display: flex; animation: sheet-in 160ms ease-out; }
@keyframes sheet-in { from { opacity: 0; translate: 0 -0.5rem; } }
nav { display: flex; flex-direction: column; }
::slotted([slot="places"]) {
  box-sizing: border-box; display: flex; align-items: center; gap: 0.75rem; min-height: 56px;
  padding-inline: 0.25rem; border-bottom: 2px solid var(--line);
  font-size: 1.125rem; font-weight: 600; color: inherit; text-decoration: none;
}
.primary { display: flex; flex-direction: column; margin-block: var(--space-4, 1rem); }
/* The rows end in their own rule, so an account right after them draws
   none and leaves no band: it starts under the last row's rule, and any
   room left is below it. After the primary action it has a rule. */
.account { padding-top: var(--space-2, 0.5rem); }
.primary:not([hidden]) + .account {
  padding-top: var(--space-4, 1rem); border-top: 2px solid var(--line);
}
:host([account-first]) .account {
  margin-top: 0; padding-top: 0; padding-bottom: var(--space-2, 0.5rem);
  border-bottom: 2px solid var(--line);
}
.account[hidden], .primary[hidden] { display: none; }

/* With a profile the account is a disclosure: the profile is a button
   that opens the account's entries in place under it. The entries' row
   eases open from no height; clipped only while it moves, so their
   focus rings stay whole. Under reduced motion it opens at once. */
.who {
  display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 56px;
  padding-inline: 0.25rem; text-align: start; cursor: pointer;
}
.who .chevron { flex: none; margin-inline-start: auto; rotate: 90deg; transition: rotate 160ms ease-out; }
.who[aria-expanded="true"] .chevron { rotate: -90deg; }
.items { display: grid; grid-template-rows: 1fr; }
.account[data-disclosure] .items { transition: grid-template-rows 180ms ease-out; }
/* Shown at once on opening, so the entries take the focus right away;
   hidden only once closing is over. */
.account[data-disclosure]:not([data-open]) .items {
  grid-template-rows: 0fr; visibility: hidden;
  transition: grid-template-rows 180ms ease-out, visibility 0s 180ms;
}
.clip { min-height: 0; }
.account[data-disclosure]:not([data-open]) .clip, .items[data-moving] .clip { overflow: hidden; }
.account[data-disclosure] .inner { padding-bottom: var(--space-2, 0.5rem); }
:host([account-first]) .account[data-disclosure] { padding-bottom: 0; }
.sr {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);
  white-space: nowrap;
}
`;

// <piperun-menu-sheet id="menu" label="Menu" account-label="Account menu">
//   <a slot="places" href="/">Home</a>…
//   <piperun-button slot="primary" variant="primary">New</piperun-button>
//   <div slot="profile">…avatar, name, handle…</div>
//   <div slot="account">…</div>
// </piperun-menu-sheet>
// The phone menu: a sheet over the whole viewport below the top bar,
// opened by a piperun-menu-toggle naming it in for. While open it keeps
// the focus between itself and its toggle and the page from scrolling;
// Escape, the toggle or following a link inside closes it, and every
// toggle sends toggle as details does. The first focus goes to the first
// thing to focus in slot order once the content the app renders as it
// opens has arrived: a frame later, or as it comes, for half a second at
// most. Above breakpoint (768 pixels unless set) it closes, and its
// toggle hides. top sets where it starts, in pixels; else it starts below
// the toggle's header. account-first puts the account above the places.
// With a profile (who is signed in, nothing to press in it) the account
// is a disclosure: the profile is its button, named by account-label
// and the profile's words, and the account's entries open in place under
// it. A second press, Escape from inside it and closing the menu close it.
export class PiperunMenuSheet extends Base {
  static observedAttributes = [
    "open",
    "label",
    "breakpoint",
    "top",
    "account-first",
    "account-label",
  ];
  #sheet = h("div", { class: "sheet", part: "sheet", role: "dialog", "aria-modal": "true" });
  #places = h("nav", { part: "places" }, h("slot", { name: "places" }));
  #primary = h("div", { class: "primary", part: "primary" }, h("slot", { name: "primary" }));
  #whoLabel = h("span", { class: "sr" });
  #who = h(
    "button",
    {
      type: "button",
      class: "who",
      part: "account-toggle",
      "aria-expanded": "false",
      "aria-controls": "account-items",
      hidden: true,
    },
    this.#whoLabel,
    h("slot", { name: "profile" }),
  );
  #itemsSlot = h("slot", { name: "account" });
  #items = h(
    "div",
    { class: "items", id: "account-items", part: "account-items" },
    h("div", { class: "clip" }, h("div", { class: "inner" }, this.#itemsSlot)),
  );
  #account = h("div", { class: "account", part: "account" }, this.#who, this.#items);
  #accountOpen = false;
  #wide: MediaQueryList | null = null;
  #was = false;
  #overflow = "";
  #returnFocus = true;
  // opening counts the openings, so a late first focus knows it is stale.
  #opening = 0;
  #changed = false;

  constructor() {
    super(sheetCSS);
    const chevron = iconSVG("chevron", 16);
    chevron.classList.add("chevron");
    this.#who.append(chevron);
    this.#who.addEventListener("click", () => this.#flipAccount(!this.#accountOpen));
    this.#sheet.append(this.#places, this.#primary, this.#account);
    this.root.append(this.#sheet);
    for (const s of this.root.querySelectorAll("slot")) {
      s.addEventListener("slotchange", () => {
        this.#changed = true;
        this.#parts();
      });
    }
    this.addEventListener("click", (e) => {
      const link = e.composedPath().find((n) => n instanceof Element && n.matches("a[href]"));
      if (link) this.#close(false);
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#watch();
  }

  disconnectedCallback(): void {
    this.#wide?.removeEventListener("change", this.#onWide);
    this.#wide = null;
    if (this.#was) this.#unlock();
  }

  get open(): boolean {
    return this.hasAttribute("open");
  }
  set open(v: boolean) {
    this.toggleAttribute("open", !!v);
  }

  // toggles are the piperun-menu-toggles that name this sheet.
  get toggles(): PiperunMenuToggle[] {
    if (!this.id) return [];
    return [...treeOf(this).querySelectorAll("piperun-menu-toggle")].filter(
      (t): t is PiperunMenuToggle =>
        t instanceof PiperunMenuToggle && t.getAttribute("for") === this.id,
    );
  }

  show(): void {
    this.open = true;
  }

  // close closes the sheet and gives the focus back to its toggle.
  close(): void {
    this.#close(true);
  }

  #close(returnFocus: boolean): void {
    if (!this.open) return;
    this.#returnFocus = returnFocus;
    this.open = false;
  }

  #onWide = (): void => {
    if (this.#wide?.matches) this.#close(false);
    for (const t of this.toggles) t.render();
  };

  #watch(): void {
    this.#wide?.removeEventListener("change", this.#onWide);
    this.#wide =
      typeof matchMedia === "function" ? matchMedia(`(min-width: ${breakpointOf(this)}px)`) : null;
    this.#wide?.addEventListener("change", this.#onWide);
  }

  #parts(): void {
    const filled = (name: string) =>
      slotted(this.root.querySelector<HTMLSlotElement>(`slot[name="${name}"]`)).length > 0;
    this.#primary.hidden = !filled("primary");
    const profile = filled("profile");
    this.#account.hidden = !filled("account") && !profile;
    this.#who.hidden = !profile;
    this.#account.toggleAttribute("data-disclosure", profile);
    if (!profile) this.#accountOpen = false;
    this.#showAccount();
  }

  // accountOpen says whether the account's entries are open under the
  // profile; with no profile they always show.
  get accountOpen(): boolean {
    return this.#accountOpen;
  }

  // flipAccount opens the account's entries or closes them. Opening keeps
  // them in view where the account ends the menu.
  #flipAccount(open: boolean): void {
    if (open === this.#accountOpen || this.#who.hidden) return;
    this.#accountOpen = open;
    this.#showAccount();
    this.#items.setAttribute("data-moving", "");
    const runs = this.#items.getAnimations?.() ?? [];
    void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
      if (this.#accountOpen !== open) return;
      this.#items.removeAttribute("data-moving");
      if (open) this.#reveal();
    });
  }

  // inAccount says whether el is the profile's button or in the entries.
  #inAccount(el: Element | null): boolean {
    if (!el) return false;
    return el === this.#who || slotted(this.#itemsSlot).some((item) => item.contains(el));
  }

  #showAccount(): void {
    const open = this.#accountOpen;
    this.#account.toggleAttribute("data-open", open);
    this.#who.setAttribute("aria-expanded", String(open));
    this.#items.toggleAttribute("inert", !this.#who.hidden && !open);
  }

  // reveal scrolls the menu so the open account shows whole, its profile
  // first where it can't.
  #reveal(): void {
    const box = this.#sheet.getBoundingClientRect();
    const account = this.#account.getBoundingClientRect();
    const below = account.bottom - box.bottom;
    const by = Math.min(below, account.top - box.top);
    if (below <= 0 || by <= 0) return;
    const smooth =
      typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.#sheet.scrollBy?.({ top: by, behavior: smooth ? "smooth" : "auto" });
  }

  // focusables are what Tab moves between while open: the toggle, then the
  // sheet's own in the order of its slots.
  #focusables(): HTMLElement[] {
    const inside = this.#inside();
    const toggle = this.toggles.find((t) => !t.hidden);
    return toggle ? [toggle, ...inside] : inside;
  }

  #inside(): HTMLElement[] {
    const found: HTMLElement[] = [];
    for (const name of this.#first ? firstAccount : lastAccount) {
      if (name === "account" && !this.#who.hidden) {
        found.push(this.#who);
        // Shut, the entries are inert, which an element in them can't see.
        if (!this.#accountOpen) continue;
      }
      const slot = this.root.querySelector<HTMLSlotElement>(`slot[name="${name}"]`);
      for (const el of slotted(slot)) found.push(...focusablesIn(el));
    }
    return found.filter((el) => !el.closest("[hidden], [inert]") && el.getClientRects().length > 0);
  }

  // focusFirst puts the focus on the first thing inside once the content
  // has settled: a frame after opening, and again each frame while the
  // slots are still changing or hold nothing to focus, for settleFor at
  // most. It leaves the focus alone where the reader has moved it inside.
  #focusFirst(): void {
    const opening = ++this.#opening;
    const until = Date.now() + settleFor;
    this.#changed = false;
    const pick = () => {
      if (opening !== this.#opening || !this.#was || !this.isConnected) return;
      this.#parts();
      const inside = this.#inside();
      const active = deepActive();
      if (active && (this.contains(active) || inside.includes(active as HTMLElement))) return;
      if ((this.#changed || inside.length === 0) && Date.now() < until) {
        this.#changed = false;
        nextFrame(pick);
        return;
      }
      inside[0]?.focus();
    };
    nextFrame(pick);
  }

  #key = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      // From inside an open account, Escape closes the account first.
      if (this.#accountOpen && this.#inAccount(deepActive())) {
        this.#flipAccount(false);
        this.#who.focus();
        return;
      }
      this.close();
      return;
    }
    if (e.key !== "Tab") return;
    const list = this.#focusables();
    if (list.length === 0) return;
    // Tab is always the sheet's while open: the page's order would leave it.
    e.preventDefault();
    const at = list.indexOf(deepActive() as HTMLElement);
    const to = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + list.length) % list.length;
    list[to]?.focus();
  };

  #lock(): void {
    const html = document.documentElement;
    this.#overflow = html.style.overflow;
    html.style.overflow = "hidden";
    document.addEventListener("keydown", this.#key);
  }

  #unlock(): void {
    document.documentElement.style.overflow = this.#overflow;
    document.removeEventListener("keydown", this.#key);
  }

  #place(): void {
    const top = this.getAttribute("top");
    if (top !== null && Number.isFinite(Number(top))) {
      this.#sheet.style.setProperty("--top", `${Number(top)}px`);
      return;
    }
    const bar = this.toggles[0]?.closest("header, [role=banner]");
    const bottom = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
    this.#sheet.style.setProperty("--top", `${bottom}px`);
  }

  get #first(): boolean {
    return this.hasAttribute("account-first");
  }

  protected render(): void {
    // account-first puts the account above the rows, where it is read and
    // focused first.
    if (this.#first && this.#sheet.firstElementChild !== this.#account) {
      this.#sheet.prepend(this.#account);
    } else if (!this.#first && this.#sheet.lastElementChild !== this.#account) {
      this.#sheet.append(this.#account);
    }
    const label = this.getAttribute("label");
    if (label) this.#sheet.setAttribute("aria-label", label);
    else this.#sheet.removeAttribute("aria-label");
    // The profile's own words follow in the button's name.
    const who = this.getAttribute("account-label");
    this.#whoLabel.textContent = who ? `${who}, ` : "";
    if (this.isConnected && this.#wide?.media !== `(min-width: ${breakpointOf(this)}px)`) {
      this.#watch();
    }
    this.#parts();
    const open = this.open && !this.#wide?.matches;
    if (this.open && !open) this.removeAttribute("open");
    for (const t of this.toggles) t.render();
    if (open === this.#was) return;
    this.#was = open;
    if (open) {
      this.#place();
      this.#lock();
      this.#returnFocus = true;
      this.#focusFirst();
    } else {
      this.#unlock();
      this.#accountOpen = false;
      this.#items.removeAttribute("data-moving");
      this.#showAccount();
      if (this.#returnFocus) this.toggles.find((t) => !t.hidden)?.focus();
    }
    const states = { oldState: open ? "closed" : "open", newState: open ? "open" : "closed" };
    this.dispatchEvent(
      typeof ToggleEvent === "function"
        ? new ToggleEvent("toggle", states)
        : Object.assign(new Event("toggle"), states),
    );
  }
}

const toggleCSS = `
:host {
  display: inline-grid; place-items: center; width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  flex-shrink: 0; cursor: pointer; color: inherit;
}
:host([hidden]) { display: none; }
:host(:focus-visible) {
  outline: 3px solid var(--ring, #15110d); outline-offset: 2px; box-shadow: 0 0 0 6px var(--ring-halo, #fff4e2);
}
`;

// <piperun-menu-toggle for="menu" label="Menu">: the top bar's burger,
// a close cross while its sheet is open. It is the button itself, so
// aria-expanded and aria-controls point at the sheet; label names it.
export class PiperunMenuToggle extends Base {
  static observedAttributes = ["for", "label", "breakpoint"];
  #wide: MediaQueryList | null = null;
  #shown = "";

  constructor() {
    super(toggleCSS);
    this.addEventListener("click", () => this.#flip());
    this.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.#flip();
      }
    });
  }

  override connectedCallback(): void {
    if (!this.hasAttribute("role")) this.setAttribute("role", "button");
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    this.#wide?.removeEventListener("change", this.#onWide);
    this.#wide = null;
  }

  get sheet(): PiperunMenuSheet | null {
    const id = this.getAttribute("for");
    const el = id ? treeOf(this).getElementById(id) : null;
    return el instanceof PiperunMenuSheet ? el : null;
  }

  #flip(): void {
    const sheet = this.sheet;
    if (!sheet) return;
    if (sheet.open) sheet.close();
    else sheet.show();
  }

  #onWide = (): void => this.render();

  override render(): void {
    const sheet = this.sheet;
    const bp = this.hasAttribute("breakpoint") ? breakpointOf(this) : breakpointOf(sheet);
    const media = `(min-width: ${bp}px)`;
    if (this.isConnected && this.#wide?.media !== media && typeof matchMedia === "function") {
      this.#wide?.removeEventListener("change", this.#onWide);
      this.#wide = matchMedia(media);
      this.#wide.addEventListener("change", this.#onWide);
    }
    this.hidden = !!this.#wide?.matches;
    const label = this.getAttribute("label");
    if (label) this.setAttribute("aria-label", label);
    else this.removeAttribute("aria-label");
    const open = !!sheet?.open;
    this.setAttribute("aria-expanded", String(open));
    const id = this.getAttribute("for");
    if (id) this.setAttribute("aria-controls", id);
    else this.removeAttribute("aria-controls");
    const icon = open ? "x" : "menu";
    if (this.#shown !== icon) {
      this.#shown = icon;
      this.root.replaceChildren(iconSVG(icon, 24));
    }
  }
}
