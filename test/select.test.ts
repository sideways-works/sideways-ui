import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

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

const { PiperunSelect } = await import("../src/index");
type Select = InstanceType<typeof PiperunSelect>;

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.style.overflow = "";
});

const option = (value: string) => {
  const o = document.createElement("option");
  o.value = value;
  o.textContent = value;
  return o;
};

const flush = () => new Promise((done) => setTimeout(done, 0));

const branches = `
  <option value="main" data-icon="branch" data-description="Default branch">main</option>
  <option value="develop">develop</option>
  <option value="locked" disabled>locked</option>
  <optgroup label="Tags">
    <option value="v1.0" data-icon="tag">v1.0</option>
    <option value="v2.0">v2.0</option>
  </optgroup>
  <optgroup label="Old" disabled>
    <option value="v0.1">v0.1</option>
  </optgroup>
`;

async function mount(attrs = "", options = branches): Promise<Select> {
  document.body.innerHTML = `<form><piperun-select name="ref" aria-label="Branch" ${attrs}>${options}</piperun-select></form>`;
  const el = document.querySelector("piperun-select") as Select;
  await flush();
  return el;
}

const root = (el: Element) => {
  if (!el.shadowRoot) throw new Error("no shadow root");
  return el.shadowRoot;
};
const trigger = (el: Select) => root(el).querySelector<HTMLElement>(".trigger") as HTMLElement;
const input = (el: Select) => root(el).querySelector<HTMLInputElement>("input") as HTMLInputElement;
const rows = (el: Select) => [...root(el).querySelectorAll<HTMLElement>("[role=option]")];
const active = (el: Select) => root(el).querySelector<HTMLElement>(".row.active");
const activeText = (el: Select) => active(el)?.querySelector(".label")?.textContent ?? null;
const shown = (el: Select) => root(el).querySelector(".pop")?.classList.contains("open") ?? false;

function key(target: HTMLElement, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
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

// tap presses and lets go on target at y, as a finger does.
function tap(target: HTMLElement, y: number): void {
  target.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true, composed: true, clientY: y }),
  );
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, clientY: y }));
}

function events(el: Select): string[] {
  const seen: string[] = [];
  el.addEventListener("input", () => seen.push(`input:${el.value}`));
  el.addEventListener("change", () => seen.push(`change:${el.value}`));
  return seen;
}

describe("piperun-select", () => {
  it("draws the caller's options and groups as a listbox", async () => {
    const el = await mount();
    const t = trigger(el);
    expect(t.getAttribute("role")).toBe("combobox");
    expect(t.getAttribute("aria-haspopup")).toBe("listbox");
    expect(t.getAttribute("aria-expanded")).toBe("false");
    expect(t.tabIndex).toBe(0);
    const list = root(el).getElementById(t.getAttribute("aria-controls") ?? "");
    expect(list?.getAttribute("role")).toBe("listbox");
    expect(rows(el).map((r) => r.querySelector(".label")?.textContent)).toEqual([
      "main",
      "develop",
      "locked",
      "v1.0",
      "v2.0",
      "v0.1",
    ]);
    const groups = root(el).querySelectorAll("[role=group]");
    expect(groups).toHaveLength(2);
    const g = groups[0] as HTMLElement;
    expect(root(el).getElementById(g.getAttribute("aria-labelledby") ?? "")?.textContent).toBe(
      "Tags",
    );
    const [main, , locked, , , old] = rows(el);
    expect(main?.querySelector("piperun-icon")?.getAttribute("name")).toBe("branch");
    const desc = root(el).getElementById(main?.getAttribute("aria-describedby") ?? "");
    expect(desc?.textContent).toBe("Default branch");
    expect(locked?.getAttribute("aria-disabled")).toBe("true");
    expect(old?.getAttribute("aria-disabled")).toBe("true");
    expect(main?.getAttribute("aria-selected")).toBe("true");
    expect(t.getAttribute("aria-label")).toBe("Branch");
    expect(t.textContent).toContain("main");
  });

  it("starts where a select does: the selected option, the value attribute or the first", async () => {
    let el = await mount();
    expect(el.value).toBe("main");
    el = await mount("", branches.replace('value="v2.0"', 'value="v2.0" selected'));
    expect(el.value).toBe("v2.0");
    el = await mount('value="develop"');
    expect(el.value).toBe("develop");
    el = await mount('placeholder="Pick a branch"');
    expect(el.value).toBe("");
    expect(trigger(el).querySelector(".placeholder")?.textContent).toBe("Pick a branch");
    el = await mount("", '<option disabled value="a">a</option><option value="b">b</option>');
    expect(el.value).toBe("b");
  });

  it("opens from the keyboard on the option that is selected, keeping the focus on the trigger", async () => {
    const el = await mount('value="develop"');
    const t = trigger(el);
    t.focus();
    key(t, "ArrowDown");
    expect(shown(el)).toBe(true);
    expect(t.getAttribute("aria-expanded")).toBe("true");
    expect(activeText(el)).toBe("develop");
    expect(t.getAttribute("aria-activedescendant")).toBe(active(el)?.id);
    expect(root(el).activeElement).toBe(t);
    for (const k of ["Enter", " ", "ArrowUp"]) {
      key(t, "Escape");
      expect(shown(el)).toBe(false);
      expect(t.hasAttribute("aria-activedescendant")).toBe(false);
      key(t, k);
      expect(shown(el)).toBe(true);
    }
    key(t, "Escape");
    key(t, "End");
    expect(activeText(el)).toBe("v2.0");
    key(t, "Escape");
    key(t, "Home");
    expect(activeText(el)).toBe("main");
  });

  it("moves over the options with the arrows, Home, End and the page keys, past disabled ones", async () => {
    const many = Array.from(
      { length: 30 },
      (_, i) => `<option${i === 12 ? " disabled" : ""}>o${i}</option>`,
    ).join("");
    const el = await mount("", many);
    const t = trigger(el);
    key(t, "ArrowDown");
    expect(activeText(el)).toBe("o0");
    key(t, "ArrowUp");
    expect(activeText(el)).toBe("o0");
    key(t, "ArrowDown");
    expect(activeText(el)).toBe("o1");
    key(t, "PageDown");
    // Ten on, not counting the disabled o12.
    expect(activeText(el)).toBe("o11");
    key(t, "ArrowDown");
    expect(activeText(el)).toBe("o13");
    key(t, "PageUp");
    expect(activeText(el)).toBe("o2");
    key(t, "PageUp");
    expect(activeText(el)).toBe("o0");
    key(t, "End");
    expect(activeText(el)).toBe("o29");
    key(t, "ArrowDown");
    expect(activeText(el)).toBe("o29");
    key(t, "Home");
    expect(activeText(el)).toBe("o0");
  });

  it("skips disabled options and groups", async () => {
    const el = await mount();
    const t = trigger(el);
    key(t, "ArrowDown");
    key(t, "ArrowDown");
    expect(activeText(el)).toBe("develop");
    key(t, "ArrowDown");
    expect(activeText(el)).toBe("v1.0");
    key(t, "End");
    expect(activeText(el)).toBe("v2.0");
  });

  it("picks with Enter, Space and Alt+ArrowUp, sending input then change", async () => {
    const el = await mount();
    const seen = events(el);
    const t = trigger(el);
    key(t, "ArrowDown");
    key(t, "ArrowDown");
    const enter = key(t, "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(el.value).toBe("develop");
    expect(shown(el)).toBe(false);
    expect(seen).toEqual(["input:develop", "change:develop"]);
    key(t, "ArrowDown");
    key(t, "ArrowDown");
    key(t, " ");
    expect(el.value).toBe("v1.0");
    key(t, "ArrowDown");
    key(t, "ArrowDown");
    key(t, "ArrowUp", { altKey: true });
    expect(el.value).toBe("v2.0");
    // The same option again changes nothing and says nothing.
    key(t, "ArrowDown");
    key(t, "Enter");
    expect(seen).toHaveLength(6);
  });

  it("closes with Escape without a change, keeping Escape from the page only while open", async () => {
    const el = await mount();
    const seen = events(el);
    const outside = vi.fn();
    document.body.addEventListener("keydown", outside);
    const t = trigger(el);
    key(t, "ArrowDown");
    key(t, "ArrowDown");
    const esc = key(t, "Escape");
    expect(esc.defaultPrevented).toBe(true);
    expect(shown(el)).toBe(false);
    expect(el.value).toBe("main");
    expect(seen).toEqual([]);
    // Closed, Escape is the page's, to close a dialog around it say.
    expect(outside).not.toHaveBeenCalled();
    key(t, "Escape");
    expect(outside).toHaveBeenCalledOnce();
    document.body.removeEventListener("keydown", outside);
  });

  it("takes the active option on Tab and lets the focus move on", async () => {
    const el = await mount();
    const seen = events(el);
    const t = trigger(el);
    key(t, "ArrowDown");
    key(t, "ArrowDown");
    const tab = key(t, "Tab");
    expect(tab.defaultPrevented).toBe(false);
    expect(el.value).toBe("develop");
    expect(shown(el)).toBe(false);
    expect(seen).toEqual(["input:develop", "change:develop"]);
  });

  it("finds options by their first letters, and the same letter again goes on", async () => {
    const el = await mount(
      "",
      ["Alpha", "Beta", "Bravo", "Brick", "Charlie", "Ölberg"]
        .map((n) => `<option>${n}</option>`)
        .join(""),
    );
    const t = trigger(el);
    key(t, "b");
    expect(shown(el)).toBe(true);
    expect(activeText(el)).toBe("Beta");
    key(t, "b");
    expect(activeText(el)).toBe("Bravo");
    key(t, "b");
    expect(activeText(el)).toBe("Brick");
    key(t, "b");
    expect(activeText(el)).toBe("Beta");
    await new Promise((done) => setTimeout(done, 550));
    key(t, "b");
    key(t, "r");
    key(t, "i");
    expect(activeText(el)).toBe("Brick");
    await new Promise((done) => setTimeout(done, 550));
    key(t, "C");
    expect(activeText(el)).toBe("Charlie");
    await new Promise((done) => setTimeout(done, 550));
    key(t, "ö");
    expect(activeText(el)).toBe("Ölberg");
  });

  it("types a space into a typeahead under way instead of picking", async () => {
    const el = await mount(
      "",
      ["New York", "Newark", "New Delhi"].map((n) => `<option>${n}</option>`).join(""),
    );
    const t = trigger(el);
    key(t, "ArrowDown");
    for (const c of "new") key(t, c);
    expect(activeText(el)).toBe("Newark");
    key(t, " ");
    expect(shown(el)).toBe(true);
    key(t, "d");
    expect(activeText(el)).toBe("New Delhi");
  });

  it("picks with the pointer, not a disabled option, and closes on a press outside", async () => {
    const el = await mount();
    const seen = events(el);
    trigger(el).click();
    expect(shown(el)).toBe(true);
    rows(el)[2]?.click();
    expect(shown(el)).toBe(true);
    expect(el.value).toBe("main");
    rows(el)[3]?.click();
    expect(el.value).toBe("v1.0");
    expect(shown(el)).toBe(false);
    expect(seen).toEqual(["input:v1.0", "change:v1.0"]);
    trigger(el).click();
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(shown(el)).toBe(false);
    trigger(el).click();
    trigger(el).click();
    expect(shown(el)).toBe(false);
  });

  it("sends no events when the value is set from code", async () => {
    const el = await mount();
    const seen = events(el);
    el.value = "v2.0";
    expect(el.value).toBe("v2.0");
    expect(el.selectedIndex).toBe(4);
    el.selectedIndex = 1;
    expect(el.value).toBe("develop");
    expect(seen).toEqual([]);
    el.value = "nothing";
    expect(el.value).toBe("");
  });

  it("holds a value asked for before its option arrives", async () => {
    const el = await mount("", "");
    el.value = "feature/x";
    expect(el.value).toBe("");
    el.append(option("main"), option("feature/x"));
    await flush();
    expect(el.value).toBe("feature/x");
    expect(trigger(el).textContent).toContain("feature/x");
  });

  it("follows options that change, keeping the selection", async () => {
    const el = await mount();
    el.value = "develop";
    el.querySelector('option[value="main"]')?.remove();
    const added = option("release");
    added.dataset.description = "Cut on Fridays";
    el.append(added);
    await flush();
    expect(el.value).toBe("develop");
    expect(rows(el).map((r) => r.querySelector(".label")?.textContent)).toContain("release");
    const opt = el.querySelector('option[value="develop"]') as HTMLOptionElement;
    opt.textContent = "develop (renamed)";
    await flush();
    expect(trigger(el).textContent).toContain("develop (renamed)");
  });

  it("keeps the value it shows when that option is replaced by a new list", async () => {
    const el = await mount("", '<option value="feature/x">feature/x</option>');
    expect(el.value).toBe("feature/x");
    el.replaceChildren(option("main"), option("feature/x"));
    await flush();
    expect(el.value).toBe("feature/x");
    expect(trigger(el).textContent).toContain("feature/x");
  });

  it("holds a value set from code while its option is gone, and shows it again when it is back", async () => {
    const el = await mount();
    el.value = "develop";
    el.replaceChildren(option("main"));
    await flush();
    expect(el.value).toBe("");
    el.replaceChildren(option("main"), option("develop"));
    await flush();
    expect(el.value).toBe("develop");
  });

  it("reads the new options at once after they change", async () => {
    const el = await mount("", '<option value="a">a</option><option value="b">b</option>');
    el.value = "b";
    el.replaceChildren(option("c"), option("b"));
    expect(el.value).toBe("b");
    expect(el.selectedIndex).toBe(1);
    expect(el.selectedOptions[0]?.isConnected).toBe(true);
  });

  it("fills its trigger with a state's colour by tone", async () => {
    const el = await mount('look="button" tone="done"');
    const rules = [...root(el).adoptedStyleSheets]
      .flatMap((sheet) => [...sheet.cssRules].map((r) => r.cssText))
      .join("\n");
    for (const tone of ["doing", "done", "pull-open", "pull-merged", "pull-closed"]) {
      expect(rules).toContain(`:host([tone="${tone}"])`);
    }
    expect(rules).toContain(":host([tone]) .trigger:hover");
  });

  it("gives its form its value, and returns to its start on reset", async () => {
    const el = await mount('value="develop"');
    const i = internals.get(el);
    expect(i?.value).toBe("develop");
    expect(el.form).toBe(document.querySelector("form"));
    key(trigger(el), "End");
    key(trigger(el), "Enter");
    expect(i?.value).toBe("v2.0");
    el.formResetCallback();
    expect(el.value).toBe("develop");
    expect(i?.value).toBe("develop");
  });

  it("is missing a value while required and empty, in the caller's words when given", async () => {
    const el = await mount('required placeholder="Pick one" required-message="Pick a branch."');
    const i = internals.get(el);
    expect(i?.flags.valueMissing).toBe(true);
    expect(el.validationMessage).toBe("Pick a branch.");
    expect(el.checkValidity()).toBe(false);
    expect(trigger(el).getAttribute("aria-required")).toBe("true");
    el.value = "main";
    expect(el.checkValidity()).toBe(true);
    el.setCustomValidity("Taken");
    expect(i?.flags.customError).toBe(true);
    el.setCustomValidity("");
    expect(el.checkValidity()).toBe(true);
    el.formResetCallback();
    expect(el.checkValidity()).toBe(false);
  });

  it("is out of reach while disabled, by itself or by its fieldset", async () => {
    const el = await mount("disabled");
    const t = trigger(el);
    expect(t.getAttribute("aria-disabled")).toBe("true");
    expect(t.hasAttribute("tabindex")).toBe(false);
    key(t, "ArrowDown");
    t.click();
    expect(shown(el)).toBe(false);
    el.disabled = false;
    expect(t.tabIndex).toBe(0);
    key(t, "ArrowDown");
    expect(shown(el)).toBe(true);
    el.formDisabledCallback(true);
    expect(shown(el)).toBe(false);
    expect(t.getAttribute("aria-disabled")).toBe("true");
  });

  it("is named by its label, and by a piperun-field around it", async () => {
    document.body.innerHTML = `<label for="lang">Language</label><piperun-select id="lang"><option>en</option></piperun-select>`;
    await flush();
    const el = document.querySelector("piperun-select") as Select;
    expect(trigger(el).getAttribute("aria-label")).toBe("Language");
    document.body.innerHTML = `<piperun-field label="Visibility" hint="Who can see it" error="Choose one"><piperun-select><option>Public</option></piperun-select></piperun-field>`;
    await flush();
    const inField = document.querySelector("piperun-select") as Select;
    const t = trigger(inField);
    expect(t.getAttribute("aria-label")).toBe("Visibility");
    expect(t.getAttribute("aria-description")).toBe("Choose one. Who can see it");
    expect(t.getAttribute("aria-invalid")).toBe("true");
  });

  it("is named by a label around it without its options' words", async () => {
    document.body.innerHTML = `<label>Base <piperun-select><option>main</option><option>develop</option></piperun-select> branch</label>`;
    await flush();
    const el = document.querySelector("piperun-select") as Select;
    expect(trigger(el).getAttribute("aria-label")).toBe("Base branch");
    trigger(el).click();
    expect(root(el).querySelector(".head")?.textContent).toBe("Base branch");
  });

  it("carries each option's language and direction, and mono for code", async () => {
    const el = await mount(
      "mono",
      `<option value="he" lang="he" dir="rtl">עברית</option><option value="ja" lang="ja">日本語</option>`,
    );
    const [he, ja] = rows(el);
    expect(he?.getAttribute("lang")).toBe("he");
    expect(he?.querySelector(".label bdi")?.getAttribute("dir")).toBe("rtl");
    expect(ja?.getAttribute("lang")).toBe("ja");
    expect(he?.querySelector(".label")?.classList.contains("mono")).toBe(true);
    const text = trigger(el).querySelector(".text");
    expect(text?.getAttribute("lang")).toBe("he");
    expect(text?.classList.contains("mono")).toBe(true);
  });

  it("gives each description the direction of its own words", async () => {
    const el = await mount(
      "",
      `<option value="a" data-description="ענף ברירת המחדל">a</option><option value="b">b</option>`,
    );
    const [a, b] = rows(el);
    expect(a?.querySelector(".desc")?.getAttribute("dir")).toBe("auto");
    expect(b?.querySelector(".desc")).toBeNull();
  });

  it("opens as a sheet from the bottom on a narrow screen, holding the page still", async () => {
    const el = await mount('breakpoint="4000"');
    trigger(el).click();
    const pop = root(el).querySelector(".pop");
    expect(pop?.classList.contains("sheet")).toBe(true);
    expect(root(el).querySelector(".head .title")?.textContent).toBe("Branch");
    expect(document.documentElement.style.overflow).toBe("hidden");
    // A tap on the shade closes it.
    tap(pop as HTMLElement, 100);
    expect(shown(el)).toBe(false);
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("closes its sheet only for a tap that starts and ends on the shade", async () => {
    const el = await mount('breakpoint="4000"');
    trigger(el).click();
    const pop = root(el).querySelector(".pop") as HTMLElement;
    const panel = root(el).querySelector(".panel") as HTMLElement;
    panel.getBoundingClientRect = () => new DOMRect(0, 400, 390, 400);
    // A press in the sheet, let go on the shade, as a selection dragged out.
    panel.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, composed: true, clientY: 500 }),
    );
    pop.dispatchEvent(new MouseEvent("click", { bubbles: true, clientY: 100 }));
    expect(shown(el)).toBe(true);
    tap(pop, 100);
    expect(shown(el)).toBe(false);
  });

  it("closes its sheet with a named close button, keeping the focus on the trigger", async () => {
    const el = await mount('breakpoint="4000" close-label="Schließen"');
    trigger(el).focus();
    trigger(el).click();
    const close = root(el).querySelector<HTMLButtonElement>(".head .close") as HTMLButtonElement;
    expect(close.getAttribute("aria-label")).toBe("Schließen");
    expect(close.tabIndex).toBe(-1);
    close.click();
    expect(shown(el)).toBe(false);
    expect(root(el).activeElement).toBe(trigger(el));
  });

  it("closes its sheet when its handle is dragged down past a quarter, not short of it", async () => {
    const el = await mount('breakpoint="4000"');
    trigger(el).click();
    const handle = root(el).querySelector(".handle") as HTMLElement;
    const panel = root(el).querySelector(".panel") as HTMLElement;
    panel.getBoundingClientRect = () => new DOMRect(0, 400, 390, 400);
    // held still a moment before letting go, so it isn't a flick
    const drag = async (to: number) => {
      const at = { bubbles: true, composed: true };
      handle.dispatchEvent(new PointerEvent("pointerdown", { ...at, clientY: 400, button: 0 }));
      handle.dispatchEvent(new PointerEvent("pointermove", { ...at, clientY: to }));
      expect(panel.style.getPropertyValue("--sheet-drag")).toBe(`${to - 400}px`);
      await new Promise((r) => setTimeout(r, 120));
      handle.dispatchEvent(new PointerEvent("pointerup", { ...at, clientY: to }));
    };
    await drag(480);
    expect(shown(el)).toBe(true);
    expect(panel.style.getPropertyValue("--sheet-drag")).toBe("");
    await drag(520);
    await new Promise((r) => setTimeout(r, 200));
    expect(shown(el)).toBe(false);
  });

  it("opens anchored to the trigger on a wide screen", async () => {
    const el = await mount();
    trigger(el).click();
    const pop = root(el).querySelector<HTMLElement>(".pop");
    expect(pop?.classList.contains("sheet")).toBe(false);
    expect(pop?.getAttribute("popover")).toBe("manual");
    expect(pop?.style.top).not.toBe("");
    expect(document.documentElement.style.overflow).toBe("");
  });
});

describe("a searchable piperun-select", () => {
  const filter = (el: Select, text: string) => {
    const i = input(el);
    i.value = text;
    i.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  };

  it("moves the focus to its filter, which owns the active option", async () => {
    const el = await mount('searchable filter-label="Filter branches" empty-label="No branch"');
    trigger(el).focus();
    key(trigger(el), "ArrowDown");
    const i = input(el);
    expect(root(el).activeElement).toBe(i);
    expect(i.getAttribute("role")).toBe("combobox");
    expect(i.getAttribute("aria-autocomplete")).toBe("list");
    expect(i.getAttribute("aria-label")).toBe("Filter branches");
    expect(i.getAttribute("aria-activedescendant")).toBe(active(el)?.id);
    expect(trigger(el).hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("filters by label and description, hides empty groups, and says when nothing matches", async () => {
    const el = await mount('searchable empty-label="No branch"');
    const seen = events(el);
    key(trigger(el), "ArrowDown");
    filter(el, "V2");
    const visible = rows(el).filter((r) => !r.hidden);
    expect(visible.map((r) => r.querySelector(".label")?.textContent)).toEqual(["v2.0"]);
    const groups = [...root(el).querySelectorAll<HTMLElement>("[role=group]")];
    expect(groups.map((g) => g.hidden)).toEqual([false, true]);
    expect(activeText(el)).toBe("v2.0");
    filter(el, "default");
    expect(activeText(el)).toBe("main");
    filter(el, "zzz");
    const none = root(el).querySelector<HTMLElement>(".none");
    expect(none?.hidden).toBe(false);
    expect(none?.textContent).toBe("No branch");
    filter(el, "dev");
    key(input(el), "Enter");
    expect(el.value).toBe("develop");
    // The filter's own input events stay inside.
    expect(seen).toEqual(["input:develop", "change:develop"]);
    expect(root(el).activeElement).toBe(trigger(el));
  });

  it("opens with the first letter typed on the trigger already in the filter", async () => {
    const el = await mount("searchable");
    key(trigger(el), "1");
    expect(shown(el)).toBe(true);
    expect(input(el).value).toBe("1");
    expect(activeText(el)).toBe("v1.0");
  });

  it("leaves Home, End and Space to the filter's text, and Escape goes back to the trigger", async () => {
    const el = await mount("searchable");
    key(trigger(el), "ArrowDown");
    expect(key(input(el), "Home").defaultPrevented).toBe(false);
    expect(key(input(el), " ").defaultPrevented).toBe(false);
    key(input(el), "ArrowDown");
    expect(activeText(el)).toBe("develop");
    key(input(el), "Escape");
    expect(shown(el)).toBe(false);
    expect(el.value).toBe("main");
    expect(root(el).activeElement).toBe(trigger(el));
  });
});
