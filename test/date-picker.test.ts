import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

// happy-dom has no ElementInternals: a stand-in records the form value and
// the validity, and finds the form and the labels as a browser would.
class Internals {
  value: string | null = null;
  flags: Record<string, boolean> = {};
  message = "";
  constructor(private readonly host: HTMLElement) {}
  get form() {
    return this.host.closest("form");
  }
  get labels() {
    const id = this.host.id;
    return [...document.querySelectorAll("label")].filter(
      (l) => (id && l.htmlFor === id) || l.contains(this.host),
    );
  }
  setFormValue(v: string | null) {
    this.value = v;
  }
  setValidity(flags: Record<string, boolean> = {}, message = "") {
    if (Object.values(flags).some(Boolean) && !message) throw new TypeError("empty message");
    this.flags = flags;
    this.message = message;
  }
  get validity() {
    return { ...this.flags, valid: !Object.values(this.flags).some(Boolean) } as ValidityState;
  }
  get validationMessage() {
    return this.message;
  }
  get willValidate() {
    return true;
  }
  checkValidity() {
    return this.validity.valid;
  }
  reportValidity() {
    return this.validity.valid;
  }
}
const internals = new WeakMap<HTMLElement, Internals>();

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "attachInternals", {
    value(this: HTMLElement) {
      const i = new Internals(this);
      internals.set(this, i);
      return i;
    },
    configurable: true,
  });
});
afterAll(() => {
  delete (HTMLElement.prototype as { attachInternals?: unknown }).attachInternals;
});

const { PiperunDatePicker } = await import("../src/index");
const { firstDayOf, formatDay, parseDay } = await import("../src/date-picker");
type Picker = InstanceType<typeof PiperunDatePicker>;

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.lang = "";
  document.documentElement.dir = "";
  document.documentElement.style.overflow = "";
});

const flush = () => new Promise((done) => setTimeout(done, 0));

async function mount(attrs = "", lang = "en-US"): Promise<Picker> {
  document.documentElement.lang = lang;
  document.body.innerHTML = `<form><piperun-date-picker name="due" aria-label="Due date" ${attrs}></piperun-date-picker></form>`;
  const el = document.querySelector("piperun-date-picker") as Picker;
  await flush();
  return el;
}

const root = (el: Element) => {
  if (!el.shadowRoot) throw new Error("no shadow root");
  return el.shadowRoot;
};
const trigger = (el: Picker) => root(el).querySelector<HTMLElement>(".trigger") as HTMLElement;
const shown = (el: Picker) => root(el).querySelector(".pop")?.classList.contains("open") ?? false;
const month = (el: Picker) => root(el).querySelector(".month")?.textContent;
const focused = (el: Picker) => root(el).activeElement?.getAttribute("aria-label") ?? null;
const cell = (el: Picker, n: number) =>
  [...root(el).querySelectorAll<HTMLElement>("td.day")].find((c) => c.textContent === String(n));
const button = (el: Picker, cls: string) =>
  root(el).querySelector<HTMLButtonElement>(`.${cls}`) as HTMLButtonElement;

function key(target: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(e);
  return e;
}
const press = (el: Picker, name: string, init: KeyboardEventInit = {}) =>
  key(root(el).activeElement as Element, name, init);

describe("dates", () => {
  it("reads and writes YYYY-MM-DD as a date input does", () => {
    for (const s of ["2026-12-21", "2024-02-29", "0001-01-01", "9999-12-31", "1969-12-31"]) {
      expect(formatDay(parseDay(s) as number)).toBe(s);
    }
    for (const s of ["2026-02-29", "2026-13-01", "2026-00-10", "2026-1-1", "21.12.2026", "", "x"]) {
      expect(parseDay(s)).toBeNull();
    }
  });

  it("starts the week on the language's first day", () => {
    expect(firstDayOf("en-US")).toBe(0);
    expect(firstDayOf("he")).toBe(0);
    expect(firstDayOf("ja")).toBe(0);
    expect(firstDayOf("ko")).toBe(0);
    expect(firstDayOf("pt")).toBe(0);
    for (const l of ["de", "es", "fr", "it", "pl", "ru", "zh", "en-GB", "pt-PT"]) {
      expect(firstDayOf(l), l).toBe(l === "pt-PT" ? 0 : 1);
    }
    expect(firstDayOf("ar-EG")).toBe(6);
    expect(firstDayOf("de-u-fw-sun")).toBe(0);
    expect(firstDayOf("not a locale")).toBe(1);
  });
});

describe("piperun-date-picker", () => {
  it("shows its value in the page's language and gives it to the form", async () => {
    const el = await mount('value="2026-12-21"');
    expect(el.value).toBe("2026-12-21");
    expect(trigger(el).textContent).toBe("Dec 21, 2026");
    expect(internals.get(el)?.value).toBe("2026-12-21");
    expect(el.valueAsDate?.toISOString()).toBe("2026-12-21T00:00:00.000Z");
    const de = await mount('value="2026-12-21"', "de");
    expect(trigger(de).textContent).toBe("21.12.2026");
  });

  it("shows the date again when the page's language changes", async () => {
    const el = await mount('value="2026-03-05"');
    document.documentElement.lang = "fr";
    await flush();
    expect(trigger(el).textContent).toBe("5 mars 2026");
  });

  it("turns anything but a date into no value, and shows the placeholder", async () => {
    const el = await mount('placeholder="No due date"');
    expect(trigger(el).textContent).toBe("No due date");
    el.value = "2026-12-21";
    expect(el.value).toBe("2026-12-21");
    el.value = "21/12/2026";
    expect(el.value).toBe("");
    expect(internals.get(el)?.value).toBeNull();
    el.valueAsDate = new Date(Date.UTC(2027, 0, 2));
    expect(el.value).toBe("2027-01-02");
  });

  it("is invalid when required and empty, or outside min and max", async () => {
    const el = await mount('required min="2026-12-01" max="2026-12-31"');
    expect(el.validity?.valueMissing).toBe(true);
    expect(el.validationMessage).not.toBe("");
    el.value = "2026-11-30";
    expect(el.validity?.rangeUnderflow).toBe(true);
    el.labels = { tooEarly: "Pick {date} or later", tooLate: "Pick {date} or earlier" };
    expect(el.validationMessage).toBe("Pick December 1, 2026 or later");
    el.value = "2027-01-01";
    expect(el.validity?.rangeOverflow).toBe(true);
    expect(el.validationMessage).toBe("Pick December 31, 2026 or earlier");
    el.value = "2026-12-15";
    expect(el.validity?.valid).toBe(true);
    el.setCustomValidity("Taken");
    expect(el.validity?.customError).toBe(true);
  });

  it("opens on the value's month with the focus on its day", async () => {
    const el = await mount('value="2026-03-31"');
    trigger(el).click();
    expect(shown(el)).toBe(true);
    expect(trigger(el).getAttribute("aria-expanded")).toBe("true");
    expect(month(el)).toBe("March 2026");
    expect(focused(el)).toBe("Tuesday, March 31, 2026");
    expect(cell(el, 31)?.getAttribute("aria-selected")).toBe("true");
    expect(root(el).querySelector("[role=dialog]")?.getAttribute("aria-label")).toBe("Due date");
    const heads = [...root(el).querySelectorAll("th")].map((t) => t.getAttribute("abbr"));
    expect(heads[0]).toBe("Sunday");
    // March 2026 starts on a Sunday: no blank before the 1st
    expect(root(el).querySelector("tbody td")?.textContent).toBe("1");
  });

  it("starts the weeks on Monday in German, and where first-day says", async () => {
    const el = await mount('value="2026-03-31"', "de");
    trigger(el).click();
    expect(root(el).querySelector("th")?.getAttribute("abbr")).toBe("Montag");
    const blanks = [...root(el).querySelectorAll("tbody tr:first-child td")].filter(
      (c) => !c.textContent,
    );
    expect(blanks).toHaveLength(6);
    el.close();
    el.setAttribute("first-day", "6");
    trigger(el).click();
    expect(root(el).querySelector("th")?.getAttribute("abbr")).toBe("Samstag");
  });

  it("moves through the days, months and years with the keys", async () => {
    const el = await mount('value="2026-01-31"');
    trigger(el).click();
    press(el, "ArrowRight");
    expect(focused(el)).toBe("Sunday, February 1, 2026");
    expect(month(el)).toBe("February 2026");
    press(el, "ArrowLeft");
    press(el, "PageDown");
    expect(focused(el)).toBe("Saturday, February 28, 2026");
    press(el, "PageDown", { shiftKey: true });
    expect(focused(el)).toBe("Sunday, February 28, 2027");
    press(el, "PageUp", { shiftKey: true });
    press(el, "ArrowUp");
    expect(focused(el)).toBe("Saturday, February 21, 2026");
    press(el, "ArrowDown");
    press(el, "Home");
    expect(focused(el)).toBe("Sunday, February 22, 2026");
    press(el, "End");
    expect(focused(el)).toBe("Saturday, February 28, 2026");
  });

  it("goes the other way with the side arrows in right to left text", async () => {
    document.documentElement.dir = "rtl";
    const el = await mount('value="2026-12-21" style="direction: rtl"', "he");
    trigger(el).click();
    press(el, "ArrowLeft");
    expect(root(el).activeElement?.textContent).toBe("22");
    press(el, "ArrowRight");
    press(el, "ArrowRight");
    expect(root(el).activeElement?.textContent).toBe("20");
  });

  it("picks with Enter, sends input and change, and puts the focus back", async () => {
    const el = await mount('value="2026-12-21"');
    const seen: string[] = [];
    for (const t of ["input", "change"])
      el.addEventListener(t, () => seen.push(`${t} ${el.value}`));
    trigger(el).focus();
    key(trigger(el), "Enter");
    expect(shown(el)).toBe(true);
    press(el, "ArrowRight");
    press(el, "Enter");
    expect(shown(el)).toBe(false);
    expect(seen).toEqual(["input 2026-12-22", "change 2026-12-22"]);
    expect(root(el).activeElement).toBe(trigger(el));
    expect(internals.get(el)?.value).toBe("2026-12-22");
  });

  it("closes on Escape without a change", async () => {
    const el = await mount('value="2026-12-21"');
    let changes = 0;
    el.addEventListener("change", () => changes++);
    trigger(el).focus();
    key(trigger(el), "ArrowDown");
    press(el, "ArrowRight");
    press(el, "Escape");
    expect(shown(el)).toBe(false);
    expect(el.value).toBe("2026-12-21");
    expect(changes).toBe(0);
    expect(root(el).activeElement).toBe(trigger(el));
  });

  it("keeps the days outside min and max from being picked or reached", async () => {
    const el = await mount('value="2026-03-31" min="2026-03-29" max="2026-04-03"');
    trigger(el).click();
    expect(cell(el, 28)?.getAttribute("aria-disabled")).toBe("true");
    expect(button(el, "prev").disabled).toBe(true);
    expect(button(el, "next").disabled).toBe(false);
    cell(el, 28)?.click();
    expect(shown(el)).toBe(true);
    expect(el.value).toBe("2026-03-31");
    press(el, "ArrowUp");
    expect(focused(el)).toBe("Sunday, March 29, 2026");
    press(el, "PageDown");
    expect(focused(el)).toBe("Friday, April 3, 2026");
    expect(button(el, "next").disabled).toBe(true);
    cell(el, 2)?.click();
    expect(el.value).toBe("2026-04-02");
  });

  it("opens on today, or the nearest day it allows, without a value", async () => {
    const el = await mount('min="2999-01-10"');
    trigger(el).click();
    expect(focused(el)).toBe("Thursday, January 10, 2999");
    expect(button(el, "today").disabled).toBe(true);
  });

  it("clears with Clear unless required, and keeps Tab inside", async () => {
    const el = await mount('value="2026-12-21"');
    trigger(el).click();
    const clear = button(el, "clear");
    expect(clear.hidden).toBe(false);
    // Tab from the day goes to Today, then Clear, then round to the month buttons
    press(el, "Tab");
    expect(root(el).activeElement).toBe(button(el, "today"));
    press(el, "Tab");
    expect(root(el).activeElement).toBe(clear);
    press(el, "Tab");
    expect(root(el).activeElement).toBe(button(el, "prev"));
    press(el, "Tab", { shiftKey: true });
    expect(root(el).activeElement).toBe(clear);
    clear.click();
    expect(el.value).toBe("");
    expect(shown(el)).toBe(false);
    const req = await mount('value="2026-12-21" required');
    trigger(req).click();
    expect(button(req, "clear").hidden).toBe(true);
  });

  it("says the host's words", async () => {
    const el = await mount('value="2026-12-21"', "de");
    el.labels = { previous: "Vorheriger Monat", next: "Nächster Monat", today: "Heute" };
    trigger(el).click();
    expect(button(el, "prev").getAttribute("aria-label")).toBe("Vorheriger Monat");
    expect(button(el, "next").getAttribute("aria-label")).toBe("Nächster Monat");
    expect(button(el, "today").textContent).toBe("Heute");
    expect(button(el, "clear").textContent).toBe("Clear");
    expect(month(el)).toBe("Dezember 2026");
  });

  it("returns to its value attribute on a form reset, and stays shut while disabled", async () => {
    const el = await mount('value="2026-12-21"');
    el.value = "2027-01-01";
    el.closest("form")?.reset();
    el.formResetCallback();
    expect(el.value).toBe("2026-12-21");
    el.disabled = true;
    trigger(el).click();
    expect(shown(el)).toBe(false);
    expect(trigger(el).getAttribute("aria-disabled")).toBe("true");
  });

  it("is named by its label and gives the field its words", async () => {
    document.documentElement.lang = "en-US";
    document.body.innerHTML = `<piperun-field label="Due" hint="When it is due" error="Too late"><piperun-date-picker></piperun-date-picker></piperun-field>`;
    const el = document.querySelector("piperun-date-picker") as Picker;
    await flush();
    expect(trigger(el).getAttribute("aria-label")).toBe("Due");
    expect(trigger(el).getAttribute("aria-invalid")).toBe("true");
    expect(trigger(el).getAttribute("aria-description")).toBe("Too late. When it is due");
  });
});
