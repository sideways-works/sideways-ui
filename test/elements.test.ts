import { afterEach, describe, expect, it, vi } from "vitest";
import { upgrade } from "../src/base";
import {
  define,
  elements,
  fileIcon,
  iconAliases,
  iconNames,
  type PiperunMenuSheet,
  type PiperunMenuToggle,
  PiperunTable,
  tokens,
} from "../src/index";
import { deepActive } from "../src/sheet";

const shadow = (el: Element) => {
  if (!el.shadowRoot) throw new Error(`${el.localName} has no shadow root`);
  return el.shadowRoot;
};

function mount<K extends keyof HTMLElementTagNameMap>(
  html: string,
  name: K,
): HTMLElementTagNameMap[K] {
  document.body.innerHTML = html;
  const el = document.querySelector(name);
  if (!el) throw new Error(`no ${name}`);
  return el;
}

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.dir = "";
});

describe("the package", () => {
  it("defines every element once, and a second load is harmless", () => {
    for (const name of Object.keys(elements)) expect(customElements.get(name)).toBeDefined();
    expect(() => define("piperun-table", class extends PiperunTable {})).not.toThrow();
    expect(customElements.get("piperun-table")).toBe(PiperunTable);
  });

  it("names every token tokens.css defines", () => {
    expect(tokens).toEqual(expect.arrayContaining(["--bg", "--fg", "--type-sans", "--space-4"]));
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it("brings no words of its own: every one comes from the caller", () => {
    for (const name of Object.keys(elements)) {
      const el = document.createElement(name);
      document.body.append(el);
      const text = [...shadow(el).querySelectorAll(":not(style)")]
        .flatMap((n) => [...n.childNodes])
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent?.trim())
        .join("");
      expect(text, name).toBe("");
    }
  });
});

describe("piperun-status", () => {
  it("shows a state as colour, glyph and the caller's word", () => {
    const el = mount(`<piperun-status status="failing">Failing</piperun-status>`, "piperun-status");
    expect(el.getAttribute("look")).toBe("failing");
    expect(shadow(el).querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(shadow(el).querySelector("slot")).not.toBeNull();
    el.status = "passed";
    expect(el.getAttribute("look")).toBe("pass");
  });

  it("shows open as its own neutral look, apart from asks and waiting", () => {
    const el = mount(`<piperun-status status="open">Open</piperun-status>`, "piperun-status");
    expect(el.getAttribute("look")).toBe("open");
    expect(shadow(el).querySelector("svg")).not.toBeNull();
    expect(el.getAttribute("look")).not.toBe(
      mount(`<piperun-status status="asks">?</piperun-status>`, "piperun-status").getAttribute(
        "look",
      ),
    );
  });

  it("shows a state it doesn't know as waiting", () => {
    const el = mount(`<piperun-status status="mystery">?</piperun-status>`, "piperun-status");
    expect(el.getAttribute("look")).toBe("wait");
  });

  it("names a box for readers", () => {
    const el = mount(
      `<piperun-status shape="box" status="passed" label="build: passed"></piperun-status>`,
      "piperun-status",
    );
    expect(el.getAttribute("role")).toBe("img");
    expect(el.getAttribute("aria-label")).toBe("build: passed");
    expect(shadow(el).querySelector("slot")).toBeNull();
  });
});

describe("piperun-icon", () => {
  it("draws a decorative glyph at its size", () => {
    const el = mount(`<piperun-icon name="lock" size="20"></piperun-icon>`, "piperun-icon");
    const svg = shadow(el).querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("20");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    el.setAttribute("name", "nope");
    expect(shadow(el).querySelector("svg")).toBeNull();
  });
});

describe("piperun-spark", () => {
  it("draws values from an attribute or a property, with a limit line", () => {
    const el = mount(
      `<piperun-spark label="CPU" max="4" values="1 2 3" limit="3"></piperun-spark>`,
      "piperun-spark",
    );
    const svg = shadow(el).querySelector("svg");
    expect(svg?.getAttribute("aria-label")).toBe("CPU");
    expect(svg?.getAttribute("role")).toBe("img");
    expect(shadow(el).querySelector("line")).not.toBeNull();
    el.values = [1];
    expect(shadow(el).querySelector("svg")).toBeNull();
  });

  it("takes over a property set before the element was defined", () => {
    const spark = document.createElement("piperun-spark");
    Object.defineProperty(spark, "values", {
      value: [1, 2, 3],
      writable: true,
      configurable: true,
    });
    upgrade(spark, ["values"]);
    expect(Object.hasOwn(spark, "values")).toBe(false);
    expect(spark.values).toEqual([1, 2, 3]);
  });
});

describe("piperun-table", () => {
  it("folds all but its key columns behind a More on each card", async () => {
    const el = mount(
      `<piperun-table keys="1 3" more="More" less="Less"><table><thead><tr><th>Name</th><th>Kind</th><th>State</th><th>Note</th><th><span class="sr-only">Actions</span></th></tr></thead>
       <tbody><tr><td>w1</td><td>worker</td><td>online</td><td></td><td>x</td></tr>
       <tr><td>w2</td><td></td><td>away</td><td></td><td>y</td></tr></tbody></table></piperun-table>`,
      "piperun-table",
    );
    await new Promise((r) => setTimeout(r));
    const [first, second] = el.querySelectorAll("tbody tr");
    const more = [...(first?.children ?? [])].map((c) => c.hasAttribute("data-more"));
    // Name and State are keys; the actions column has no visible header, so it stays.
    expect(more).toEqual([false, true, false, true, false, false]);
    const button = first?.querySelector("[data-fold] button");
    expect(button?.textContent).toBe("More");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    expect(button?.getAttribute("aria-label")).toBe("More: w1");
    (button as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r));
    expect(first?.hasAttribute("data-open")).toBe(true);
    expect(button?.textContent).toBe("Less");
    expect(button?.getAttribute("aria-expanded")).toBe("true");
    // Nothing folded holds anything: no More.
    expect(second?.querySelector("[data-fold]")).toBeNull();
  });

  it("keeps the first three columns when it names none", async () => {
    const el = mount(
      `<piperun-table><table><thead><tr><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead>
       <tbody><tr><td>1</td><td>2</td><td>3</td><td>4</td></tr></tbody></table></piperun-table>`,
      "piperun-table",
    );
    await new Promise((r) => setTimeout(r));
    const cells = [...el.querySelectorAll("tbody td")];
    expect(cells.map((c) => c.hasAttribute("data-more"))).toEqual([false, false, false, true]);
  });

  it("gives the caller's table its roles and every cell its column's label", async () => {
    const el = mount(
      `<piperun-table><table><thead><tr><th>Name</th><th><span class="sr-only">Actions</span></th></tr></thead>
       <tbody><tr><td>w1</td><td>x</td></tr></tbody></table></piperun-table>`,
      "piperun-table",
    );
    await new Promise((r) => setTimeout(r));
    const cells = el.querySelectorAll("td");
    expect(el.querySelector("table")?.getAttribute("role")).toBe("table");
    expect(cells[0]?.getAttribute("role")).toBe("cell");
    expect(cells[0]?.getAttribute("data-label")).toBe("Name");
    expect(cells[1]?.getAttribute("data-label")).toBe("");

    const row = document.createElement("tr");
    for (const text of ["w2", "y"])
      row.append(Object.assign(document.createElement("td"), { textContent: text }));
    el.querySelector("tbody")?.append(row);
    await new Promise((r) => setTimeout(r));
    expect(el.querySelectorAll("tbody tr")[1]?.firstElementChild?.getAttribute("data-label")).toBe(
      "Name",
    );
  });
});

describe("piperun-pager", () => {
  const html = `<piperun-pager label="Runs" page="1" pages="3" previous="Back" next="On" summary="1 of 3"></piperun-pager>`;

  it("labels everything with the caller's words and stops at the ends", () => {
    const el = mount(html, "piperun-pager");
    const [prev, next] = shadow(el).querySelectorAll("button");
    expect(shadow(el).querySelector("nav")?.getAttribute("aria-label")).toBe("Runs");
    expect(prev?.textContent).toBe("Back");
    expect(prev?.disabled).toBe(true);
    expect(next?.disabled).toBe(false);
    expect(shadow(el).querySelector("[aria-live]")?.textContent).toBe("1 of 3");
  });

  it("moves and says so, unless the caller takes over", () => {
    const el = mount(html, "piperun-pager");
    const seen: number[] = [];
    el.addEventListener("piperun-page", (e) => seen.push((e as CustomEvent).detail.page));
    const next = shadow(el).querySelectorAll("button")[1];
    next?.click();
    expect(seen).toEqual([2]);
    expect(el.page).toBe(2);

    el.addEventListener("piperun-page", (e) => e.preventDefault());
    next?.click();
    expect(seen).toEqual([2, 3]);
    expect(el.page).toBe(2);
  });

  it("hides itself for one page", () => {
    const el = mount(`<piperun-pager pages="1"></piperun-pager>`, "piperun-pager");
    expect(shadow(el).querySelector("nav")?.hidden).toBe(true);
  });
});

describe("piperun-empty", () => {
  it("says it is loading only once the wait is long enough to notice", () => {
    vi.useFakeTimers();
    try {
      const el = mount(`<piperun-empty loading>Loading</piperun-empty>`, "piperun-empty");
      const p = shadow(el).querySelector("p");
      expect(p?.getAttribute("aria-busy")).toBe("true");
      expect(p?.classList.contains("quiet")).toBe(true);
      vi.advanceTimersByTime(400);
      expect(p?.classList.contains("quiet")).toBe(false);
      el.loading = false;
      expect(p?.hasAttribute("aria-busy")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sets its loading words in the page's body font, as its empty ones", () => {
    const el = mount(`<piperun-empty loading>Loading…</piperun-empty>`, "piperun-empty");
    const fonts = [...(el.shadowRoot?.adoptedStyleSheets ?? [])]
      .flatMap((s) => [...s.cssRules])
      .filter((r): r is CSSStyleRule => r instanceof CSSStyleRule)
      .filter((r) => /loading|(^|[\s,>])p\b/.test(r.selectorText) && r.style.fontFamily);
    expect(fonts.map((r) => r.cssText)).toEqual([]);
  });
});

describe("piperun-button", () => {
  it("is a native button that submits its form", () => {
    document.body.innerHTML = `<form><piperun-button type="submit" variant="primary">Save</piperun-button></form>`;
    const form = document.querySelector("form") as HTMLFormElement;
    const submit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener("submit", submit);
    const el = document.querySelector("piperun-button") as HTMLElementTagNameMap["piperun-button"];
    shadow(el).querySelector("button")?.click();
    expect(submit).toHaveBeenCalledOnce();

    el.disabled = true;
    expect(shadow(el).querySelector("button")?.disabled).toBe(true);
    el.pressed = true;
    expect(shadow(el).querySelector("button")?.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Enter in a form whose submit is a piperun-button", () => {
  type Key = Partial<KeyboardEventInit> & { keyCode?: number };
  const enter = (target: Element, init: Key = {}) => {
    const e = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      composed: true,
      cancelable: true,
      ...init,
    });
    if (init.keyCode !== undefined) Object.defineProperty(e, "keyCode", { value: init.keyCode });
    target.dispatchEvent(e);
    return e;
  };
  const submits = () => {
    const form = document.querySelector("form") as HTMLFormElement;
    const submit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener("submit", submit);
    return submit;
  };
  const twoFields = (button = `<piperun-button type="submit">Save</piperun-button>`) =>
    `<form id="f"><input name="a"><input name="b" type="email">${button}</form>`;

  it("submits once from either field, and takes the key", () => {
    document.body.innerHTML = twoFields();
    const submit = submits();
    const [a, b] = document.querySelectorAll("input");
    expect(enter(a as Element).defaultPrevented).toBe(true);
    expect(submit).toHaveBeenCalledOnce();
    enter(b as Element);
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("submits a form of one field once", () => {
    document.body.innerHTML = `<form><input name="a"><piperun-button type="submit">Save</piperun-button></form>`;
    const submit = submits();
    enter(document.querySelector("input") as Element);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("submits from a field outside the form that names it", () => {
    document.body.innerHTML = `${twoFields()}<input form="f" name="c">`;
    const submit = submits();
    enter(document.querySelector('input[name="c"]') as Element);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("submits the form from a field inside a custom field's shadow root", () => {
    document.body.innerHTML = `<form><input name="a"><span id="host"></span><piperun-button type="submit">Save</piperun-button></form>`;
    const host = document.getElementById("host") as HTMLElement;
    const inner = document.createElement("input");
    host.attachShadow({ mode: "open" }).append(inner);
    const submit = submits();
    enter(inner);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("leaves a form with a native submit button to the browser", () => {
    for (const native of [
      `<button>Save</button>`,
      `<button type="submit">Save</button>`,
      `<input type="submit" value="Save">`,
      `<input type="image" alt="Save">`,
    ]) {
      document.body.innerHTML = twoFields(
        `<piperun-button type="submit">Save</piperun-button>${native}`,
      );
      const submit = submits();
      expect(enter(document.querySelector("input") as Element).defaultPrevented, native).toBe(
        false,
      );
      expect(submit, native).not.toHaveBeenCalled();
    }
  });

  it("acts on Enter in a single line field only", () => {
    document.body.innerHTML = `<form><input name="a"><textarea></textarea><select><option>a</option></select><input type="checkbox"><div contenteditable="true"></div><piperun-button type="submit">Save</piperun-button></form>`;
    const submit = submits();
    for (const sel of [
      "textarea",
      "select",
      'input[type="checkbox"]',
      "[contenteditable]",
      "piperun-button",
    ])
      expect(enter(document.querySelector(sel) as Element).defaultPrevented, sel).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });

  it("leaves a composition's Enter, a modified Enter and other keys alone", () => {
    document.body.innerHTML = twoFields();
    const submit = submits();
    const input = document.querySelector("input") as Element;
    for (const init of [
      { isComposing: true },
      { keyCode: 229 },
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { key: "a" },
    ])
      expect(enter(input, init).defaultPrevented, JSON.stringify(init)).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });

  it("leaves Enter a handler took before it", () => {
    document.body.innerHTML = twoFields();
    const submit = submits();
    const input = document.querySelector("input") as Element;
    input.addEventListener("keydown", (e) => e.preventDefault());
    enter(input);
    expect(submit).not.toHaveBeenCalled();
  });

  it("submits through the first submit piperun-button, and not while it is disabled or busy", () => {
    document.body.innerHTML = twoFields(
      `<piperun-button>Preview</piperun-button><piperun-button type="submit">Save</piperun-button><piperun-button type="submit">Save and close</piperun-button>`,
    );
    const submit = submits();
    const input = document.querySelector("input") as Element;
    const first = document.querySelectorAll(
      "piperun-button",
    )[1] as HTMLElementTagNameMap["piperun-button"];
    for (const hold of ["disabled", "busy"] as const) {
      first[hold] = true;
      // Held like a disabled native default button: no submit, and the key is taken.
      expect(enter(input).defaultPrevented, hold).toBe(true);
      expect(submit, hold).not.toHaveBeenCalled();
      first[hold] = false;
    }
    enter(input);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("leaves a form whose piperun-buttons don't submit", () => {
    document.body.innerHTML = twoFields(`<piperun-button type="reset">Reset</piperun-button>`);
    const submit = submits();
    expect(enter(document.querySelector("input") as Element).defaultPrevented).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });

  it("submits once with a piperun-search in the form", () => {
    document.body.innerHTML = `<form><input name="a"><piperun-search name="q" label="Filter"></piperun-search><piperun-button type="submit">Save</piperun-button></form>`;
    const submit = submits();
    const search = document.querySelector(
      "piperun-search",
    ) as HTMLElementTagNameMap["piperun-search"];
    enter(search.input);
    expect(submit).toHaveBeenCalledOnce();
  });
});

describe("a submit in a frame without allow-forms", () => {
  // Such a frame drops requestSubmit before the submit event, as stubbed here.
  const blocked = (form: HTMLFormElement) => {
    form.requestSubmit = () => {};
    const submit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener("submit", submit);
    return submit;
  };

  it("sends the submit event itself, from a click and from Enter", () => {
    document.body.innerHTML = `<form><input name="a"><input name="b"><piperun-button type="submit">Save</piperun-button></form>`;
    const form = document.querySelector("form") as HTMLFormElement;
    const submit = blocked(form);
    const el = document.querySelector("piperun-button") as HTMLElementTagNameMap["piperun-button"];
    shadow(el).querySelector("button")?.click();
    expect(submit).toHaveBeenCalledOnce();
    document
      .querySelector("input")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("doesn't send it while a field is invalid, unless the form doesn't validate", () => {
    document.body.innerHTML = `<form><input name="a" required><piperun-button type="submit">Save</piperun-button></form>`;
    const form = document.querySelector("form") as HTMLFormElement;
    const submit = blocked(form);
    const el = document.querySelector("piperun-button") as HTMLElementTagNameMap["piperun-button"];
    shadow(el).querySelector("button")?.click();
    expect(submit).not.toHaveBeenCalled();
    form.noValidate = true;
    shadow(el).querySelector("button")?.click();
    expect(submit).toHaveBeenCalledOnce();
  });

  it("sends it for a piperun-search's Enter", () => {
    document.body.innerHTML = `<form><piperun-search name="q" label="Filter"></piperun-search></form>`;
    const submit = blocked(document.querySelector("form") as HTMLFormElement);
    const search = document.querySelector(
      "piperun-search",
    ) as HTMLElementTagNameMap["piperun-search"];
    search.input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
    expect(submit).toHaveBeenCalledOnce();
  });
});

describe("a busy piperun-button", () => {
  const inner = (el: Element) => shadow(el).querySelector("button") as HTMLButtonElement;
  const spinner = (el: Element) => shadow(el).querySelector(".spinner") as SVGSVGElement;
  const live = (el: Element) => shadow(el).querySelector("[role=status]") as HTMLElement;

  it("reads busy from an empty value, true or the bare attribute, and not from false", () => {
    const el = mount(`<piperun-button>Save</piperun-button>`, "piperun-button");
    expect(el.busy).toBe(false);
    for (const [value, busy] of [
      ["", true],
      ["true", true],
      ["false", false],
    ] as const) {
      el.setAttribute("busy", value);
      expect(el.busy, `busy="${value}"`).toBe(busy);
      expect(inner(el).getAttribute("aria-busy"), `busy="${value}"`).toBe(busy ? "true" : null);
    }
    el.removeAttribute("busy");
    expect(el.busy).toBe(false);
    el.busy = true;
    expect(el.getAttribute("busy")).toBe("");
    el.busy = false;
    expect(el.hasAttribute("busy")).toBe(false);
    expect(mount(`<piperun-button busy>Save</piperun-button>`, "piperun-button").busy).toBe(true);
  });

  it("marks the inner button busy and disabled for readers, and keeps it focusable", () => {
    const el = mount(`<piperun-button busy="">Save</piperun-button>`, "piperun-button");
    const button = inner(el);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.disabled).toBe(false);
    expect(button.hasAttribute("disabled")).toBe(false);
    el.focus();
    expect(el.shadowRoot?.activeElement).toBe(button);
    el.busy = false;
    expect(button.hasAttribute("aria-busy")).toBe(false);
    expect(button.hasAttribute("aria-disabled")).toBe(false);
  });

  it("takes a busy set before the element was defined", () => {
    const early = document.createElement("piperun-button-later") as HTMLElement & {
      busy: boolean;
    };
    early.busy = true;
    customElements.define(
      "piperun-button-later",
      class extends (customElements.get("piperun-button") as CustomElementConstructor) {},
    );
    document.body.append(early);
    expect(early.getAttribute("busy")).toBe("");
    expect(inner(early).getAttribute("aria-busy")).toBe("true");
  });

  it("swallows clicks, so neither the page nor the form hears them", () => {
    document.body.innerHTML = `<form><piperun-button type="submit" busy>Save</piperun-button></form>`;
    const form = document.querySelector("form") as HTMLFormElement;
    const submit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener("submit", submit);
    const el = document.querySelector("piperun-button") as HTMLElementTagNameMap["piperun-button"];
    const heard = vi.fn();
    el.addEventListener("click", heard);
    document.addEventListener("click", heard);
    inner(el).click();
    el.click();
    expect(heard).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();

    el.busy = false;
    inner(el).click();
    expect(heard).toHaveBeenCalled();
    expect(submit).toHaveBeenCalledOnce();
    document.removeEventListener("click", heard);
  });

  it("swallows Enter and Space", () => {
    const el = mount(`<piperun-button busy>Save</piperun-button>`, "piperun-button");
    const heard = vi.fn();
    el.addEventListener("keydown", heard);
    el.addEventListener("keyup", heard);
    for (const key of ["Enter", " "]) {
      for (const type of ["keydown", "keyup"]) {
        const e = new KeyboardEvent(type, { key, bubbles: true, composed: true, cancelable: true });
        inner(el).dispatchEvent(e);
        expect(e.defaultPrevented, `${type} ${key}`).toBe(true);
      }
    }
    expect(heard).not.toHaveBeenCalled();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, composed: true });
    inner(el).dispatchEvent(tab);
    expect(heard).toHaveBeenCalledOnce();
    el.busy = false;
    const enter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    inner(el).dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
  });

  it("shows the spinner in the icon's place, or before the label, and keeps the label", () => {
    const el = mount(`<piperun-button icon="plus">New</piperun-button>`, "piperun-button");
    const icon = shadow(el).querySelector("piperun-icon") as HTMLElement;
    expect(spinner(el).hasAttribute("hidden")).toBe(true);
    el.busy = true;
    expect(icon.hidden).toBe(true);
    expect(spinner(el).hasAttribute("hidden")).toBe(false);
    expect(spinner(el).previousElementSibling).toBe(icon);
    expect(spinner(el).getAttribute("aria-hidden")).toBe("true");
    expect(spinner(el).querySelector("circle")?.getAttribute("r")).toBe("6");
    expect(inner(el).classList.contains("lead")).toBe(false);
    expect(el.textContent).toBe("New");
    el.busy = false;
    expect(icon.hidden).toBe(false);
    expect(spinner(el).hasAttribute("hidden")).toBe(true);

    el.removeAttribute("icon");
    el.busy = true;
    expect(spinner(el).nextElementSibling?.localName).toBe("slot");
    expect(inner(el).classList.contains("lead")).toBe(true);
    expect(el.textContent).toBe("New");
  });

  it("draws the spinner in the house stroke and current colour, still under reduced motion", () => {
    const el = mount(`<piperun-button busy>Save</piperun-button>`, "piperun-button");
    const css = [...(el.shadowRoot?.adoptedStyleSheets ?? [])]
      .flatMap((s) => [...s.cssRules])
      .map((r) => r.cssText)
      .join("\n");
    expect(css).toMatch(/\.spinner circle \{[^}]*stroke: currentcolor;[^}]*stroke-width: 2;/i);
    expect(css).toMatch(/\.spinner \{[^}]*animation: [^;]*spin/);
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none !important/,
    );
  });

  it("says its busy label as busy starts, from outside the button", () => {
    const el = mount(`<piperun-button busy-label="Saving">Save</piperun-button>`, "piperun-button");
    expect(live(el).textContent).toBe("");
    expect(live(el).closest("button")).toBeNull();
    el.busy = true;
    expect(live(el).textContent).toBe("Saving");
    el.busy = false;
    expect(live(el).textContent).toBe("");
    el.setAttribute("busy", "");
    expect(live(el).textContent).toBe("Saving");

    const late = mount(`<piperun-button busy>Save</piperun-button>`, "piperun-button");
    expect(live(late).textContent).toBe("");
    late.busyLabel = "Saving";
    expect(live(late).textContent).toBe("Saving");
  });
});

describe("piperun-field", () => {
  it("names, describes and marks the caller's control", async () => {
    const el = mount(
      `<piperun-field label="Name" hint="Shown on the nodes page"><input></piperun-field>`,
      "piperun-field",
    );
    await new Promise((r) => setTimeout(r));
    const input = el.querySelector("input") as HTMLInputElement;
    expect(input.getAttribute("aria-label")).toBe("Name");
    expect(input.getAttribute("aria-description")).toBe("Shown on the nodes page");
    el.setAttribute("error", "Too long");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(shadow(el).querySelector("[role=alert]")?.textContent).toBe("Too long");
    (shadow(el).querySelector(".label") as HTMLElement).click();
    expect(document.activeElement).toBe(input);
  });

  it("keeps a name the caller gave", async () => {
    const el = mount(
      `<piperun-field label="Name"><input aria-label="Worker name"></piperun-field>`,
      "piperun-field",
    );
    await new Promise((r) => setTimeout(r));
    expect(el.querySelector("input")?.getAttribute("aria-label")).toBe("Worker name");
  });
});

describe("piperun-dialog", () => {
  it("opens, and closes with the value of the button that closed it", async () => {
    const el = mount(
      `<piperun-dialog label="Rename"><p>Sure?</p><button slot="actions" data-close value="yes">Yes</button></piperun-dialog>`,
      "piperun-dialog",
    );
    const closed = new Promise<string>((done) =>
      el.addEventListener("piperun-close", (e) => done((e as CustomEvent).detail.returnValue)),
    );
    el.show();
    const dialog = shadow(el).querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute("aria-label")).toBe("Rename");
    (el.querySelector("button") as HTMLButtonElement).click();
    expect(await closed).toBe("yes");
    expect(el.open).toBe(false);
  });

  const parts = (el: Element) => {
    const dialog = shadow(el).querySelector("dialog") as HTMLDialogElement;
    const close = shadow(el).querySelector<HTMLButtonElement>("button.close") as HTMLButtonElement;
    const handle = shadow(el).querySelector<HTMLElement>(".handle") as HTMLElement;
    return { dialog, close, handle };
  };

  it("has a close button at its end, named in the page's words, last to focus", () => {
    const el = mount(
      `<piperun-dialog label="Rename" close-label="Fermer"><h2>Rename</h2><input></piperun-dialog>`,
      "piperun-dialog",
    );
    const { dialog, close } = parts(el);
    expect(close.getAttribute("aria-label")).toBe("Fermer");
    expect(close.hidden).toBe(false);
    expect(dialog.lastElementChild).toBe(close);
    el.removeAttribute("close-label");
    expect(close.getAttribute("aria-label")).toBe("Close");
    el.show();
    const closed = vi.fn();
    el.addEventListener("piperun-close", (e) => closed((e as CustomEvent).detail.returnValue));
    close.click();
    expect(el.open).toBe(false);
    expect(closed).toHaveBeenCalledWith("");
  });

  it("leaves the close button out for a dialog that must be answered", () => {
    const el = mount(`<piperun-dialog no-close><p>Sure?</p></piperun-dialog>`, "piperun-dialog");
    expect(parts(el).close.hidden).toBe(true);
  });

  // tap presses and lets go on the dialog's shade at (x, y), the dialog's
  // box being 100 to 300 both ways.
  const tap = (dialog: HTMLElement, down: [number, number], up = down) => {
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
    dialog.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, clientX: down[0], clientY: down[1] }),
    );
    dialog.dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: up[0], clientY: up[1] }),
    );
  };

  it("closes on a tap on the shade that starts and ends outside its box", () => {
    const el = mount(`<piperun-dialog><p>Sure?</p></piperun-dialog>`, "piperun-dialog");
    el.show();
    const { dialog } = parts(el);
    tap(dialog, [200, 200], [20, 20]);
    expect(el.open).toBe(true);
    tap(dialog, [20, 20], [200, 200]);
    expect(el.open).toBe(true);
    // A press on the content inside isn't the shade's.
    const p = el.querySelector("p") as HTMLElement;
    p.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    dialog.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 20, clientY: 20 }));
    expect(el.open).toBe(true);
    tap(dialog, [20, 20]);
    expect(el.open).toBe(false);
  });

  it("stays open on a tap on the shade with no-scrim-close", () => {
    const el = mount(
      `<piperun-dialog no-scrim-close><p>Your token</p></piperun-dialog>`,
      "piperun-dialog",
    );
    el.show();
    tap(parts(el).dialog, [20, 20]);
    expect(el.open).toBe(true);
  });

  it("opens on its first control, the one marked autofocus, or else its close button", () => {
    let el = mount(
      `<piperun-dialog><h2>Add a key</h2><p>Paste it</p><div><input id="title"><textarea></textarea></div><button slot="actions">Add</button></piperun-dialog>`,
      "piperun-dialog",
    );
    (document.body.appendChild(document.createElement("button")) as HTMLElement).focus();
    el.show();
    expect(document.activeElement?.id).toBe("title");
    el = mount(
      `<piperun-dialog><input id="a"><input id="b" autofocus></piperun-dialog>`,
      "piperun-dialog",
    );
    el.show();
    expect(document.activeElement?.id).toBe("b");
    el = mount(`<piperun-dialog><p>Saved</p></piperun-dialog>`, "piperun-dialog");
    el.show();
    expect(shadow(el).activeElement).toBe(parts(el).close);
  });

  it("opens as a sheet on a narrow screen, on its heading on a touch screen", () => {
    const touch = vi.spyOn(window, "matchMedia").mockImplementation(
      (q: string) =>
        ({
          matches: q.includes("coarse"),
          media: q,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
    const el = mount(
      `<piperun-dialog sheet><h2>Move</h2><input></piperun-dialog>`,
      "piperun-dialog",
    );
    el.show();
    expect(parts(el).dialog.classList.contains("sheet")).toBe(true);
    const h2 = el.querySelector("h2") as HTMLElement;
    expect(document.activeElement).toBe(h2);
    expect(h2.getAttribute("tabindex")).toBe("-1");
    touch.mockRestore();

    const wide = mount(`<piperun-dialog sheet><input></piperun-dialog>`, "piperun-dialog");
    wide.show();
    expect(parts(wide).dialog.classList.contains("sheet")).toBe(false);
    const plain = mount(
      `<piperun-dialog breakpoint="4000"><input></piperun-dialog>`,
      "piperun-dialog",
    );
    plain.show();
    expect(parts(plain).dialog.classList.contains("sheet")).toBe(false);
  });

  describe("dragged down", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    const sheet = () => {
      const el = mount(
        `<piperun-dialog sheet breakpoint="4000"><h2>Move</h2><p>Words</p></piperun-dialog>`,
        "piperun-dialog",
      );
      el.show();
      const { dialog, handle } = parts(el);
      dialog.getBoundingClientRect = () => new DOMRect(0, 400, 390, 400);
      return { el, dialog, handle };
    };
    const drag = (from: Element, to: number, wait = 0) => {
      from.dispatchEvent(
        new PointerEvent("pointerdown", { clientY: 400, button: 0, bubbles: true, composed: true }),
      );
      if (vi.isFakeTimers()) vi.advanceTimersByTime(20);
      from.dispatchEvent(
        new PointerEvent("pointermove", { clientY: to, bubbles: true, composed: true }),
      );
      if (wait) vi.advanceTimersByTime(wait);
      from.dispatchEvent(
        new PointerEvent("pointerup", { clientY: to, bubbles: true, composed: true }),
      );
    };
    const touch = (target: Element, type: string, x: number, y: number) => {
      const t = new Touch({ identifier: 1, target, clientX: x, clientY: y });
      const e = new TouchEvent(type, {
        touches: type === "touchend" ? [] : [t],
        changedTouches: [t],
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      target.dispatchEvent(e);
      return e;
    };

    it("closes past a quarter of its height after sliding out, and springs back short of it", () => {
      vi.useFakeTimers();
      const { el, dialog, handle } = sheet();
      drag(handle, 490, 200);
      expect(el.open).toBe(true);
      expect(dialog.style.getPropertyValue("--sheet-drag")).toBe("");
      expect(dialog.hasAttribute("data-dragging")).toBe(false);
      drag(handle, 510, 200);
      // it slides the rest of the way down first
      expect(dialog.style.getPropertyValue("--sheet-drag")).toBe("400px");
      expect(el.open).toBe(true);
      vi.advanceTimersByTime(200);
      expect(el.open).toBe(false);
      expect(dialog.style.getPropertyValue("--sheet-drag")).toBe("");
    });

    it("closes at once under reduced motion", () => {
      vi.spyOn(window, "matchMedia").mockImplementation(
        (q) => ({ matches: q.includes("reduce"), media: q }) as MediaQueryList,
      );
      const { el, handle } = sheet();
      drag(handle, 510);
      expect(el.open).toBe(false);
    });

    it("closes on a short flick down", () => {
      vi.useFakeTimers();
      const { el, dialog, handle } = sheet();
      // 60 pixels in a moment is a flick
      drag(handle, 460);
      vi.advanceTimersByTime(200);
      expect(el.open).toBe(false);
      el.show();
      // the same 60 pixels, held still before letting go, isn't
      drag(handle, 460, 150);
      vi.advanceTimersByTime(200);
      expect(el.open).toBe(true);
      expect(dialog.style.getPropertyValue("--sheet-drag")).toBe("");
    });

    it("holds a touch on the handle from the browser, so it doesn't scroll instead", () => {
      const { handle } = sheet();
      touch(handle, "touchstart", 195, 410);
      expect(touch(handle, "touchmove", 195, 450).defaultPrevented).toBe(true);
    });

    it("doesn't drag a dialog that must be answered", () => {
      const { el, handle } = sheet();
      el.setAttribute("no-close", "");
      drag(handle, 700);
      expect(el.open).toBe(true);
      touch(handle, "touchstart", 195, 410);
      expect(touch(handle, "touchmove", 195, 450).defaultPrevented).toBe(false);
    });
  });

  it("keeps clear of the screen's safe areas", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(`${import.meta.dirname}/../src/dialog.ts`, "utf8");
    expect(source).toMatch(/padding-bottom: calc\(1\.5rem \+ \$\{safe\.bottom\}\);/);
    expect(source).toMatch(
      /max-height: calc\(100dvh - 2rem - \$\{safe.top\} - \$\{safe.bottom\}\)/,
    );
    expect(source).toContain('bottom: "env(safe-area-inset-bottom, 0px)"');
  });
});

describe("piperun-tabs", () => {
  const html = `<piperun-tabs label="Job">
    <button slot="tab" value="a">A</button><button slot="tab" value="b">B</button><button slot="tab" value="c">C</button>
    <div slot="panel" data-tab="a">one</div><div slot="panel" data-tab="b">two</div><div slot="panel" data-tab="c">three</div>
  </piperun-tabs>`;

  const key = (el: Element, k: string) =>
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

  it("gives tabs and panels their roles and shows the first", () => {
    const el = mount(html, "piperun-tabs");
    const [a, b] = el.tabs;
    expect(a?.getAttribute("role")).toBe("tab");
    expect(a?.getAttribute("aria-selected")).toBe("true");
    expect(b?.getAttribute("tabindex")).toBe("-1");
    const [one, two] = el.panels;
    expect(one?.hidden).toBe(false);
    expect(two?.hidden).toBe(true);
    expect(one?.getAttribute("aria-labelledby")).toBe(a?.id);
    expect(shadow(el).querySelector("[role=tablist]")?.getAttribute("aria-label")).toBe("Job");
  });

  it("moves with the arrows, mirrored right to left, and with Home and End", () => {
    const el = mount(html, "piperun-tabs");
    const [a, , c] = el.tabs;
    key(a as Element, "ArrowRight");
    expect(el.selected).toBe("b");
    key(el.tabs[1] as Element, "End");
    expect(el.selected).toBe("c");
    key(c as Element, "Home");
    expect(el.selected).toBe("a");

    document.documentElement.dir = "rtl";
    key(a as Element, "ArrowLeft");
    expect(el.selected).toBe("b");
  });

  it("scrolls sideways only, its line drawn under the tabs, not by them", async () => {
    const el = mount(html, "piperun-tabs");
    const rules = [...shadow(el).adoptedStyleSheets]
      .flatMap((sheet) => [...sheet.cssRules].map((r) => r.cssText))
      .join("\n");
    const list = rules.match(/\[role="tablist"\] \{[^}]*\}/)?.[0] ?? "";
    expect(list).toContain("overflow-y: hidden");
    expect(list).toContain("overscroll-behavior-x: contain");
    expect(list).toContain("inset 0 -2px 0");
    expect(list).not.toContain("border-bottom");
    // happy-dom keeps no ::slotted rules, so the tabs' own are read from the source.
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(`${import.meta.dirname}/../src/tabs.ts`, "utf8");
    const tab = source.match(/::slotted\(\[slot="tab"\]\) \{[^}]*\}/)?.[0] ?? "";
    expect(tab).toContain("margin: 0;");
    expect(tab).not.toContain("-2px");
    expect(source).toMatch(/aria-selected="true"\]\) \{ border-bottom-color: var\(--accent/);
  });

  // A row 200px wide holding five tabs of 100px, scrolled by scrollLeft.
  function narrow(el: HTMLElement & { tabs: HTMLElement[] }) {
    const list = shadow(el).querySelector("[role=tablist]") as HTMLElement;
    let x = 0;
    Object.defineProperty(list, "scrollLeft", {
      get: () => x,
      set: (v: number) => {
        x = Math.max(0, Math.min(300, v));
      },
      configurable: true,
    });
    Object.defineProperty(list, "clientWidth", { value: 200, configurable: true });
    Object.defineProperty(list, "scrollWidth", { value: 500, configurable: true });
    list.getBoundingClientRect = () => new DOMRect(0, 0, 200, 44);
    el.tabs.forEach((t, i) => {
      t.getBoundingClientRect = () => new DOMRect(i * 100 - x, 0, 100, 44);
    });
    return list;
  }

  it("keeps the selected tab clear of the fades by scrolling the row alone", () => {
    const el = mount(
      `<piperun-tabs>${["a", "b", "c", "d", "e"].map((v) => `<button slot="tab" value="${v}">${v}</button>`).join("")}</piperun-tabs>`,
      "piperun-tabs",
    );
    const list = narrow(el);
    const page = vi.spyOn(window, "scrollTo");
    el.selected = "d";
    expect(list.scrollLeft).toBe(424 - 200);
    expect(list.hasAttribute("data-fade")).toBe(true);
    expect(list.style.getPropertyValue("--fade-left")).toBe("24px");
    expect(list.style.getPropertyValue("--fade-right")).toBe("24px");
    el.selected = "a";
    expect(list.scrollLeft).toBe(0);
    expect(list.style.getPropertyValue("--fade-left")).toBe("0px");
    expect(list.style.getPropertyValue("--fade-right")).toBe("24px");
    list.scrollLeft = 300;
    list.dispatchEvent(new Event("scroll"));
    expect(list.style.getPropertyValue("--fade-right")).toBe("0px");
    expect(page).not.toHaveBeenCalled();
  });

  it("moves the focus to a tab without scrolling the page", () => {
    const el = mount(html, "piperun-tabs");
    const [a, b] = el.tabs;
    const focus = vi.spyOn(b as HTMLElement, "focus");
    key(a as Element, "ArrowRight");
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("says what was chosen, and the caller may keep the old tab", () => {
    const el = mount(html, "piperun-tabs");
    el.addEventListener("piperun-select", (e) => e.preventDefault());
    (el.tabs[2] as HTMLElement).click();
    expect(el.selected).toBe("a");
  });
});

describe("piperun-search", () => {
  const html = `<form><piperun-search name="q" label="Filter files" clear-label="Clear the filter" value="go"></piperun-search></form>`;
  const field = () => {
    document.body.innerHTML = html;
    const el = document.querySelector("piperun-search");
    if (!el) throw new Error("no piperun-search");
    const input = shadow(el).querySelector("input") as HTMLInputElement;
    const clear = shadow(el).querySelector("button.clear") as HTMLButtonElement;
    return { el, input, clear, form: document.querySelector("form") as HTMLFormElement };
  };
  const type = (input: HTMLInputElement, v: string) => {
    input.value = v;
    input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
  };

  it("labels its input, and can keep the label for readers alone", () => {
    const { el, input } = field();
    const label = shadow(el).querySelector("label") as HTMLLabelElement;
    expect(label.textContent).toBe("Filter files");
    expect(label.htmlFor).toBe(input.id);
    expect(input.type).toBe("search");
    el.toggleAttribute("label-hidden", true);
    expect(label.hidden).toBe(false);
  });

  it("starts from value and shows the clear button only while there is text", () => {
    const { el, input, clear } = field();
    expect(input.value).toBe("go");
    expect(el.value).toBe("go");
    expect(clear.hidden).toBe(false);
    expect(clear.getAttribute("aria-label")).toBe("Clear the filter");
    type(input, "");
    expect(clear.hidden).toBe(true);
    type(input, "rs");
    expect(clear.hidden).toBe(false);
  });

  it("sends input and change from itself, as an input does", () => {
    const { el, input } = field();
    const seen: string[] = [];
    el.addEventListener("input", (e) => seen.push(`input:${(e.target as typeof el).value}`));
    el.addEventListener("change", (e) => seen.push(`change:${(e.target as typeof el).value}`));
    type(input, "gol");
    input.dispatchEvent(new Event("change"));
    expect(seen).toEqual(["input:gol", "change:gol"]);
  });

  it("clears with the button and with Escape, and keeps the focus in the field", () => {
    const { el, input, clear } = field();
    const seen: string[] = [];
    el.addEventListener("input", () => seen.push("input"));
    el.addEventListener("change", () => seen.push("change"));
    clear.click();
    expect(el.value).toBe("");
    expect(clear.hidden).toBe(true);
    expect(shadow(el).activeElement).toBe(input);
    expect(seen).toEqual(["input", "change"]);

    type(input, "x");
    const outside = vi.fn();
    document.body.addEventListener("keydown", outside);
    const esc = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    input.dispatchEvent(esc);
    expect(el.value).toBe("");
    expect(esc.defaultPrevented).toBe(true);
    expect(outside).not.toHaveBeenCalled();

    // Empty, Escape is the page's again, to close a dialog say.
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }),
    );
    expect(outside).toHaveBeenCalledOnce();
    document.body.removeEventListener("keydown", outside);
  });

  it("takes part in its form: its value, a reset, and Enter submits", () => {
    // happy-dom has no ElementInternals: a stand-in records the form value.
    const values: string[] = [];
    const internals = { form: null, setFormValue: (v: string) => values.push(v) };
    Object.defineProperty(HTMLElement.prototype, "attachInternals", {
      value: () => internals,
      configurable: true,
    });
    try {
      const { el, input, form } = field();
      expect(values.at(-1)).toBe("go");
      type(input, "main.go");
      expect(values.at(-1)).toBe("main.go");
      el.formResetCallback();
      expect(el.value).toBe("go");
      expect(values.at(-1)).toBe("go");
      const submit = vi.fn((e: Event) => e.preventDefault());
      form.addEventListener("submit", submit);
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
      expect(submit).toHaveBeenCalledOnce();
    } finally {
      delete (HTMLElement.prototype as { attachInternals?: unknown }).attachInternals;
    }
  });

  it("keeps a clear button without a name away from the keyboard and readers", () => {
    const { el, clear } = field();
    el.removeAttribute("clear-label");
    expect(clear.getAttribute("aria-hidden")).toBe("true");
    expect(clear.tabIndex).toBe(-1);
  });

  it("is disabled with its attribute, clear button and all", () => {
    const { el, input, clear } = field();
    el.disabled = true;
    expect(input.disabled).toBe(true);
    expect(clear.hidden).toBe(true);
  });
});

describe("piperun-disclosure", () => {
  const html = `<piperun-disclosure><span slot="summary">src</span><p>main.go</p></piperun-disclosure>`;
  const toggled = (el: Element) =>
    new Promise<Event>((done) => el.addEventListener("toggle", done, { once: true }));

  it("is a native details and summary, with the house chevron for its marker", () => {
    const el = mount(html, "piperun-disclosure");
    const details = shadow(el).querySelector("details");
    const summary = details?.querySelector(":scope > summary");
    expect(summary).not.toBeNull();
    expect(summary?.querySelector("svg.chevron")?.getAttribute("aria-hidden")).toBe("true");
    expect(summary?.querySelector("slot[name=summary]")).not.toBeNull();
    expect(details?.open).toBe(false);
  });

  it("opens from its attribute and says so with toggle", async () => {
    const el = mount(html, "piperun-disclosure");
    const details = shadow(el).querySelector("details") as HTMLDetailsElement;
    const event = toggled(el);
    el.open = true;
    expect(details.open).toBe(true);
    const e = (await event) as ToggleEvent;
    expect(e.newState).toBe("open");
    expect(e.oldState).toBe("closed");
  });

  it("follows the summary into its open attribute", async () => {
    const el = mount(html, "piperun-disclosure");
    const details = shadow(el).querySelector("details") as HTMLDetailsElement;
    let event = toggled(el);
    details.open = true;
    await event;
    expect(el.hasAttribute("open")).toBe(true);
    event = toggled(el);
    details.open = false;
    await event;
    expect(el.hasAttribute("open")).toBe(false);
  });

  it("focuses its summary", () => {
    const el = mount(html, "piperun-disclosure");
    el.focus();
    expect(shadow(el).activeElement).toBe(el.summary);
  });
});

describe("file icons", () => {
  it("draws the house file icons through piperun-icon", () => {
    for (const name of ["folder", "folder-open", "file", "file-code", "symlink", "submodule"]) {
      expect(iconNames).toContain(name);
      const el = mount(`<piperun-icon name="${name}" size="16"></piperun-icon>`, "piperun-icon");
      expect(shadow(el).querySelector("svg path"), name).not.toBeNull();
    }
  });

  it("picks by whole name first, then by extension, then the plain file", () => {
    const pick = (name: string) => fileIcon(name).glyph;
    expect(pick("Dockerfile")).toBe("docker");
    expect(pick("web/Makefile")).toBe("make");
    expect(pick("go.mod")).toBe("go");
    expect(pick("package.json")).toBe("npm");
    expect(pick("package-lock.json")).toBe("file-lock");
    expect(pick("README")).toBe("file-text");
    expect(pick("README.md")).toBe("file-text");
    expect(pick("LICENSE")).toBe("file-license");
    expect(pick(".gitignore")).toBe("git");
    expect(pick("src/main.go")).toBe("go");
    expect(pick("App.TSX")).toBe("typescript");
    expect(pick("x.hpp")).toBe("cpp");
    expect(pick("schema.sql")).toBe("database");
    expect(pick("logo.png")).toBe("file-image");
    expect(pick("dist.tar.gz")).toBe("file-archive");
    expect(pick("Cargo.lock")).toBe("file-lock");
    expect(pick(".env")).toBe("file");
    expect(pick("notes")).toBe("file");
    for (const bazel of [
      "BUILD",
      "pkg/BUILD.bazel",
      "WORKSPACE",
      "MODULE.bazel",
      "defs.bzl",
      "rules.star",
      ".bazelrc",
      ".bazelversion",
    ])
      expect(pick(bazel), bazel).toBe("bazel");
    expect(fileIcon("tools/build").glyph).toBe("file");
    expect(fileIcon("MODULE.bazel.lock").glyph).toBe("file-lock");
    expect(fileIcon("defs.bzl").language).toBe("Starlark");
    expect(fileIcon(".dockerignore")).toEqual({
      glyph: "docker",
      house: false,
      language: "Ignore List",
    });
    expect(fileIcon(".npmrc")).toEqual({ glyph: "npm", house: false, language: "NPM Config" });
    expect(fileIcon("x.rs").language).toBe("Rust");
    expect(fileIcon("tools/workspace").glyph).toBe("file");
    expect(fileIcon("src", "dir")).toEqual({ glyph: "folder", house: true });
    expect(fileIcon("src", "dir", true).glyph).toBe("folder-open");
    expect(fileIcon("vendor/lib", "submodule").glyph).toBe("submodule");
  });

  it("draws a wrench for the files that pin a tool's version", () => {
    for (const name of [
      ".tool-versions",
      "mise.toml",
      ".mise.toml",
      ".nvmrc",
      ".node-version",
      ".python-version",
      ".ruby-version",
      ".go-version",
      ".java-version",
      ".terraform-version",
      "rust-toolchain",
      "tools/rust-toolchain.toml",
      "Rust-Toolchain.TOML",
    ])
      expect(fileIcon(name), name).toEqual({ glyph: "wrench", house: true });
    expect(fileIcon("config.toml").glyph).toBe("toml");
    expect(fileIcon("tools/mise.toml.example").glyph).toBe("file");
  });

  it("draws a tool's settings with the code file icon", () => {
    for (const name of [".editorconfig", ".prettierrc", ".browserslistrc", "assets/.gitkeep"])
      expect(fileIcon(name), name).toEqual({ glyph: "file-code", house: true });
  });

  it("draws the wrench at once, in the muted colour", () => {
    const el = mount(`<piperun-file-icon name=".nvmrc"></piperun-file-icon>`, "piperun-file-icon");
    const svg = shadow(el).querySelector("svg");
    expect(svg?.children.length).toBeGreaterThan(0);
    expect(svg?.getAttribute("width")).toBe("16");
    expect(svg?.getAttribute("style")).toBeNull();
    expect(iconNames).toContain("wrench");
  });

  it("names a linguist colour for every language it picks", async () => {
    const { languageColors } = await import("../src/generated/languages");
    for (const name of [
      "a.go",
      "a.ts",
      "a.py",
      "a.rs",
      "a.java",
      "a.cs",
      "a.sql",
      "Dockerfile",
      "BUILD.bazel",
      ".npmrc",
    ]) {
      const language = fileIcon(name).language ?? "";
      expect(languageColors[language], name).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("draws a file in its language's colour, toned for each theme", {
    timeout: 20_000,
  }, async () => {
    const el = mount(
      `<piperun-file-icon name="cmd/main.go"></piperun-file-icon>`,
      "piperun-file-icon",
    );
    // the glyphs are a chunk of their own, slow to load on a busy machine
    await vi.waitFor(() => expect(shadow(el).querySelector("svg")).not.toBeNull(), {
      timeout: 10_000,
    });
    const svg = shadow(el).querySelector("svg") as SVGSVGElement;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.getAttribute("style")).toMatch(/--light: #[0-9a-f]{6}; --dark: #[0-9a-f]{6}/);
    el.setAttribute("type", "dir");
    el.toggleAttribute("open", true);
    await vi.waitFor(() =>
      expect(shadow(el).querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 16 16"),
    );
  });

  it("keeps every toned colour 3:1 off the panel in both themes", async () => {
    const { glyphs, tones } = await import("../src/generated/file-glyphs");
    const lum = (c: string) => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
        const s = Number.parseInt(c.slice(i, i + 2), 16) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [hi = 0, lo = 0] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const pairs = [
      ...Object.values(glyphs).map((g) => [g.light, g.dark] as const),
      ...Object.values(tones),
    ];
    for (const [light, dark] of pairs) {
      expect(ratio(light, "#fffaf1")).toBeGreaterThanOrEqual(3);
      expect(ratio(dark, "#211e1b")).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the interface icons", () => {
  const asked =
    `home repo code pull-request pull-request-draft pull-request-merged pull-request-closed
    issue-open issue-closed project board roadmap cycle milestone inbox bell discover gist workspace agent
    branch tag commit compare history blame merge fork clone
    people team user org key token shield lock unlock sign-in sign-out settings sliders
    star star-filled eye plus edit trash copy download upload external-link link refresh filter sort menu
    more-vertical check x comment review approve request-changes reply resolve pin archive
    play pause rocket webhook package terminal server cpu chart book calendar clock globe sun moon monitor
    help info wrap panel-left languages heart heart-filled scale move folder-plus repo-plus
    worker node pipeline build wrench job step trigger schedule cron queue plan retry rerun stop cancel drain
    release upgrade rollout sandbox cache bucket store artifact secret service plugin extension
    metrics logs trace timeline test-report flaky approval ask tenant budget disk graph designer
    network forward busy success warning error`.split(/\s+/);

  it("has every name asked for, each drawn", () => {
    for (const name of asked) {
      expect(iconNames, name).toContain(name);
      const el = mount(`<piperun-icon name="${name}"></piperun-icon>`, "piperun-icon");
      expect(shadow(el).querySelector("svg")?.children.length, name).toBeGreaterThan(0);
    }
  });

  it("draws an alias as the name it stands for", () => {
    const draw = (name: string) =>
      shadow(mount(`<piperun-icon name="${name}"></piperun-icon>`, "piperun-icon")).querySelector(
        "svg",
      )?.innerHTML;
    for (const [alias, name] of Object.entries(iconAliases))
      expect(draw(alias), alias).toBe(draw(name));
    expect(iconAliases.node).toBe("worker");
    expect(iconAliases.ask).toBeUndefined();
  });

  it("is decorative unless labelled", () => {
    const el = mount(`<piperun-icon name="bell"></piperun-icon>`, "piperun-icon");
    expect(el.hasAttribute("role")).toBe(false);
    expect(shadow(el).querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    el.label = "Notifications";
    expect(el.getAttribute("role")).toBe("img");
    expect(el.getAttribute("aria-label")).toBe("Notifications");
  });

  it("takes its size from the attribute, else --icon-size, else 14px", () => {
    const el = mount(`<piperun-icon name="bell"></piperun-icon>`, "piperun-icon");
    const size = () => shadow(el).querySelector("svg")?.style.getPropertyValue("--size");
    expect(size()).toBe("var(--icon-size, 14px)");
    el.size = 24;
    expect(size()).toBe("24px");
  });

  it("mirrors the icons that point along the line", () => {
    const flipped = (name: string) =>
      shadow(mount(`<piperun-icon name="${name}"></piperun-icon>`, "piperun-icon"))
        .querySelector("svg")
        ?.classList.contains("flip");
    expect(flipped("sign-out")).toBe(true);
    expect(flipped("reply")).toBe(true);
    expect(flipped("panel-left")).toBe(true);
    expect(flipped("move")).toBe(true);
    expect(flipped("languages")).toBe(false);
    expect(flipped("bell")).toBe(false);
  });

  it("gives busy workers their amber status", () => {
    const el = mount(`<piperun-status status="busy">Busy</piperun-status>`, "piperun-status");
    expect(el.getAttribute("look")).toBe("busy");
  });
});

describe("icons in buttons and tabs", () => {
  it("puts an icon before a button's label, or names an icon button by its label", async () => {
    const el = mount(
      `<piperun-button icon="plus" label="New">New</piperun-button>`,
      "piperun-button",
    );
    await new Promise((r) => setTimeout(r));
    const button = shadow(el).querySelector("button") as HTMLButtonElement;
    expect(button.firstElementChild?.getAttribute("name")).toBe("plus");
    expect(button.classList.contains("only")).toBe(false);
    expect(button.hasAttribute("aria-label")).toBe(false);

    el.textContent = "";
    await new Promise((r) => setTimeout(r));
    expect(button.classList.contains("only")).toBe(true);
    expect(button.getAttribute("aria-label")).toBe("New");

    el.removeAttribute("icon");
    expect((button.firstElementChild as HTMLElement).hidden).toBe(true);
  });

  it("puts a tab's icon before its label", () => {
    const el = mount(
      `<piperun-tabs label="Repository"><button slot="tab" value="code" icon="code">Code</button>
       <button slot="tab" value="issues" data-icon="issue-open" aria-label="Issues"></button>
       <div slot="panel" data-tab="code">1</div><div slot="panel" data-tab="issues">2</div></piperun-tabs>`,
      "piperun-tabs",
    );
    const [code, issues] = el.tabs;
    expect(code?.firstElementChild?.getAttribute("name")).toBe("code");
    expect(code?.textContent?.trim()).toBe("Code");
    expect(el.selected).toBe("code");
    expect(issues?.firstElementChild?.getAttribute("name")).toBe("issue-open");
  });
});

describe("piperun-menu-sheet", () => {
  // happy-dom's window is 1024 pixels wide: a breakpoint past it keeps the phone layout.
  const html = (breakpoint = "4000") => `<header>
      <piperun-menu-toggle for="menu" label="Menu"></piperun-menu-toggle>
    </header>
    <piperun-menu-sheet id="menu" label="Menu" breakpoint="${breakpoint}">
      <a slot="places" href="#home">Home</a>
      <a slot="places" href="#repos">Repositories</a>
      <button slot="primary">New</button>
      <div slot="account"><button>Sign out</button></div>
    </piperun-menu-sheet>`;
  const parts = (breakpoint?: string) => {
    document.body.innerHTML = html(breakpoint);
    const toggle = document.querySelector("piperun-menu-toggle");
    const sheet = document.querySelector("piperun-menu-sheet");
    if (!toggle || !sheet) throw new Error("no menu");
    return { toggle, sheet };
  };
  const key = (k: string, shiftKey = false) => {
    const e = new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(e);
    return e;
  };

  afterEach(() => {
    document.documentElement.style.overflow = "";
  });

  it("is a button that names and controls its sheet", () => {
    const { toggle, sheet } = parts();
    expect(toggle.getAttribute("role")).toBe("button");
    expect(toggle.tabIndex).toBe(0);
    expect(toggle.getAttribute("aria-label")).toBe("Menu");
    expect(toggle.getAttribute("aria-controls")).toBe("menu");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(shadow(sheet).querySelector("[role=dialog]")?.getAttribute("aria-label")).toBe("Menu");
  });

  it("opens from the toggle, locks the page and keeps the focus inside", async () => {
    const { toggle, sheet } = parts();
    const states: string[] = [];
    sheet.addEventListener("toggle", (e) => states.push((e as ToggleEvent).newState));
    toggle.click();
    expect(sheet.open).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(states).toEqual(["open"]);
    expect(shadow(toggle).querySelector("svg")).not.toBeNull();
  });

  it("closes with Escape and with the toggle, and gives the focus back", () => {
    const { toggle, sheet } = parts();
    sheet.show();
    (sheet.querySelector("a") as HTMLElement).focus();
    key("Escape");
    expect(sheet.open).toBe(false);
    expect(document.activeElement).toBe(toggle);
    expect(document.documentElement.style.overflow).toBe("");
    toggle.click();
    toggle.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(sheet.open).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });

  it("closes when a link inside is followed", () => {
    const { sheet } = parts();
    sheet.show();
    const link = sheet.querySelector("a") as HTMLAnchorElement;
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    expect(sheet.open).toBe(false);
  });

  const frames = async (n = 2) => {
    for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
  };
  const empty = () => {
    document.body.innerHTML = `<header>
        <piperun-menu-toggle for="menu" label="Menu"></piperun-menu-toggle>
      </header>
      <piperun-menu-sheet id="menu" label="Menu" breakpoint="4000"></piperun-menu-sheet>`;
    const toggle = document.querySelector("piperun-menu-toggle");
    const sheet = document.querySelector("piperun-menu-sheet");
    if (!toggle || !sheet) throw new Error("no menu");
    return { toggle, sheet };
  };

  it("puts the first focus on what the app renders as it opens", async () => {
    const { toggle, sheet } = empty();
    sheet.addEventListener("toggle", (e) => {
      if ((e as ToggleEvent).newState !== "open") return;
      sheet.insertAdjacentHTML(
        "beforeend",
        `<div slot="account"><button>Sign out</button></div>
         <button slot="primary">New repository</button>`,
      );
    });
    toggle.focus();
    toggle.click();
    await frames();
    expect(document.activeElement?.textContent).toBe("New repository");
    expect(shadow(sheet).querySelector<HTMLElement>(".primary")?.hidden).toBe(false);
  });

  it("waits a little for content that comes a task later", async () => {
    const { sheet } = empty();
    sheet.addEventListener("toggle", (e) => {
      if ((e as ToggleEvent).newState !== "open") return;
      setTimeout(() =>
        sheet.insertAdjacentHTML("beforeend", `<a slot="places" href="#home">Home</a>`),
      );
    });
    sheet.show();
    await new Promise((r) => setTimeout(r, 100));
    await frames();
    expect(document.activeElement?.textContent).toBe("Home");
  });

  it("takes the first focus and Tab in the order of the slots", async () => {
    document.body.innerHTML = `<header>
        <piperun-menu-toggle for="menu" label="Menu"></piperun-menu-toggle>
      </header>
      <piperun-menu-sheet id="menu" label="Menu" breakpoint="4000">
        <div slot="account"><button>Sign out</button></div>
        <button slot="primary">New</button>
        <a slot="places" href="#home">Home</a>
      </piperun-menu-sheet>`;
    const sheet = document.querySelector("piperun-menu-sheet");
    sheet?.show();
    await frames();
    expect(document.activeElement?.textContent).toBe("Home");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("New");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Sign out");
  });

  it("puts the account first when asked, in its look and its focus", async () => {
    document.body.innerHTML = `<header>
        <piperun-menu-toggle for="menu" label="Menu"></piperun-menu-toggle>
      </header>
      <piperun-menu-sheet id="menu" label="Menu" breakpoint="4000" account-first>
        <a slot="places" href="#home">Home</a>
        <button slot="primary">New</button>
        <div slot="account"><button>Sign out</button></div>
      </piperun-menu-sheet>`;
    const sheet = document.querySelector("piperun-menu-sheet") as PiperunMenuSheet;
    const order = () =>
      [...(shadow(sheet).querySelector(".sheet")?.children ?? [])].map(
        (el) => el.className || el.localName,
      );
    expect(order()).toEqual(["account", "nav", "primary"]);
    sheet.show();
    await frames();
    expect(document.activeElement?.textContent).toBe("Sign out");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Home");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("New");
    sheet.close();
    sheet.removeAttribute("account-first");
    expect(order()).toEqual(["nav", "primary", "account"]);
  });

  const profiled = (first = true) => {
    document.body.innerHTML = `<header>
        <piperun-menu-toggle for="menu" label="Menu"></piperun-menu-toggle>
      </header>
      <piperun-menu-sheet id="menu" label="Menu" breakpoint="4000" account-label="Account menu"
        ${first ? "account-first" : ""}>
        <a slot="places" href="#home">Home</a>
        <div slot="profile"><span aria-hidden="true">MA</span> <b>mara</b> <small>Mara K</small></div>
        <div slot="account"><a href="#settings">Settings</a><button>Sign out</button></div>
      </piperun-menu-sheet>`;
    const sheet = document.querySelector("piperun-menu-sheet") as PiperunMenuSheet;
    const who = shadow(sheet).querySelector<HTMLButtonElement>(".who");
    const items = shadow(sheet).querySelector<HTMLElement>(".items");
    if (!who || !items) throw new Error("no account disclosure");
    return { sheet, who, items };
  };

  it("makes a profile the button that opens the account in place", async () => {
    const { sheet, who, items } = profiled();
    expect(who.hidden).toBe(false);
    expect(who.getAttribute("aria-expanded")).toBe("false");
    expect(who.getAttribute("aria-controls")).toBe(items.id);
    expect(shadow(sheet).getElementById(items.id)).toBe(items);
    expect(shadow(sheet).querySelector(".sr")?.textContent).toBe("Account menu, ");
    expect(items.hasAttribute("inert")).toBe(true);
    sheet.show();
    await frames();
    // shut, the profile is first and the places follow it
    expect(deepActive()).toBe(who);
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Home");
    key("Tab", true);
    expect(deepActive()).toBe(who);
    who.click();
    expect(sheet.accountOpen).toBe(true);
    expect(who.getAttribute("aria-expanded")).toBe("true");
    expect(items.hasAttribute("inert")).toBe(false);
    // open, its entries come between it and the places
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Settings");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Sign out");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Home");
    // a second press closes it
    who.click();
    expect(sheet.accountOpen).toBe(false);
    expect(who.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes the account with Escape from inside it, then the menu", async () => {
    const { sheet, who } = profiled();
    sheet.show();
    await frames();
    who.click();
    (sheet.querySelector("button") as HTMLElement).focus();
    key("Escape");
    expect(sheet.accountOpen).toBe(false);
    expect(sheet.open).toBe(true);
    expect(deepActive()).toBe(who);
    key("Escape");
    expect(sheet.open).toBe(false);
  });

  it("closes the account with the menu, and on Escape from a place", async () => {
    const { sheet, who } = profiled(false);
    sheet.show();
    await frames();
    who.click();
    (sheet.querySelector("a") as HTMLElement).focus();
    key("Escape");
    expect(sheet.open).toBe(false);
    expect(sheet.accountOpen).toBe(false);
    sheet.show();
    expect(who.getAttribute("aria-expanded")).toBe("false");
  });

  it("shows the account as it is without a profile", async () => {
    const { sheet, who, items } = profiled();
    sheet.querySelector('[slot="profile"]')?.remove();
    await new Promise((r) => setTimeout(r));
    expect(who.hidden).toBe(true);
    expect(items.hasAttribute("inert")).toBe(false);
    sheet.show();
    await frames();
    expect(document.activeElement?.textContent).toBe("Settings");
  });

  it("leaves the focus where the reader moved it, and gives up on an empty sheet", async () => {
    const { sheet } = parts();
    sheet.show();
    const link = sheet.querySelectorAll("a")[1] as HTMLElement;
    link.focus();
    await frames();
    expect(document.activeElement).toBe(link);
    sheet.close();

    const bare = empty();
    bare.toggle.focus();
    bare.sheet.show();
    await new Promise((r) => setTimeout(r, 700));
    expect(bare.sheet.open).toBe(true);
    expect(document.activeElement).toBe(bare.toggle);
  });

  it("works inside a shadow root, through the slots handed on to it", async () => {
    document.body.innerHTML = `<div id="host">
        <a slot="rows" href="#home">Home</a>
        <a slot="rows" href="#repos">Repositories</a>
        <div slot="who"><button>Sign out</button></div>
      </div>`;
    const host = document.getElementById("host") as HTMLElement;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<header><piperun-menu-toggle for="m" label="Menu"></piperun-menu-toggle></header>
      <piperun-menu-sheet id="m" label="Menu" breakpoint="4000">
        <slot name="rows" slot="places"></slot>
        <div slot="places"><button id="own">New</button></div>
        <slot name="who" slot="account"></slot>
      </piperun-menu-sheet>`;
    const toggle = root.querySelector("piperun-menu-toggle") as PiperunMenuToggle;
    const sheet = root.querySelector("piperun-menu-sheet") as PiperunMenuSheet;
    expect(toggle.sheet).toBe(sheet);
    expect(sheet.toggles).toEqual([toggle]);
    toggle.click();
    expect(sheet.open).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await frames();
    expect(document.activeElement?.textContent).toBe("Home");
    key("Tab");
    expect(document.activeElement?.textContent).toBe("Repositories");
    key("Tab");
    expect(root.activeElement?.id).toBe("own");
    root.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true, composed: true, cancelable: true }),
    );
    expect(document.activeElement?.textContent).toBe("Sign out");
    key("Tab");
    expect(root.activeElement).toBe(toggle);
    toggle.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }),
    );
    expect(sheet.open).toBe(false);
    expect(root.activeElement).toBe(toggle);
  });

  it("stays out of the way above its breakpoint", () => {
    const { toggle, sheet } = parts("768");
    expect(toggle.hidden).toBe(true);
    sheet.show();
    expect(sheet.open).toBe(false);
  });
});
