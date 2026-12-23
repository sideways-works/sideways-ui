import { Base, formOf, h, reflect, upgrade } from "./base";
import { iconSVG, isIcon } from "./icons";
import { dragToClose, narrow, onShadeTap } from "./sheet";

const css = `
:host { display: inline-flex; vertical-align: middle; min-width: 0; max-width: 100%; }
:host([hidden]) { display: none; }
.trigger {
  flex: 1; display: flex; align-items: center; gap: 0.5rem; min-width: 0;
  min-height: var(--target, 2.75rem); padding-block: 0.375rem; padding-inline: 0.625rem 0.5rem;
  border: 2px solid var(--muted); background: var(--bg); color: var(--fg);
  font-weight: 400; text-align: start; cursor: pointer;
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;
}
:host([look="button"]) .trigger {
  border-color: currentColor; background: transparent; color: inherit; font-weight: 600;
  padding-inline: 0.875rem 0.625rem;
}
:host([look="quiet"]) .trigger { border-color: transparent; background: transparent; color: inherit; font-weight: 600; }
:host([look="quiet"]) .trigger:hover, :host([look="button"]) .trigger:hover { background: var(--sel); }
:host([tone="doing"]) { --tone: var(--state-doing); }
:host([tone="done"]) { --tone: var(--state-done); }
:host([tone="pull-open"]) { --tone: var(--pull-open); }
:host([tone="pull-merged"]) { --tone: var(--pull-merged); }
:host([tone="pull-closed"]) { --tone: var(--pull-closed); }
:host([tone]) .trigger {
  border-color: var(--state-edge, var(--fg)); background: var(--tone, transparent);
  color: var(--on-state, var(--fg));
}
:host([tone]) .trigger:hover { background: color-mix(in srgb, var(--tone, transparent) 85%, var(--fg)); }
:host([tone]) .chevron { color: currentColor; }
:host([aria-invalid="true"]) .trigger { border-color: var(--fail); }
.trigger[aria-disabled="true"] { opacity: 0.6; cursor: default; }
.value { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.5rem; overflow-wrap: anywhere; }
.value .text { min-width: 0; }
.placeholder { color: var(--muted); }
.chevron { flex-shrink: 0; rotate: 90deg; color: var(--muted); }
:host([look="button"]) .chevron, :host([look="quiet"]) .chevron { color: currentColor; }

.pop {
  position: fixed; inset: auto; margin: 0; padding: 0; border: 0; overflow: visible;
  background: transparent; color: var(--fg); z-index: 1000;
  width: max-content; height: auto; flex-direction: column;
}
.pop:not(.open) { display: none; }
.pop.open { display: flex; animation: pop-in 120ms ease-out; }
@keyframes pop-in { from { opacity: 0; translate: 0 -0.25rem; } }
.pop.up.open { animation-name: pop-up; }
@keyframes pop-up { from { opacity: 0; translate: 0 0.25rem; } }
.panel {
  flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column;
  background: var(--panel); color: var(--fg);
  border: 2px solid var(--fg); box-shadow: var(--lift, 4px 4px 0 var(--stack1));
}
.head { display: none; }
.filter { position: relative; flex-shrink: 0; display: flex; align-items: center; padding: 0.5rem; border-bottom: 2px solid var(--line); }
.filter[hidden] { display: none; }
.filter svg { position: absolute; inset-inline-start: 1.25rem; top: 50%; translate: 0 -50%; color: var(--muted); pointer-events: none; }
.filter input {
  flex: 1; min-width: 0; min-height: var(--target, 2.75rem); appearance: none;
  border: 2px solid var(--muted); background: var(--bg); color: var(--fg);
  padding-block: 0.5rem; padding-inline: 2.25rem 0.625rem;
}
.filter input::placeholder { color: var(--muted); opacity: 1; }
.filter input::-webkit-search-cancel-button, .filter input::-webkit-search-decoration { appearance: none; display: none; }
.list {
  position: relative; flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  padding-block: 0.25rem; outline: none;
}
.group + .group, .row + .group, .group + .row { border-top: 2px solid var(--line); margin-top: 0.25rem; padding-top: 0.25rem; }
.glabel { padding: 0.375rem 0.75rem 0.125rem; font-size: 0.75rem; line-height: 1.4; font-weight: 700; color: var(--muted); overflow-wrap: anywhere; }
.row {
  position: relative; display: flex; align-items: center; gap: 0.5rem;
  min-height: var(--target, 2.75rem); padding-block: 0.375rem; padding-inline: 0.75rem;
  cursor: pointer; overflow-wrap: anywhere;
}
.row[hidden] { display: none; }
.row.active { background: var(--sel); }
.row.active::before {
  content: ""; position: absolute; inset-block: 0; inset-inline-start: 0; width: 4px; background: var(--fg);
}
.row[aria-selected="true"] { font-weight: 600; }
.row[aria-disabled="true"] { color: var(--muted); cursor: default; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
/* Words isolated in their own direction are a block of their own here, so
   they line up where the select starts, as everything around them does,
   not where their own direction starts. (match-parent would say it, but
   Chromium reads it as start.) */
:host(:dir(rtl)) .text > bdi, :host(:dir(rtl)) .desc { text-align: right; }
:host(:dir(ltr)) .text > bdi, :host(:dir(ltr)) .desc { text-align: left; }
.desc { font-size: 0.8125rem; line-height: 1.35; font-weight: 400; color: var(--muted); }
.tick { flex-shrink: 0; visibility: hidden; }
.row[aria-selected="true"] .tick { visibility: visible; }
.none { padding: 0.75rem; color: var(--muted); }
.none[hidden] { display: none; }

.pop.sheet {
  inset: 0; width: auto; max-width: none; max-height: none; justify-content: flex-end;
  background: rgb(0 0 0 / 0.5); animation: none;
}
.pop.sheet .panel {
  max-height: min(80dvh, calc(100% - 3rem)); border: 0; border-top: var(--rule, 2px) solid var(--fg);
  box-shadow: none; background: var(--bg);
  padding-bottom: env(safe-area-inset-bottom);
  padding-left: env(safe-area-inset-left); padding-right: env(safe-area-inset-right);
  animation: sheet-in 160ms ease-out;
}
@keyframes sheet-in { from { translate: 0 1.5rem; opacity: 0; } }
.handle { display: none; }
/* The handle and the head drag the sheet; the handle takes presses 44
   pixels tall, reaching down beside the close button. */
.pop.sheet .handle {
  position: relative; display: flex; flex-shrink: 0; justify-content: center; align-items: center;
  height: 1.25rem; margin-inline: 3rem; touch-action: none; cursor: grab;
}
.pop.sheet .handle::after { content: ""; position: absolute; inset: 0 0 -1.5rem; }
.pop.sheet .head { touch-action: none; }
.handle span { width: 2.5rem; height: 0.3125rem; border-radius: 999px; background: var(--muted); }
.pop.sheet .head {
  display: flex; flex-shrink: 0; align-items: center; gap: 0.5rem;
  padding-block: 0.25rem; padding-inline: 1rem 0.25rem;
  border-bottom: 2px solid var(--line);
}
.head .title { flex: 1; min-width: 0; font-weight: 700; overflow-wrap: anywhere; }
.head .close {
  flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  border: 2px solid transparent; background: transparent; color: var(--fg); cursor: pointer;
}
.head .close:hover { border-color: var(--fg); }
.pop.sheet .panel { translate: 0 var(--sheet-drag, 0px); transition: translate 160ms ease-out; }
.pop.sheet .panel[data-dragging] { transition: none; }
.pop.sheet .row { min-height: 56px; padding-inline: 1rem; font-size: max(16px, 1rem); }
.pop.sheet .glabel { padding-inline: 1rem; }
.pop.sheet .filter input { font-size: max(16px, 1em); }

@media (pointer: coarse) {
  .trigger, .filter input { font-size: max(16px, 1em); }
}
@media (forced-colors: active) {
  .trigger, .filter input { border-color: ButtonText; }
  .panel { border-color: CanvasText; }
  .row.active { forced-color-adjust: none; background: Highlight; color: HighlightText; }
  .row.active .desc { color: HighlightText; }
  .row.active::before { background: HighlightText; }
  .row[aria-disabled="true"] { color: GrayText; }
  .pop.sheet { background: transparent; }
  .handle span { background: CanvasText; }
}
`;

// How long the typed letters of a typeahead hold together, in milliseconds.
const typeaheadFor = 500;
// How far PageUp and PageDown move.
const page = 10;
// The popup's gap to its trigger and its least distance to the viewport's edge.
const gap = 4;
const edge = 8;

type Row = {
  option: HTMLOptionElement;
  el: HTMLElement;
  key: string;
  label: string;
  disabled: boolean;
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase();
const labelOf = (o: HTMLOptionElement) => clean(o.getAttribute("label") ?? o.textContent ?? "");
const disabledOf = (o: HTMLOptionElement) =>
  o.disabled || (o.parentElement instanceof HTMLOptGroupElement && o.parentElement.disabled);

// words is an option's label, in its own direction where it has one, set
// apart so the row keeps the list's alignment and order.
const words = (o: HTMLOptionElement, label: string): Node | string => {
  const dir = o.getAttribute("dir");
  return dir ? h("bdi", { dir }, label) : label;
};

// The browser's own words for a required select left empty, in the reader's language.
function missingMessage(): string {
  const s = document.createElement("select");
  s.required = true;
  s.append(document.createElement("option"));
  return s.validationMessage ?? "";
}

// How the trigger looks: a field's box (the default), a button's, or a
// quiet one that shows its box only under the pointer, as in a menu bar.
export type SelectLook = "field" | "button" | "quiet";

// A state's fill for the trigger, as an item's or a pull request's state
// chip has it, so a control that changes the state shows it.
export type SelectTone = "doing" | "done" | "pull-open" | "pull-merged" | "pull-closed";

let next = 0;

// <piperun-select name="branch" aria-label="Branch">
//   <option value="main">main</option>
//   <optgroup label="Tags"><option value="v1" data-icon="tag" data-description="Latest">v1</option></optgroup>
// </piperun-select>:
// a select drawn in the house look, from the caller's options and groups,
// with an icon (data-icon) and a second line (data-description) per
// option. It is the WAI-ARIA select-only combobox: the focus stays on the
// trigger and the active option is announced through
// aria-activedescendant. searchable adds a filter field above the list.
// On a fine pointer the list opens anchored to the trigger, in the top
// layer, flipped to stay in view; on a touch screen or a narrow one it is
// a sheet from the bottom. It takes part in its form under name, with
// required, validity and reset, and sends input and change as a select
// does when the reader picks an option.
export class PiperunSelect extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "disabled",
    "required",
    "placeholder",
    "searchable",
    "mono",
    "value",
    "aria-label",
    "aria-labelledby",
    "aria-description",
    "aria-required",
    "aria-invalid",
    "filter-label",
    "filter-placeholder",
    "empty-label",
    "required-message",
  ];
  #id = `piperun-select-${++next}`;
  #value = h("span", { class: "value", part: "value" });
  #trigger = h(
    "div",
    {
      class: "trigger",
      part: "trigger",
      role: "combobox",
      tabindex: "0",
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
      "aria-controls": `${this.#id}-list`,
    },
    this.#value,
  );
  #title = h("span", { class: "title", "aria-hidden": "true" });
  #close = h("button", { class: "close", part: "close", type: "button", tabindex: "-1" });
  #head = h("div", { class: "head", part: "head" }, this.#title, this.#close);
  #handle = h("div", { class: "handle", part: "handle", "aria-hidden": "true" }, h("span"));
  #input = h("input", {
    type: "search",
    role: "combobox",
    "aria-autocomplete": "list",
    "aria-expanded": "true",
    "aria-controls": `${this.#id}-list`,
    autocomplete: "off",
    spellcheck: "false",
    part: "filter",
  });
  #filter = h("div", { class: "filter", hidden: true }, this.#input);
  #list = h("div", {
    class: "list",
    part: "listbox",
    role: "listbox",
    id: `${this.#id}-list`,
    tabindex: "-1",
  });
  #none = h("p", { class: "none", part: "empty", role: "status", hidden: true });
  #pop = h(
    "div",
    { class: "pop", part: "popup", popover: "manual" },
    h(
      "div",
      { class: "panel", part: "panel" },
      this.#handle,
      this.#head,
      this.#filter,
      this.#list,
      this.#none,
    ),
  );
  #internals: ElementInternals | null = null;
  #rows: Row[] = [];
  #selected: HTMLOptionElement | null = null;
  // want is a value asked for before its option is there, as when the
  // options load later; it is picked once the option arrives.
  #want: string | null = null;
  #dirty = false;
  #formDisabled = false;
  #custom = "";
  #active = -1;
  #open = false;
  #sheet = false;
  #typed = "";
  #typedAt = 0;
  #overflow = "";
  #gutter = "";
  #pointer = "";
  #reading = false;
  #observer = new MutationObserver((records) => {
    if (records.some((r) => this.#relevant(r))) this.#schedule();
  });

  constructor() {
    super(css, { delegatesFocus: true });
    const chevron = iconSVG("chevron", 16);
    chevron.classList.add("chevron");
    this.#trigger.append(chevron);
    const glass = iconSVG("search", 16);
    this.#filter.prepend(glass);
    this.root.append(this.#trigger, this.#pop);
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    this.#trigger.addEventListener("pointerdown", (e) => {
      this.#pointer = e.pointerType;
    });
    this.#trigger.addEventListener("click", () => {
      if (this.#off()) return;
      if (this.#open) this.close();
      // A tap opening the sheet leaves the filter alone, so the phone's
      // keyboard doesn't cover the list; a tap on the filter brings it.
      else this.#show(!(narrow(this) && this.#pointer === "touch"));
      this.#pointer = "";
    });
    this.#trigger.addEventListener("keydown", (e) => this.#key(e, false));
    this.#input.addEventListener("keydown", (e) => this.#key(e, true));
    // The filter's typing is the list's own business, not the page's.
    this.#input.addEventListener("input", (e) => {
      e.stopPropagation();
      this.#apply();
      this.#activate(this.#step(-1, 1), true);
    });
    // The list never takes the focus: it stays on the trigger or the filter.
    this.#list.addEventListener("pointerdown", (e) => e.preventDefault());
    this.#list.addEventListener("click", (e) => {
      const row = this.#rowOf(e);
      if (row && !row.disabled) this.#commit(row.option);
    });
    this.#list.addEventListener("pointermove", (e) => {
      const row = this.#rowOf(e);
      if (row && !row.disabled) this.#activate(this.#rows.indexOf(row), false);
    });
    // A tap on the sheet's shade, its close button or a drag down on its
    // handle closes it; the focus stays on the trigger.
    const panel = this.#pop.firstElementChild as HTMLElement;
    onShadeTap(
      this.#pop,
      () => panel,
      () => this.#dismiss(),
    );
    this.#close.append(iconSVG("x", 20));
    this.#close.addEventListener("pointerdown", (e) => e.preventDefault());
    this.#close.addEventListener("click", () => this.#dismiss());
    dragToClose({
      box: panel,
      grips: () => [this.#handle, this.#head],
      scroller: this.#list,
      close: () => this.#dismiss(),
      can: () => this.#sheet,
    });
    this.addEventListener("focusout", (e) => {
      const to = e.relatedTarget;
      if (this.#open && !(to instanceof Node && (to === this || this.contains(to)))) {
        this.#hide(false);
      }
    });
    // A label's click arrives on the host: it focuses the trigger, as a
    // label does a select, without opening the list.
    this.addEventListener("click", (e) => {
      if (e.composedPath()[0] === this && !this.#off()) this.#trigger.focus();
    });
    this.addEventListener("focusin", () => this.#name());
    upgrade(this, ["value", "disabled", "required", "name", "form"]);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Labels named by for may follow the element.
    queueMicrotask(() => this.#name());
  }

  disconnectedCallback(): void {
    if (this.#open) this.#hide(false);
  }

  get value(): string {
    this.#flush();
    return this.#selected?.value ?? "";
  }
  set value(v: string) {
    this.#dirty = true;
    const s = String(v ?? "");
    const o = this.options.find((o) => o.value === s) ?? null;
    this.#want = o || s === "" ? null : s;
    this.#select(o);
  }

  get name(): string {
    return this.getAttribute("name") ?? "";
  }
  set name(v: string) {
    reflect(this, "name", v);
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }
  set disabled(v: boolean) {
    this.toggleAttribute("disabled", !!v);
  }

  get required(): boolean {
    return this.hasAttribute("required");
  }
  set required(v: boolean) {
    this.toggleAttribute("required", !!v);
  }

  get type(): string {
    return "select-one";
  }

  // options are the caller's options, in order, groups included.
  get options(): HTMLOptionElement[] {
    return [
      ...this.querySelectorAll<HTMLOptionElement>(":scope > option, :scope > optgroup > option"),
    ];
  }

  get selectedOptions(): HTMLOptionElement[] {
    this.#flush();
    return this.#selected ? [this.#selected] : [];
  }

  get selectedIndex(): number {
    this.#flush();
    return this.#selected ? this.options.indexOf(this.#selected) : -1;
  }
  set selectedIndex(i: number) {
    this.#dirty = true;
    this.#want = null;
    this.#select(this.options[i] ?? null);
  }

  get open(): boolean {
    return this.#open;
  }

  get form(): HTMLFormElement | null {
    return this.#internals?.form ?? formOf(this);
  }
  // form takes the id of a form elsewhere in the page, as the attribute
  // does; React sets the form prop this way.
  set form(id: string | null) {
    reflect(this, "form", id);
  }
  get labels(): NodeList | readonly Element[] {
    return this.#internals?.labels ?? [];
  }
  get validity(): ValidityState | undefined {
    return this.#internals?.validity;
  }
  get validationMessage(): string {
    return this.#internals?.validationMessage ?? "";
  }
  get willValidate(): boolean {
    return this.#internals?.willValidate ?? false;
  }
  checkValidity(): boolean {
    return this.#internals?.checkValidity() ?? true;
  }
  reportValidity(): boolean {
    return this.#internals?.reportValidity() ?? true;
  }
  setCustomValidity(message: string): void {
    this.#custom = message;
    this.#validate();
  }

  // showPicker opens the list, as it does on a select.
  showPicker(): void {
    if (!this.#off()) this.#show(true);
  }

  // close closes the list without changing the value, and puts the focus
  // on the trigger if it was in the list's filter.
  close(): void {
    this.#hide(true);
  }

  // dismiss closes the list from its sheet, and leaves the focus on the trigger.
  #dismiss(): void {
    this.#hide(false);
    this.#trigger.focus({ preventScroll: true });
  }

  override focus(options?: FocusOptions): void {
    this.#trigger.focus(options);
  }

  formResetCallback(): void {
    this.#dirty = false;
    this.#want = null;
    this.#select(this.#fallback(this.options));
  }

  formDisabledCallback(disabled: boolean): void {
    this.#formDisabled = disabled;
    this.render();
  }

  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === "string") this.value = state;
  }

  #off(): boolean {
    return this.disabled || this.#formDisabled;
  }

  // flush reads options changed since the last read at once, so a value
  // read right after a change is the new one, not the option just removed.
  #flush(): void {
    if (this.#observer.takeRecords().some((r) => this.#relevant(r))) this.#read();
  }

  #relevant(r: MutationRecord): boolean {
    return r.target !== this || r.type === "childList";
  }

  #schedule(): void {
    if (this.#reading) return;
    this.#reading = true;
    queueMicrotask(() => {
      this.#reading = false;
      this.#read();
    });
  }

  // fallback is the option a select starts on: the one the value attribute
  // names, else the last marked selected, else the one it shows now if it
  // is still there (new options don't move it, as in a select), else (with
  // no placeholder) the first that can be picked.
  #fallback(
    options: HTMLOptionElement[],
    shown: HTMLOptionElement | null = null,
  ): HTMLOptionElement | null {
    const v = this.getAttribute("value");
    const named = v === null ? undefined : options.find((o) => o.value === v);
    if (named) return named;
    const marked = options.filter((o) => o.hasAttribute("selected")).at(-1);
    if (marked) return marked;
    if (shown && options.includes(shown) && !disabledOf(shown)) return shown;
    if (this.hasAttribute("placeholder")) return null;
    return options.find((o) => !disabledOf(o)) ?? null;
  }

  // read draws the list again from the caller's options and keeps the
  // selection where it can.
  #read(): void {
    const options = this.options;
    const active = this.#rows[this.#active]?.option;
    this.#rows = [];
    const out: HTMLElement[] = [];
    let groupOf: HTMLOptGroupElement | null = null;
    let groupEl: HTMLElement | null = null;
    let n = 0;
    for (const o of options) {
      if (o.hidden) continue;
      const parent = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null;
      if (parent !== groupOf) {
        groupOf = parent;
        groupEl = null;
        if (parent) {
          const gid = `${this.#id}-g${n}`;
          groupEl = h(
            "div",
            { class: "group", role: "group", "aria-labelledby": gid },
            h("div", { class: "glabel", id: gid, part: "group-label" }, clean(parent.label)),
          );
          out.push(groupEl);
        }
      }
      const row = this.#row(o, n++);
      this.#rows.push(row);
      if (groupEl) groupEl.append(row.el);
      else out.push(row.el);
    }
    this.#list.replaceChildren(...out);
    const gone = this.#selected;
    if (gone && !options.includes(gone)) {
      // An option replaced by a new one with the same value, as when a list
      // is drawn again, keeps the selection; a value set from code that has
      // no option now is held until one arrives.
      const same = options.find((o) => o.value === gone.value) ?? null;
      if (this.#dirty && !same) this.#want ??= gone.value;
      this.#selected = same;
    }
    if (this.#want !== null) {
      const o = options.find((o) => o.value === this.#want);
      if (o) {
        this.#selected = o;
        this.#want = null;
      }
    }
    if ((!this.#dirty && this.#want === null) || (!this.#selected && this.#want === null)) {
      this.#selected = this.#fallback(options, this.#selected);
    }
    this.#active = active ? this.#rows.findIndex((r) => r.option === active) : -1;
    this.#apply();
    this.#sync();
    if (this.#open) this.#place();
  }

  #row(o: HTMLOptionElement, n: number): Row {
    const label = labelOf(o);
    const description = clean(o.dataset.description ?? "");
    const disabled = disabledOf(o);
    const id = `${this.#id}-o${n}`;
    const text = h("span", { class: "text" }, h("span", { class: "label" }, words(o, label)));
    const el = h("div", { class: "row", part: "option", role: "option", id }, text);
    if (this.hasAttribute("mono")) text.firstElementChild?.classList.add("mono");
    if (description) {
      // A description is often in words of its own (a branch's last commit,
      // a person's name), so its direction is its own too.
      text.append(h("span", { class: "desc", id: `${id}-d`, dir: "auto" }, description));
      el.setAttribute("aria-describedby", `${id}-d`);
    }
    const icon = o.dataset.icon ?? null;
    if (isIcon(icon)) {
      const i = document.createElement("piperun-icon");
      i.setAttribute("name", icon);
      i.setAttribute("size", "16");
      el.prepend(i);
    }
    const lang = o.getAttribute("lang");
    if (lang) el.setAttribute("lang", lang);
    if (disabled) el.setAttribute("aria-disabled", "true");
    const tick = iconSVG("check", 16);
    tick.classList.add("tick");
    el.append(tick);
    return { option: o, el, key: fold(`${label} ${description}`), label: fold(label), disabled };
  }

  #rowOf(e: Event): Row | undefined {
    const el = e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains("row"));
    return el ? this.#rows.find((r) => r.el === el) : undefined;
  }

  // select makes o the selection without telling anyone, as setting a
  // select's value from code does.
  #select(o: HTMLOptionElement | null): void {
    this.#selected = o;
    this.#sync();
  }

  // commit is the reader's pick: it closes the list and, if the value
  // changed, sends input and change.
  #commit(o: HTMLOptionElement): void {
    const changed = o !== this.#selected;
    this.#dirty = true;
    this.#want = null;
    this.#select(o);
    this.#hide(true);
    if (!changed) return;
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // sync shows the selection on the trigger and in the list, and gives the form its value.
  #sync(): void {
    const o = this.#selected;
    for (const r of this.#rows) r.el.setAttribute("aria-selected", String(r.option === o));
    const parts: (Node | string)[] = [];
    if (o) {
      const icon = o.dataset.icon ?? null;
      if (isIcon(icon)) {
        const i = document.createElement("piperun-icon");
        i.setAttribute("name", icon);
        i.setAttribute("size", "16");
        parts.push(i);
      }
      const text = h("span", { class: "text" }, words(o, labelOf(o)));
      if (this.hasAttribute("mono")) text.classList.add("mono");
      const lang = o.getAttribute("lang");
      if (lang) text.setAttribute("lang", lang);
      parts.push(text);
    } else {
      parts.push(
        h("span", { class: "text placeholder" }, this.getAttribute("placeholder") ?? "\u00a0"),
      );
    }
    this.#value.replaceChildren(...parts);
    this.#internals?.setFormValue?.(o ? o.value : null);
    this.#validate();
  }

  #validate(): void {
    const set = this.#internals?.setValidity?.bind(this.#internals);
    if (!set) return;
    if (this.#custom) {
      set({ customError: true }, this.#custom, this.#trigger);
    } else if (this.required && !this.#selected?.value) {
      const message = this.getAttribute("required-message") || missingMessage() || "\u200b";
      set({ valueMissing: true }, message, this.#trigger);
    } else {
      set({});
    }
  }

  // name gives the trigger, the list and the filter the select's name:
  // its aria-label, the text of what aria-labelledby names, or its labels.
  #name(): void {
    let name = clean(this.getAttribute("aria-label") ?? "");
    const by = this.getAttribute("aria-labelledby");
    const root = this.getRootNode() as Document | ShadowRoot;
    if (!name && by && typeof root.getElementById === "function") {
      name = clean(
        by
          .split(/\s+/)
          .map((id) => this.#textOf(root.getElementById(id)))
          .join(" "),
      );
    }
    if (!name) {
      name = clean([...this.labels].map((l) => this.#textOf(l)).join(" "));
    }
    for (const el of [this.#trigger, this.#list]) {
      if (name) el.setAttribute("aria-label", name);
      else el.removeAttribute("aria-label");
    }
    this.#title.textContent = name;
    const filter = this.getAttribute("filter-label") || name;
    if (filter) this.#input.setAttribute("aria-label", filter);
    else this.#input.removeAttribute("aria-label");
  }

  // textOf is an element's text without the select's own, which a label
  // around it holds too: its options.
  #textOf(el: Node | null): string {
    if (!el) return "";
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text = "";
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!this.contains(n)) text += n.textContent ?? "";
    }
    return text;
  }

  // apply shows the rows that match the filter, and the groups that still hold one.
  #apply(): void {
    const q = this.hasAttribute("searchable") && this.#open ? fold(this.#input.value.trim()) : "";
    let shown = 0;
    for (const r of this.#rows) {
      r.el.hidden = q !== "" && !r.key.includes(q);
      if (!r.el.hidden) shown++;
    }
    for (const g of this.#list.querySelectorAll<HTMLElement>(".group")) {
      g.hidden = ![...g.querySelectorAll<HTMLElement>(".row")].some((r) => !r.hidden);
    }
    const empty = this.getAttribute("empty-label") ?? "";
    this.#none.textContent = shown === 0 ? empty : "";
    this.#none.hidden = shown > 0 || !empty;
  }

  // step finds the next option that can be picked and is shown, from index
  // from in direction by, going at most count past it; -1 when there is none.
  #step(from: number, by: 1 | -1, count = 1): number {
    let found = -1;
    let left = count;
    for (let i = from + by; i >= 0 && i < this.#rows.length; i += by) {
      const r = this.#rows[i];
      if (!r || r.disabled || r.el.hidden) continue;
      found = i;
      if (--left <= 0) break;
    }
    return found;
  }

  #activate(i: number, reveal: boolean): void {
    this.#rows[this.#active]?.el.classList.remove("active");
    this.#active = i;
    const row = this.#rows[i];
    const owner = this.#focusedInput() ? this.#input : this.#trigger;
    for (const el of [this.#trigger, this.#input]) {
      if (row && el === owner) el.setAttribute("aria-activedescendant", row.el.id);
      else el.removeAttribute("aria-activedescendant");
    }
    if (!row) return;
    row.el.classList.add("active");
    if (reveal) this.#reveal(row.el);
  }

  #focusedInput(): boolean {
    return this.root.activeElement === this.#input;
  }

  // reveal scrolls the list, and only the list, to show the row.
  #reveal(el: HTMLElement): void {
    const list = this.#list;
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }

  #show(focusFilter: boolean): void {
    if (this.#open || !this.isConnected) return;
    this.#name();
    this.#open = true;
    this.#sheet = narrow(this);
    this.#close.setAttribute("aria-label", this.getAttribute("close-label") || "Close");
    this.#pop.classList.toggle("sheet", this.#sheet);
    const searchable = this.hasAttribute("searchable");
    this.#filter.hidden = !searchable;
    this.#input.value = "";
    this.#input.placeholder = this.getAttribute("filter-placeholder") ?? "";
    this.#apply();
    this.#pop.classList.add("open");
    try {
      this.#pop.showPopover?.();
    } catch {
      // Not connected or already shown: the fixed position still holds.
    }
    this.#trigger.setAttribute("aria-expanded", "true");
    if (this.#sheet) this.#lock();
    this.#place();
    window.addEventListener("resize", this.#onMove);
    window.visualViewport?.addEventListener("resize", this.#onMove);
    document.addEventListener("scroll", this.#onMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", this.#onOutside, { capture: true });
    if (searchable && focusFilter) this.#input.focus();
    const at = this.#rows.findIndex((r) => r.option === this.#selected);
    const row = this.#rows[at];
    this.#activate(row && !row.disabled ? at : this.#step(-1, 1), true);
  }

  #hide(refocus: boolean): void {
    if (!this.#open) return;
    const inside = this.#focusedInput();
    this.#open = false;
    this.#typed = "";
    this.#activate(-1, false);
    this.#pop.classList.remove("open");
    try {
      this.#pop.hidePopover?.();
    } catch {
      // Already hidden.
    }
    this.#trigger.setAttribute("aria-expanded", "false");
    if (this.#sheet) this.#unlock();
    window.removeEventListener("resize", this.#onMove);
    window.visualViewport?.removeEventListener("resize", this.#onMove);
    document.removeEventListener("scroll", this.#onMove, { capture: true });
    document.removeEventListener("pointerdown", this.#onOutside, { capture: true });
    if (inside && refocus) this.#trigger.focus();
    this.#input.value = "";
    this.#apply();
  }

  #onMove = (e: Event): void => {
    // Scrolling the list itself moves nothing.
    if (e.type === "scroll" && e.composedPath().includes(this.#list)) return;
    if (!this.#open) return;
    if (narrow(this) !== this.#sheet) {
      this.#hide(false);
      return;
    }
    this.#place();
  };

  #onOutside = (e: PointerEvent): void => {
    if (!e.composedPath().includes(this)) this.#hide(false);
  };

  // lock holds the page still under the sheet. Where the page has a
  // scrollbar that takes room, its gutter stays, so nothing moves.
  #lock(): void {
    const html = document.documentElement;
    this.#overflow = html.style.overflow;
    this.#gutter = html.style.scrollbarGutter;
    if (window.innerWidth > html.clientWidth) html.style.scrollbarGutter = "stable";
    html.style.overflow = "hidden";
  }

  #unlock(): void {
    const html = document.documentElement;
    html.style.overflow = this.#overflow;
    html.style.scrollbarGutter = this.#gutter;
  }

  // place puts the popup under the trigger, or over it where there is more
  // room there, its start edge on the trigger's, inside the viewport.
  #place(): void {
    const pop = this.#pop;
    if (this.#sheet) {
      for (const p of ["top", "left", "min-width", "max-width", "max-height"]) {
        pop.style.removeProperty(p);
      }
      pop.classList.remove("up");
      return;
    }
    const r = this.#trigger.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    const cap = Math.min(24 * 16, Math.max(vh * 0.6, 12 * 16));
    pop.style.minWidth = `${Math.min(r.width, vw - 2 * edge)}px`;
    pop.style.maxWidth = `${Math.max(0, Math.min(32 * 16, vw - 2 * edge))}px`;
    pop.style.maxHeight = `${cap}px`;
    const want = pop.offsetHeight;
    const below = vh - r.bottom - gap - edge;
    const above = r.top - gap - edge;
    const down = want <= below || below >= above;
    const height = Math.max(0, Math.min(want, down ? below : above));
    pop.style.maxHeight = `${height}px`;
    pop.classList.toggle("up", !down);
    const width = pop.offsetWidth;
    const rtl = getComputedStyle(this).direction === "rtl";
    const start = rtl ? r.right - width : r.left;
    const left = Math.min(Math.max(start, edge), Math.max(edge, vw - edge - width));
    pop.style.left = `${left}px`;
    pop.style.top = `${down ? r.bottom + gap : r.top - gap - height}px`;
    const row = this.#rows[this.#active];
    if (row) this.#reveal(row.el);
  }

  // typeahead moves to the next option whose label starts with what was
  // typed in the last moment; the same letter again goes to the next one.
  #typeahead(key: string): void {
    const now = Date.now();
    if (now - this.#typedAt > typeaheadFor) this.#typed = "";
    this.#typedAt = now;
    this.#typed += fold(key);
    const t = this.#typed;
    const same = [...t].every((c) => c === t[0]);
    const want = same ? t.slice(0, 1) : t;
    const from = same ? this.#active + 1 : Math.max(this.#active, 0);
    const n = this.#rows.length;
    for (let k = 0; k < n; k++) {
      const i = (from + k) % n;
      const r = this.#rows[i];
      if (r && !r.disabled && !r.el.hidden && r.label.startsWith(want)) {
        this.#activate(i, true);
        return;
      }
    }
  }

  #key(e: KeyboardEvent, filter: boolean): void {
    if (e.isComposing || this.#off()) return;
    const open = this.#open;
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    const typing = this.#typed !== "" && Date.now() - this.#typedAt <= typeaheadFor;
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key) && !(e.key === " " && typing)) {
        handled();
        this.#show(true);
      } else if (e.key === "Home" || e.key === "End") {
        handled();
        this.#show(true);
        this.#activate(
          e.key === "Home" ? this.#step(-1, 1) : this.#step(this.#rows.length, -1),
          true,
        );
      } else if (printable) {
        handled();
        if (this.hasAttribute("searchable")) {
          this.#show(true);
          this.#input.value = e.key;
          this.#apply();
          this.#activate(this.#step(-1, 1), true);
        } else {
          this.#show(true);
          this.#typeahead(e.key);
        }
      }
      return;
    }
    const at = this.#active;
    switch (e.key) {
      case "ArrowDown": {
        handled();
        const i = this.#step(at, 1);
        if (i >= 0) this.#activate(i, true);
        return;
      }
      case "ArrowUp": {
        handled();
        if (e.altKey) {
          const row = this.#rows[at];
          if (row) this.#commit(row.option);
          else this.close();
          return;
        }
        const i = this.#step(at, -1);
        if (i >= 0) this.#activate(i, true);
        return;
      }
      case "PageDown":
      case "PageUp": {
        handled();
        const by = e.key === "PageDown" ? 1 : -1;
        const i = this.#step(at, by, page);
        if (i >= 0) this.#activate(i, true);
        return;
      }
      case "Home":
      case "End": {
        // In the filter, Home and End move the caret.
        if (filter) return;
        handled();
        this.#activate(
          e.key === "Home" ? this.#step(-1, 1) : this.#step(this.#rows.length, -1),
          true,
        );
        return;
      }
      case "Escape":
        handled();
        this.close();
        return;
      case "Enter": {
        handled();
        const row = this.#rows[at];
        if (row) this.#commit(row.option);
        else this.close();
        return;
      }
      case "Tab": {
        // Tab takes the active option and moves on as usual, from the trigger.
        const row = this.#rows[at];
        if (filter) this.#trigger.focus();
        if (row) this.#commit(row.option);
        else this.#hide(false);
        return;
      }
      case " ":
        if (filter) return;
        handled();
        if (typing) {
          this.#typeahead(" ");
          return;
        }
        {
          const row = this.#rows[at];
          if (row) this.#commit(row.option);
          else this.close();
        }
        return;
    }
    if (printable && !filter) {
      handled();
      this.#typeahead(e.key);
    }
  }

  protected render(): void {
    this.#name();
    const off = this.#off();
    if (off) {
      this.#trigger.setAttribute("aria-disabled", "true");
      this.#trigger.removeAttribute("tabindex");
      if (this.#open) this.#hide(false);
    } else {
      this.#trigger.removeAttribute("aria-disabled");
      this.#trigger.tabIndex = 0;
    }
    if (this.required || this.getAttribute("aria-required") === "true")
      this.#trigger.setAttribute("aria-required", "true");
    else this.#trigger.removeAttribute("aria-required");
    for (const a of ["aria-description", "aria-invalid"]) {
      const v = this.getAttribute(a);
      if (v === null) this.#trigger.removeAttribute(a);
      else this.#trigger.setAttribute(a, v);
    }
    // Until someone picks, value and the options' selected attributes say
    // where the select starts: read falls back to them.
    this.#read();
  }
}
