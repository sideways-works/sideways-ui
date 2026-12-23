import { Base, formOf, h, reflect, upgrade } from "./base";
import { iconSVG } from "./icons";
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
:host([aria-invalid="true"]) .trigger { border-color: var(--fail); }
.trigger[aria-disabled="true"] { opacity: 0.6; cursor: default; }
.value { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.placeholder { color: var(--muted); }
.trigger > svg { flex-shrink: 0; color: var(--muted); }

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
  width: 20.5rem; max-width: 100%;
  background: var(--panel); color: var(--fg);
  border: 2px solid var(--fg); box-shadow: var(--lift, 4px 4px 0 var(--stack1));
}
.body { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0.5rem; }
.head, .handle { display: none; }
.nav { display: flex; align-items: center; gap: 0.25rem; }
/* A month's name breaks only between words, also in Chinese and Japanese. */
.month { flex: 1; min-width: 0; text-align: center; font-weight: 700; word-break: keep-all; overflow-wrap: anywhere; }
.nav button, .head .close {
  flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  border: 2px solid transparent; background: transparent; color: var(--fg); cursor: pointer;
}
/* The month buttons stay 44 pixels wide at any text size, so the month's
   name keeps the room. */
.nav button { width: 44px; }
.nav button:hover:not(:disabled), .head .close:hover { border-color: var(--fg); }
.nav button:disabled { color: var(--muted); opacity: 0.5; cursor: default; }
:host(:dir(rtl)) .flip { scale: -1 1; }
.prev svg { rotate: 180deg; }

table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-block-start: 0.25rem; }
th {
  padding-block: 0.25rem; font-size: 0.75rem; line-height: 1.4; font-weight: 700;
  color: var(--muted); text-align: center; overflow: hidden;
}
td { padding: 0; height: var(--target, 2.75rem); text-align: center; font-variant-numeric: tabular-nums; }
/* With a mouse the days are smaller, so the month fits under a field. */
.pop:not(.sheet) td { height: 2.25rem; }
td.day { cursor: pointer; -webkit-tap-highlight-color: transparent; }
td.day:hover { background: var(--sel); }
td.day[aria-current="date"] { box-shadow: inset 0 0 0 2px var(--muted); }
td.day[aria-selected="true"] { background: var(--fg); color: var(--bg); font-weight: 700; box-shadow: none; }
td.day[aria-disabled="true"] { color: var(--muted); opacity: 0.6; cursor: default; background: transparent; }
td.day:focus-visible { position: relative; outline-offset: -3px; box-shadow: none; }

.foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; padding-block-start: 0.5rem; }
.foot button {
  min-height: var(--target, 2.75rem); padding-inline: 0.875rem; border: 2px solid currentColor;
  background: transparent; color: var(--fg); font-weight: 600; cursor: pointer;
}
.foot button:hover:not(:disabled) { background: var(--sel); }
.foot button:disabled { color: var(--muted); cursor: default; }
.foot .clear { margin-inline-start: auto; }

.pop.sheet {
  inset: 0; width: auto; max-width: none; max-height: none; justify-content: flex-end;
  background: rgb(0 0 0 / 0.5); animation: none;
}
.pop.sheet .panel {
  width: auto; max-height: min(90dvh, calc(100% - 2rem)); border: 0;
  border-top: var(--rule, 2px) solid var(--fg); box-shadow: none; background: var(--bg);
  padding-bottom: env(safe-area-inset-bottom);
  padding-left: env(safe-area-inset-left); padding-right: env(safe-area-inset-right);
  animation: sheet-in 160ms ease-out;
  translate: 0 var(--sheet-drag, 0px); transition: translate 160ms ease-out;
}
.pop.sheet .panel[data-dragging] { transition: none; }
@keyframes sheet-in { from { translate: 0 1.5rem; opacity: 0; } }
/* The handle and the head drag the sheet; the handle takes presses 44
   pixels tall, reaching down beside the close button. */
.pop.sheet .handle {
  position: relative; display: flex; flex-shrink: 0; justify-content: center; align-items: center;
  height: 1.25rem; margin-inline: 3rem; touch-action: none; cursor: grab;
}
.pop.sheet .handle::after { content: ""; position: absolute; inset: 0 0 -1.5rem; }
.handle span { width: 2.5rem; height: 0.3125rem; border-radius: 999px; background: var(--muted); }
.pop.sheet .head {
  display: flex; flex-shrink: 0; align-items: center; gap: 0.5rem; touch-action: none;
  padding-block: 0.25rem; padding-inline: 1rem 0.25rem; border-bottom: 2px solid var(--line);
}
.head .title { flex: 1; min-width: 0; font-weight: 700; overflow-wrap: anywhere; }
.head .close:hover { border-color: var(--fg); }
.pop.sheet .body { padding-inline: 0.75rem; }
.pop.sheet td, .pop.sheet .foot button { font-size: max(16px, 1rem); }

@media (pointer: coarse) {
  .trigger { font-size: max(16px, 1em); }
}
@media (forced-colors: active) {
  .trigger { border-color: ButtonText; }
  .panel { border-color: CanvasText; }
  td.day[aria-selected="true"] { forced-color-adjust: none; background: Highlight; color: HighlightText; }
  td.day[aria-current="date"] { box-shadow: none; outline: 2px solid CanvasText; outline-offset: -2px; }
  td.day[aria-disabled="true"] { color: GrayText; }
  .pop.sheet { background: transparent; }
  .handle span { background: CanvasText; }
}
`;

// The words a picker shows or says that the browser can't name itself:
// month and weekday names come from the page's language through Intl.
export type DatePickerLabels = {
  // choose names the calendar when the picker has no name of its own.
  choose: string;
  previous: string;
  next: string;
  today: string;
  clear: string;
  close: string;
  // required is said when a required picker is left empty; empty for the browser's own words.
  required: string;
  // tooEarly and tooLate are said for a date before min or after max,
  // with {date} standing for min or max; empty for the browser's own words.
  tooEarly: string;
  tooLate: string;
};

export const datePickerLabels: DatePickerLabels = {
  choose: "Choose a date",
  previous: "Previous month",
  next: "Next month",
  today: "Today",
  clear: "Clear",
  close: "Close",
  required: "",
  tooEarly: "",
  tooLate: "",
};

// The popup's gap to its trigger and its least distance to the viewport's edge.
const gap = 4;
const edge = 8;
const dayMs = 86_400_000;

// A date is a whole number of days since 1970-01-01, counted in UTC, so
// no time zone or daylight saving change ever moves it by a day.
type Day = number;

const dayOf = (y: number, m: number, d: number): Day => {
  const t = new Date(0);
  t.setUTCFullYear(y, m, d);
  return Math.round(t.getTime() / dayMs);
};
const partsOf = (n: Day) => {
  const t = new Date(n * dayMs);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), wd: t.getUTCDay() };
};
const daysIn = (y: number, m: number): number => partsOf(dayOf(y, m + 1, 0)).d;
const dateOf = (n: Day): Date => new Date(n * dayMs);

// parseDay reads YYYY-MM-DD as a date input's value does; null for anything else.
export function parseDay(s: string | null | undefined): Day | null {
  const m = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  if (y < 1 || mo < 0 || mo > 11 || d < 1 || d > daysIn(y, mo)) return null;
  return dayOf(y, mo, d);
}

export function formatDay(n: Day): string {
  const { y, m, d } = partsOf(n);
  return `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// addMonths moves by whole months, keeping the day where the month has it
// and taking the month's last day where it doesn't (31 January + 1 is 28 or 29 February).
const addMonths = (n: Day, k: number): Day => {
  const { y, m, d } = partsOf(n);
  const to = new Date(0);
  to.setUTCFullYear(y, m + k, 1);
  const ty = to.getUTCFullYear();
  const tm = to.getUTCMonth();
  return dayOf(ty, tm, Math.min(d, daysIn(ty, tm)));
};

const today = (): Day => {
  const t = new Date();
  return dayOf(t.getFullYear(), t.getMonth(), t.getDate());
};

// Where Intl can't say which day a week starts on (Firefox), the regions
// whose weeks start on Sunday, Saturday or Friday, from CLDR; Monday elsewhere.
const sundays = new Set(
  "AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW".split(
    " ",
  ),
);
const saturdays = new Set("AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split(" "));
const fwDays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

type WeekInfo = { firstDay?: number };
type LocaleWithWeek = Intl.Locale & { getWeekInfo?: () => WeekInfo; weekInfo?: WeekInfo };

// firstDayOf is the day a week starts on in locale, 0 for Sunday to 6 for Saturday.
export function firstDayOf(locale: string): number {
  try {
    const fw = /-u(?:-[a-z0-9]{2,8})*?-fw-([a-z]{3})\b/i.exec(locale)?.[1]?.toLowerCase();
    if (fw && fwDays.includes(fw)) return fwDays.indexOf(fw);
    const l = new Intl.Locale(locale) as LocaleWithWeek;
    const info = typeof l.getWeekInfo === "function" ? l.getWeekInfo() : l.weekInfo;
    if (info?.firstDay) return info.firstDay % 7;
    const region = l.maximize().region ?? "";
    if (sundays.has(region)) return 0;
    if (saturdays.has(region)) return 6;
    if (region === "MV") return 5;
    return 1;
  } catch {
    return 1;
  }
}

const formats = new Map<string, Intl.DateTimeFormat>();
const format = (locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const key = `${locale}|${JSON.stringify(opts)}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC", calendar: "gregory" });
    formats.set(key, f);
  }
  return f;
};

// The browser's own words for a date input left empty, or out of its range, in the reader's language.
function nativeMessage(attrs: Record<string, string>): string {
  const i = document.createElement("input");
  i.type = "date";
  for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v);
  return i.validationMessage ?? "";
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

let next = 0;

// The pickers on the page, drawn again in the new language when the
// document's lang changes, as an app switching languages does.
const shown = new Set<PiperunDatePicker>();
let langWatch: MutationObserver | null = null;
const watchLang = (el: PiperunDatePicker, on: boolean): void => {
  if (on) shown.add(el);
  else shown.delete(el);
  if (shown.size > 0 && !langWatch && typeof MutationObserver === "function") {
    langWatch = new MutationObserver(() => {
      for (const p of shown) p.relocale();
    });
    langWatch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
      subtree: true,
    });
  } else if (shown.size === 0 && langWatch) {
    langWatch.disconnect();
    langWatch = null;
  }
};

// <piperun-date-picker name="due" aria-label="Due date" min="2026-01-01"></piperun-date-picker>:
// a date field in the house look, in place of input type=date. Its value
// is the date as YYYY-MM-DD, or empty, as a date input's is. The trigger
// shows the date in the page's language; it opens a month's calendar,
// anchored to the trigger on a fine pointer and a sheet from the bottom on
// a touch screen or a narrow one. The week starts on the language's first
// day (first-day sets it, 0 for Sunday), days outside min and max can't be
// picked, and the calendar follows the page's direction. Its own words
// (the month buttons, today, clear, close) are the host's, through labels.
// It is the WAI-ARIA date picker dialog: the trigger opens a dialog whose
// days are a grid, moved through with the arrow keys, Page Up and Page
// Down (a month; with Shift, a year), Home and End (the week's ends), and
// picked with Enter or Space; Escape closes it. It takes part in its form
// under name, with required, validity and reset, and sends input and
// change when the reader picks a date.
export class PiperunDatePicker extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "disabled",
    "required",
    "placeholder",
    "value",
    "min",
    "max",
    "first-day",
    "lang",
    "aria-label",
    "aria-labelledby",
    "aria-description",
    "aria-required",
    "aria-invalid",
    "required-message",
  ];
  #id = `piperun-date-picker-${++next}`;
  #value = h("span", { class: "value", part: "value" });
  #trigger = h(
    "div",
    {
      class: "trigger",
      part: "trigger",
      role: "combobox",
      tabindex: "0",
      "aria-haspopup": "dialog",
      "aria-expanded": "false",
      "aria-controls": `${this.#id}-dialog`,
    },
    this.#value,
  );
  #title = h("span", { class: "title", "aria-hidden": "true" });
  #close = h("button", { class: "close", part: "close", type: "button" });
  #head = h("div", { class: "head", part: "head" }, this.#title, this.#close);
  #handle = h("div", { class: "handle", part: "handle", "aria-hidden": "true" }, h("span"));
  #prev = h("button", { class: "prev", part: "previous", type: "button" });
  #next = h("button", { class: "next", part: "next", type: "button" });
  #month = h("div", {
    class: "month",
    part: "month",
    id: `${this.#id}-month`,
    "aria-live": "polite",
  });
  #grid = h("table", {
    role: "grid",
    part: "grid",
    "aria-labelledby": `${this.#id}-month`,
  });
  #today = h("button", { class: "today", part: "today", type: "button" });
  #clear = h("button", { class: "clear", part: "clear", type: "button" });
  #panel = h(
    "div",
    { class: "panel", part: "panel", role: "dialog", id: `${this.#id}-dialog` },
    this.#handle,
    this.#head,
    h(
      "div",
      { class: "body", part: "body" },
      h("div", { class: "nav", part: "nav" }, this.#prev, this.#month, this.#next),
      this.#grid,
      h("div", { class: "foot", part: "foot" }, this.#today, this.#clear),
    ),
  );
  #pop = h("div", { class: "pop", part: "popup", popover: "manual" }, this.#panel);
  #internals: ElementInternals | null = null;
  #labels: DatePickerLabels = datePickerLabels;
  #day: Day | null = null;
  #dirty = false;
  #formDisabled = false;
  #custom = "";
  // focus is the day the calendar shows and the grid's focus is on.
  #focus: Day = 0;
  #open = false;
  #sheet = false;
  #overflow = "";
  #gutter = "";

  constructor() {
    super(css, { delegatesFocus: true });
    this.#trigger.append(iconSVG("calendar", 16));
    for (const b of [this.#prev, this.#next]) {
      const svg = iconSVG("chevron", 16);
      svg.setAttribute("class", "flip");
      b.append(svg);
    }
    this.#close.append(iconSVG("x", 20));
    this.root.append(this.#trigger, this.#pop);
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }

    this.#trigger.addEventListener("click", () => {
      if (this.#off()) return;
      if (this.#open) this.close();
      else this.#show();
    });
    this.#trigger.addEventListener("keydown", (e) => {
      if (e.isComposing || this.#off() || this.#open) return;
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        this.#show();
      }
    });
    this.#prev.addEventListener("click", () => this.#move(addMonths(this.#focus, -1), false));
    this.#next.addEventListener("click", () => this.#move(addMonths(this.#focus, 1), false));
    this.#today.addEventListener("click", () => {
      const t = today();
      if (this.#allowed(t)) this.#commit(t);
    });
    this.#clear.addEventListener("click", () => this.#commit(null));
    this.#close.addEventListener("click", () => this.close());
    this.#grid.addEventListener("click", (e) => {
      const n = this.#cellDay(e);
      if (n !== null && this.#allowed(n)) this.#commit(n);
    });
    this.#grid.addEventListener("keydown", (e) => this.#gridKey(e));
    this.#panel.addEventListener("keydown", (e) => this.#panelKey(e));
    onShadeTap(
      this.#pop,
      () => this.#panel,
      () => this.close(),
    );
    dragToClose({
      box: this.#panel,
      grips: () => [this.#handle, this.#head],
      scroller: this.#panel.querySelector<HTMLElement>(".body") ?? this.#panel,
      close: () => this.close(),
      can: () => this.#sheet,
    });
    this.addEventListener("focusout", (e) => {
      const to = e.relatedTarget;
      const within =
        to instanceof Node && (to === this || this.contains(to) || this.root.contains(to));
      if (this.#open && to instanceof Node && !within) this.#hide(false);
    });
    // A label's click arrives on the host: it focuses the trigger, as a
    // label does a date input, without opening the calendar.
    this.addEventListener("click", (e) => {
      if (e.composedPath()[0] === this && !this.#off()) this.#trigger.focus();
    });
    this.addEventListener("focusin", () => this.#name());
    upgrade(this, ["value", "valueAsDate", "labels", "disabled", "required", "name", "form"]);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    watchLang(this, true);
    // Labels named by for may follow the element.
    queueMicrotask(() => this.#name());
  }

  disconnectedCallback(): void {
    watchLang(this, false);
    if (this.#open) this.#hide(false);
  }

  // relocale shows the date again in the page's language, once it changed.
  relocale(): void {
    this.#sync();
  }

  // value is the date as YYYY-MM-DD, or "" for none; anything else sets "".
  get value(): string {
    return this.#day === null ? "" : formatDay(this.#day);
  }
  set value(v: string) {
    this.#dirty = true;
    this.#set(parseDay(String(v ?? "")));
  }

  // valueAsDate is the date at midnight UTC, as a date input's is.
  get valueAsDate(): Date | null {
    return this.#day === null ? null : dateOf(this.#day);
  }
  set valueAsDate(d: Date | null) {
    this.#dirty = true;
    const t = d instanceof Date ? d.getTime() : Number.NaN;
    this.#set(Number.isFinite(t) ? Math.floor(t / dayMs) : null);
  }

  get min(): string {
    return this.getAttribute("min") ?? "";
  }
  set min(v: string) {
    reflect(this, "min", v || null);
  }
  get max(): string {
    return this.getAttribute("max") ?? "";
  }
  set max(v: string) {
    reflect(this, "max", v || null);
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
    return "date";
  }

  get open(): boolean {
    return this.#open;
  }

  // labels are the picker's own words, in the page's language; what isn't
  // given stays English.
  get labels(): DatePickerLabels {
    return this.#labels;
  }
  set labels(v: Partial<DatePickerLabels> | null | undefined) {
    this.#labels = { ...datePickerLabels, ...(v ?? {}) };
    this.#words();
    this.#validate();
    if (this.#open) this.#draw(false);
  }

  get form(): HTMLFormElement | null {
    return this.#internals?.form ?? formOf(this);
  }
  set form(id: string | null) {
    reflect(this, "form", id);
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

  // showPicker opens the calendar, as it does on a date input.
  showPicker(): void {
    if (!this.#off()) this.#show();
  }

  // close closes the calendar without changing the value, and puts the
  // focus on the trigger if it was in the calendar.
  close(): void {
    this.#hide(true);
  }

  override focus(options?: FocusOptions): void {
    this.#trigger.focus(options);
  }

  formResetCallback(): void {
    this.#dirty = false;
    this.#set(parseDay(this.getAttribute("value")));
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

  // locale is the page's language where the picker is: its own lang or
  // the closest one around it, else the document's, else the browser's.
  #locale(): string {
    const tag =
      this.closest("[lang]")?.getAttribute("lang") ||
      document.documentElement.lang ||
      navigator.language ||
      "en";
    try {
      return Intl.DateTimeFormat.supportedLocalesOf([tag])[0] ? tag : "en";
    } catch {
      return "en";
    }
  }

  #firstDay(locale: string): number {
    const v = Number(this.getAttribute("first-day") ?? Number.NaN);
    return Number.isInteger(v) && v >= 0 && v <= 6 ? v : firstDayOf(locale);
  }

  #bounds(): { min: Day | null; max: Day | null } {
    return { min: parseDay(this.getAttribute("min")), max: parseDay(this.getAttribute("max")) };
  }

  #allowed(n: Day): boolean {
    const { min, max } = this.#bounds();
    return (min === null || n >= min) && (max === null || n <= max);
  }

  #clamp(n: Day): Day {
    const { min, max } = this.#bounds();
    if (max !== null && n > max) n = max;
    if (min !== null && n < min) n = min;
    return n;
  }

  #set(n: Day | null): void {
    this.#day = n;
    this.#sync();
  }

  // commit is the reader's pick (null clears): it closes the calendar and,
  // if the value changed, sends input and change.
  #commit(n: Day | null): void {
    const changed = n !== this.#day;
    this.#dirty = true;
    this.#set(n);
    this.#hide(true);
    if (!changed) return;
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // sync shows the value on the trigger and gives the form its value.
  #sync(): void {
    if (this.#day === null) {
      this.#value.className = "value placeholder";
      this.#value.textContent = this.getAttribute("placeholder") || "\u00a0";
    } else {
      this.#value.className = "value";
      this.#value.textContent = format(this.#locale(), { dateStyle: "medium" }).format(
        dateOf(this.#day),
      );
    }
    this.#internals?.setFormValue?.(this.#day === null ? null : formatDay(this.#day));
    this.#validate();
    if (this.#open) this.#draw(false);
  }

  #validate(): void {
    const set = this.#internals?.setValidity?.bind(this.#internals);
    if (!set) return;
    const { min, max } = this.#bounds();
    const l = this.#labels;
    const long = (n: Day) => format(this.#locale(), { dateStyle: "long" }).format(dateOf(n));
    const say = (own: string, english: string, n: Day, attrs: Record<string, string>) =>
      (own || "").replaceAll("{date}", long(n)) ||
      nativeMessage(attrs) ||
      english.replace("{date}", long(n));
    if (this.#custom) {
      set({ customError: true }, this.#custom, this.#trigger);
    } else if (this.#day === null) {
      if (this.required) {
        const message =
          l.required ||
          this.getAttribute("required-message") ||
          nativeMessage({ required: "" }) ||
          "Choose a date.";
        set({ valueMissing: true }, message, this.#trigger);
      } else set({});
    } else if (min !== null && this.#day < min) {
      const v = formatDay(this.#day);
      set(
        { rangeUnderflow: true },
        say(l.tooEarly, "Choose {date} or later.", min, { min: formatDay(min), value: v }),
        this.#trigger,
      );
    } else if (max !== null && this.#day > max) {
      const v = formatDay(this.#day);
      set(
        { rangeOverflow: true },
        say(l.tooLate, "Choose {date} or earlier.", max, { max: formatDay(max), value: v }),
        this.#trigger,
      );
    } else {
      set({});
    }
  }

  // name gives the trigger and the calendar the picker's name: its
  // aria-label, the text of what aria-labelledby names, or its labels.
  #name(): void {
    let name = clean(this.getAttribute("aria-label") ?? "");
    const by = this.getAttribute("aria-labelledby");
    const root = this.getRootNode() as Document | ShadowRoot;
    if (!name && by && typeof root.getElementById === "function") {
      name = clean(
        by
          .split(/\s+/)
          .map((id) => root.getElementById(id)?.textContent ?? "")
          .join(" "),
      );
    }
    if (!name) {
      const labels = this.#internals?.labels ?? [];
      name = clean([...labels].map((l) => l.textContent ?? "").join(" "));
    }
    if (name) this.#trigger.setAttribute("aria-label", name);
    else this.#trigger.removeAttribute("aria-label");
    // The calendar's words are written as it opens, so a picker never
    // shows a word its host didn't give before it is used.
    if (this.#open) this.#title.textContent = name || this.#labels.choose;
    this.#panel.setAttribute("aria-label", name || this.#labels.choose);
  }

  // words puts the host's words on the calendar's buttons, while it is open.
  #words(): void {
    if (!this.#open) {
      this.#name();
      return;
    }
    const l = this.#labels;
    this.#prev.setAttribute("aria-label", l.previous);
    this.#next.setAttribute("aria-label", l.next);
    this.#close.setAttribute("aria-label", l.close);
    this.#today.textContent = l.today;
    this.#clear.textContent = l.clear;
    this.#name();
  }

  #cellDay(e: Event): Day | null {
    const td = e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains("day"));
    const v = td?.dataset.day;
    return v === undefined ? null : Number(v);
  }

  #cell(n: Day): HTMLElement | null {
    return this.#grid.querySelector<HTMLElement>(`td[data-day="${n}"]`);
  }

  // draw shows the month that holds the focused day, as a grid of weeks
  // from the locale's first weekday; focus moves the focus onto that day.
  #draw(focus: boolean): void {
    const locale = this.#locale();
    const first = this.#firstDay(locale);
    const { y, m } = partsOf(this.#focus);
    const start = dayOf(y, m, 1);
    const lead = (partsOf(start).wd - first + 7) % 7;
    const count = daysIn(y, m);
    const { min, max } = this.#bounds();
    const now = today();
    const num = new Intl.NumberFormat(locale, { useGrouping: false });
    const full = format(locale, { dateStyle: "full" });
    const narrowDay = format(locale, { weekday: "narrow" });
    const longDay = format(locale, { weekday: "long" });

    this.#month.textContent = format(locale, { month: "long", year: "numeric" }).format(
      dateOf(start),
    );
    this.#prev.disabled = min !== null && start - 1 < min;
    this.#next.disabled = max !== null && start + count > max;
    this.#today.disabled = !this.#allowed(now);
    this.#clear.hidden = this.required || this.#day === null;

    const head = h("tr");
    for (let i = 0; i < 7; i++) {
      // 1970-01-04 was a Sunday.
      const d = dateOf(3 + ((first + i) % 7));
      head.append(
        h("th", { scope: "col", abbr: longDay.format(d) }, h("span", {}, narrowDay.format(d))),
      );
    }
    const rows: HTMLElement[] = [];
    for (let r = 0; r < 6; r++) {
      const tr = h("tr");
      for (let c = 0; c < 7; c++) {
        const i = r * 7 + c - lead;
        if (i < 0 || i >= count) {
          tr.append(h("td"));
          continue;
        }
        const n = start + i;
        const td = h(
          "td",
          {
            class: "day",
            part: "day",
            role: "gridcell",
            tabindex: n === this.#focus ? "0" : "-1",
            "data-day": String(n),
            "aria-label": full.format(dateOf(n)),
            "aria-selected": n === this.#day ? "true" : "false",
          },
          num.format(i + 1),
        );
        if (n === now) td.setAttribute("aria-current", "date");
        if ((min !== null && n < min) || (max !== null && n > max)) {
          td.setAttribute("aria-disabled", "true");
        }
        tr.append(td);
      }
      rows.push(tr);
    }
    const active = this.root.activeElement;
    const had = active instanceof HTMLElement && this.#grid.contains(active);
    this.#grid.replaceChildren(h("thead", {}, head), h("tbody", {}, ...rows));
    if (focus || had) this.#cell(this.#focus)?.focus({ preventScroll: true });
    if (this.#open && !this.#sheet) this.#place();
  }

  // move puts the focus on day n (within min and max), drawing its month
  // if it is another; focus says whether the focus goes to the grid.
  #move(n: Day, focus: boolean): void {
    this.#focus = this.#clamp(n);
    this.#draw(focus);
  }

  #gridKey(e: KeyboardEvent): void {
    if (e.isComposing) return;
    const rtl = getComputedStyle(this).direction === "rtl";
    const f = this.#focus;
    const week = (partsOf(f).wd - this.#firstDay(this.#locale()) + 7) % 7;
    let to: Day | null = null;
    switch (e.key) {
      case "ArrowLeft":
        to = f + (rtl ? 1 : -1);
        break;
      case "ArrowRight":
        to = f + (rtl ? -1 : 1);
        break;
      case "ArrowUp":
        to = f - 7;
        break;
      case "ArrowDown":
        to = f + 7;
        break;
      case "Home":
        to = f - week;
        break;
      case "End":
        to = f + 6 - week;
        break;
      case "PageUp":
        to = addMonths(f, e.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        to = addMonths(f, e.shiftKey ? 12 : 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        e.stopPropagation();
        if (this.#allowed(f)) this.#commit(f);
        return;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.#move(to, true);
  }

  // panelKey closes the calendar on Escape and keeps Tab inside it.
  #panelKey(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close();
      return;
    }
    if (e.key !== "Tab") return;
    const stops = [
      this.#sheet ? this.#close : null,
      this.#prev,
      this.#next,
      this.#cell(this.#focus),
      this.#today,
      this.#clear,
    ].filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.hidden &&
        !(el instanceof HTMLButtonElement && el.disabled),
    );
    if (stops.length === 0) return;
    e.preventDefault();
    const at = stops.indexOf(this.root.activeElement as HTMLElement);
    const i = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
    stops[i]?.focus();
  }

  #show(): void {
    if (this.#open || !this.isConnected) return;
    this.#open = true;
    this.#words();
    this.#sheet = narrow(this);
    this.#pop.classList.toggle("sheet", this.#sheet);
    this.#pop.classList.add("open");
    try {
      this.#pop.showPopover?.();
    } catch {
      // Not connected or already shown: the fixed position still holds.
    }
    this.#trigger.setAttribute("aria-expanded", "true");
    if (this.#sheet) this.#lock();
    this.#focus = this.#clamp(this.#day ?? today());
    this.#draw(true);
    this.#place();
    window.addEventListener("resize", this.#onMove);
    window.visualViewport?.addEventListener("resize", this.#onMove);
    document.addEventListener("scroll", this.#onMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", this.#onOutside, { capture: true });
  }

  #hide(refocus: boolean): void {
    if (!this.#open) return;
    const active = this.root.activeElement;
    const inside = active instanceof Node && this.#pop.contains(active);
    this.#open = false;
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
    if (inside && refocus) this.#trigger.focus({ preventScroll: true });
  }

  #onMove = (e: Event): void => {
    if (!this.#open) return;
    if (e.type === "scroll" && e.composedPath().includes(this.#pop)) return;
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

  // place puts the calendar under the trigger, or over it where there is
  // more room there, its start edge on the trigger's, inside the viewport.
  #place(): void {
    const pop = this.#pop;
    if (this.#sheet) {
      for (const p of ["top", "left", "max-width", "max-height"]) pop.style.removeProperty(p);
      pop.classList.remove("up");
      return;
    }
    const r = this.#trigger.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    pop.style.maxWidth = `${Math.max(0, vw - 2 * edge)}px`;
    pop.style.removeProperty("max-height");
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
  }

  protected render(): void {
    this.#words();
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
    // Until someone picks or sets a value, the value attribute says where
    // the picker starts.
    if (!this.#dirty) this.#day = parseDay(this.getAttribute("value"));
    this.#sync();
  }
}
