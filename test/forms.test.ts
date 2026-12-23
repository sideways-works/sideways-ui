import { afterAll, beforeAll, describe, expect, it } from "vitest";

// happy-dom has no ElementInternals: a stand-in records the form value and
// the validity, and finds the form as a browser would.
class Internals {
  value: string | null = null;
  flags: Record<string, boolean> = {};
  message = "";
  constructor(private readonly host: HTMLElement) {}
  get form() {
    return this.host.closest("form");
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

await import("../src/index");

const tick = () => new Promise((r) => setTimeout(r));

const shadow = (el: Element) => {
  if (!el.shadowRoot) throw new Error(`${el.localName} has no shadow root`);
  return el.shadowRoot;
};

function mount<K extends keyof HTMLElementTagNameMap>(html: string, name: K) {
  document.body.innerHTML = html;
  const el = document.querySelector(name);
  if (!el) throw new Error(`no ${name}`);
  return el;
}

describe("piperun-switch", () => {
  const button = (el: Element) => shadow(el).querySelector("button") as HTMLButtonElement;

  it("is a switch named by its words, off until turned", async () => {
    const el = mount(
      `<piperun-switch hint="Runs on the host">Run natively</piperun-switch>`,
      "piperun-switch",
    );
    await tick();
    const b = button(el);
    expect(b.getAttribute("role")).toBe("switch");
    expect(b.getAttribute("aria-checked")).toBe("false");
    expect(el.checked).toBe(false);
    const hint = shadow(el).getElementById(b.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toBe("Runs on the host");
    // the hint is outside the button, so it isn't part of the switch's name
    expect(b.contains(hint)).toBe(false);
  });

  it("turns on a press, sending input then change; code turns it quietly", async () => {
    const el = mount(`<piperun-switch>Live</piperun-switch>`, "piperun-switch");
    await tick();
    const got: string[] = [];
    for (const type of ["input", "change"])
      el.addEventListener(type, () => got.push(`${type} ${el.checked}`));
    button(el).click();
    expect(got).toEqual(["input true", "change true"]);
    expect(button(el).getAttribute("aria-checked")).toBe("true");
    el.checked = false;
    el.toggle();
    expect(el.checked).toBe(true);
    expect(got).toHaveLength(2);
  });

  it("gives its form its value while on, and returns to where it started on reset", async () => {
    const el = mount(
      `<form><piperun-switch name="native" value="yes" checked>Native</piperun-switch></form>`,
      "piperun-switch",
    );
    await tick();
    const i = internals.get(el);
    expect(i?.value).toBe("yes");
    button(el).click();
    expect(i?.value).toBeNull();
    (el.closest("form") as HTMLFormElement).reset();
    el.formResetCallback();
    expect(el.checked).toBe(true);
    expect(i?.value).toBe("yes");
    expect(el.type).toBe("checkbox");
  });

  it("is missing a value while required and off", async () => {
    const el = mount(`<piperun-switch required>Agree</piperun-switch>`, "piperun-switch");
    await tick();
    expect(el.checkValidity()).toBe(false);
    expect(el.validity?.valueMissing).toBe(true);
    expect(button(el).getAttribute("aria-required")).toBe("true");
    el.checked = true;
    expect(el.checkValidity()).toBe(true);
  });

  it("can't be turned while disabled, by itself or by its form's fieldset", async () => {
    const el = mount(`<piperun-switch disabled>Locked</piperun-switch>`, "piperun-switch");
    await tick();
    expect(button(el).disabled).toBe(true);
    button(el).click();
    expect(el.checked).toBe(false);
    el.disabled = false;
    el.formDisabledCallback(true);
    expect(button(el).disabled).toBe(true);
    el.formDisabledCallback(false);
    expect(button(el).disabled).toBe(false);
  });

  it("takes its name, description and state from a piperun-field around it", async () => {
    const field = mount(
      `<piperun-field label="Live updates" hint="Every few seconds" required><piperun-switch></piperun-switch></piperun-field>`,
      "piperun-field",
    );
    await tick();
    const el = field.querySelector("piperun-switch") as HTMLElement;
    const b = button(el);
    expect(b.getAttribute("aria-label")).toBe("Live updates");
    expect(b.getAttribute("aria-description")).toBe("Every few seconds");
    expect(b.getAttribute("aria-required")).toBe("true");
  });

  it("takes a checked property set before it was defined", async () => {
    document.body.innerHTML = "";
    const el = document.createElement("piperun-switch");
    expect(el.checked).toBe(false);
    el.checked = true;
    document.body.append(el);
    await tick();
    expect(button(el).getAttribute("aria-checked")).toBe("true");
  });
});

describe("piperun-field's required mark", () => {
  it("marks the label with the app's word and the control as required", async () => {
    const el = mount(
      `<piperun-field label="Host" required required-label="(erforderlich)"><input></piperun-field>`,
      "piperun-field",
    );
    await tick();
    const mark = shadow(el).querySelector(".required") as HTMLElement;
    expect(mark.hidden).toBe(false);
    expect(mark.textContent).toBe("(erforderlich)");
    // the mark is in the label, which only the eye reads: the control carries the name
    expect(mark.closest("[aria-hidden=true]")).not.toBeNull();
    const input = el.querySelector("input") as HTMLInputElement;
    expect(input.getAttribute("aria-label")).toBe("Host");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(input.required).toBe(false);
    el.removeAttribute("required");
    expect(mark.hidden).toBe(true);
    expect(input.hasAttribute("aria-required")).toBe(false);
  });

  it("marks with a star unless given a word, and leaves the caller's aria-required alone", async () => {
    const el = mount(
      `<piperun-field label="Host"><input aria-required="true"></piperun-field>`,
      "piperun-field",
    );
    await tick();
    const mark = shadow(el).querySelector(".required") as HTMLElement;
    expect(mark.hidden).toBe(true);
    el.setAttribute("required", "");
    expect(mark.textContent).toBe("*");
    el.removeAttribute("required");
    expect(el.querySelector("input")?.getAttribute("aria-required")).toBe("true");
  });

  it("reaches a piperun-select's trigger", async () => {
    const el = mount(
      `<piperun-field label="Branch" required><piperun-select><option value="a">a</option></piperun-select></piperun-field>`,
      "piperun-field",
    );
    await tick();
    const select = el.querySelector("piperun-select") as HTMLElement;
    expect(shadow(select).querySelector("[role=combobox]")?.getAttribute("aria-required")).toBe(
      "true",
    );
  });
});

describe("piperun-fieldset", () => {
  it("groups its fields under the legend, described by its hint", async () => {
    const el = mount(
      `<piperun-fieldset legend="Where it runs" hint="Both are needed"><piperun-field label="Host"><input></piperun-field></piperun-fieldset>`,
      "piperun-fieldset",
    );
    await tick();
    const set = shadow(el).querySelector("fieldset") as HTMLFieldSetElement;
    expect(set.firstElementChild?.localName).toBe("legend");
    expect(set.querySelector("legend")?.textContent).toBe("Where it runs");
    const hint = shadow(el).getElementById(set.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toBe("Both are needed");
    el.removeAttribute("hint");
    expect(set.hasAttribute("aria-describedby")).toBe(false);
    // the fields stay the caller's, in the light DOM
    expect(el.querySelector("input")?.parentElement?.localName).toBe("piperun-field");
  });
});

describe("piperun-table's cards", () => {
  const table = (
    attrs: string,
    head = "<th>Name</th><th>Type</th><th>Default</th><th>What it does</th>",
  ) =>
    mount(
      `<piperun-table ${attrs}><table><thead><tr>${head}</tr></thead>
       <tbody><tr><td>host</td><td>string</td><td>""</td><td>Where it runs</td></tr></tbody></table></piperun-table>`,
      "piperun-table",
    );
  const folded = (el: Element) =>
    [...el.querySelectorAll("tbody td")].map((c) => c.hasAttribute("data-more"));

  it("shows every column on its cards with keys all, and no More", async () => {
    const el = table(`keys="all"`);
    await tick();
    expect(folded(el)).toEqual([false, false, false, false]);
    expect(el.querySelector("[data-fold]")).toBeNull();
  });

  it("takes its keys from header cells marked key when the attribute names none", async () => {
    const el = table("", "<th key>Name</th><th>Type</th><th>Default</th><th key>What it does</th>");
    await tick();
    expect(folded(el)).toEqual([false, true, true, false]);
    el.querySelector("thead th:nth-child(2)")?.setAttribute("key", "");
    await tick();
    expect(folded(el)).toEqual([false, false, true, false]);
  });

  it("keeps its keys attribute over the header's marks", async () => {
    const el = table(
      `keys="1 2"`,
      "<th>Name</th><th>Type</th><th>Default</th><th key>What it does</th>",
    );
    await tick();
    expect(folded(el)).toEqual([false, false, true, true]);
  });
});
