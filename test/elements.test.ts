import { afterEach, describe, expect, it, vi } from "vitest";
import { upgrade } from "../src/base";
import { define, elements, PiperunTable, tokens } from "../src/index";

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

  it("says what was chosen, and the caller may keep the old tab", () => {
    const el = mount(html, "piperun-tabs");
    el.addEventListener("piperun-select", (e) => e.preventDefault());
    (el.tabs[2] as HTMLElement).click();
    expect(el.selected).toBe("a");
  });
});
