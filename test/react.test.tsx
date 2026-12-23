import { act, useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { createRoot } from "react-dom/client";
import type { PageEvent } from "../src/index";
import {
  DatePicker,
  defineReactElement,
  type ElementProps,
  type Host,
  HostLink,
  Select,
  Switch,
  Terminal,
  useLang,
  usePiperun,
} from "../src/react";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const shadow = (el: Element) => {
  if (!el.shadowRoot) throw new Error(`${el.localName} has no shadow root`);
  return el.shadowRoot;
};

async function mount(name: string, host?: Host, attrs: Record<string, string> = {}) {
  const el = document.createElement(name) as HTMLElement & { piperun: Host };
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (host) el.piperun = host;
  await act(async () => {
    document.body.append(el);
  });
  return el;
}

afterEach(async () => {
  await act(async () => {
    document.body.innerHTML = "";
  });
});

function Greeting({ attrs }: ElementProps) {
  const lang = useLang();
  return (
    <p>
      {lang}:{attrs.who ?? "nobody"}
    </p>
  );
}
defineReactElement("test-greeting", Greeting, { attributes: ["who"], css: "p { color: red; }" });

const gone = vi.fn();
function Watch() {
  const [n] = useState(() => Math.random());
  useEffect(() => gone, []);
  return <span>{n}</span>;
}
defineReactElement("test-watch", Watch);

const moves: number[] = [];
function Paged() {
  const [page, setPage] = useState(1);
  return (
    <piperun-pager
      page={page}
      pages={3}
      label="Runs, by page"
      previous="Previous"
      next="Next"
      summary={`Page ${page} of 3`}
      onpiperun-page={(e: PageEvent) => {
        e.preventDefault();
        moves.push(e.detail.page);
        if (e.detail.page < 3) setPage(e.detail.page);
      }}
    />
  );
}
defineReactElement("test-paged", Paged);

function Links() {
  const host = usePiperun();
  return (
    <HostLink to="/builds/a" className="x">
      {host.navigate ? "in page" : "loads"}
    </HostLink>
  );
}
defineReactElement("test-links", Links);

describe("defineReactElement", () => {
  it("renders into a shadow root with its styles and the host's language", async () => {
    const el = await mount("test-greeting", { lang: "de-AT" }, { who: "w1" });
    expect(shadow(el).querySelector("p")?.textContent).toBe("de:w1");
    expect(shadow(el).adoptedStyleSheets.length).toBe(1);
  });

  it("renders again when the host or an observed attribute changes", async () => {
    const el = await mount("test-greeting", { lang: "en" });
    await act(async () => {
      el.piperun = { lang: "fr" };
      el.setAttribute("who", "w2");
    });
    expect(shadow(el).textContent).toBe("fr:w2");
  });

  it("falls back to the document's language without a host", async () => {
    document.documentElement.lang = "he";
    const el = await mount("test-greeting");
    expect(shadow(el).textContent).toBe("he:nobody");
    document.documentElement.lang = "";
  });

  it("takes a host set before the element was defined", async () => {
    const early = document.createElement("test-later") as HTMLElement & { piperun: Host };
    early.piperun = { lang: "fr" };
    defineReactElement("test-later", Greeting);
    await act(async () => {
      document.body.append(early);
    });
    expect(shadow(early).textContent).toBe("fr:nobody");
  });

  it("unmounts when it leaves the page, and survives a move", async () => {
    gone.mockClear();
    const el = await mount("test-watch");
    const first = shadow(el).textContent;
    const box = document.createElement("div");
    document.body.append(box);
    await act(async () => {
      box.append(el);
    });
    expect(shadow(el).textContent).toBe(first);
    expect(gone).not.toHaveBeenCalled();
    await act(async () => {
      el.remove();
    });
    expect(gone).toHaveBeenCalledOnce();
    expect(shadow(el).childNodes.length).toBe(0);
  });

  it("keeps a name another module defined first", () => {
    const ctor = customElements.get("test-greeting");
    expect(defineReactElement("test-greeting", () => null)).toBe(ctor);
  });

  it("renders into the element itself when asked", async () => {
    defineReactElement("test-light", Greeting, { shadow: false });
    const el = await mount("test-light", { lang: "en" });
    expect(el.shadowRoot).toBeNull();
    expect(el.textContent).toBe("en:nobody");
  });
});

describe("the elements in JSX", () => {
  it("sets properties, and hears a pager's move, which a listener can cancel", async () => {
    moves.length = 0;
    const el = await mount("test-paged");
    const pager = shadow(el).querySelector("piperun-pager");
    if (!pager) throw new Error("no pager");
    expect(pager.page).toBe(1);
    expect(pager.getAttribute("label")).toBe("Runs, by page");
    const next = shadow(pager).querySelector<HTMLButtonElement>("button[part~='next']");
    await act(async () => next?.click());
    expect(pager.page).toBe(2);
    expect(shadow(pager).textContent).toContain("Page 2 of 3");
    await act(async () => next?.click());
    expect(moves).toEqual([2, 3]);
    expect(pager.page).toBe(2);
  });

  it("gives a status its state", async () => {
    defineReactElement("test-status", () => (
      <piperun-status status="failed">Failed</piperun-status>
    ));
    const el = await mount("test-status");
    const status = shadow(el).querySelector("piperun-status");
    expect(status?.status).toBe("failed");
    expect(status?.textContent).toBe("Failed");
  });
});

describe("the new elements in JSX", () => {
  it("hears a search field's input and change, and hides its label for readers", async () => {
    const heard: string[] = [];
    defineReactElement("test-search", () => (
      <piperun-search
        label="Filter files"
        label-hidden
        clear-label="Clear"
        value="go"
        oninput={(e) => heard.push(`input:${(e.currentTarget as HTMLInputElement).value}`)}
        onchange={() => heard.push("change")}
      />
    ));
    const el = await mount("test-search");
    const search = shadow(el).querySelector("piperun-search");
    if (!search) throw new Error("no search");
    expect(search.hasAttribute("label-hidden")).toBe(true);
    expect(search.value).toBe("go");
    await act(async () => search.clear());
    expect(heard).toEqual(["input:", "change"]);
  });

  it("hears a disclosure's toggle", async () => {
    const states: string[] = [];
    defineReactElement("test-disclosure", () => (
      <piperun-disclosure open ontoggle={(e) => states.push(e.newState)}>
        <span slot="summary">src</span>
      </piperun-disclosure>
    ));
    const el = await mount("test-disclosure");
    const disclosure = shadow(el).querySelector("piperun-disclosure");
    if (!disclosure) throw new Error("no disclosure");
    expect(disclosure.open).toBe(true);
    await act(async () => {
      disclosure.open = false;
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(states.at(-1)).toBe("closed");
  });
});

describe("a busy button in JSX", () => {
  it("follows busy both ways and hears no click while busy", async () => {
    const clicks = vi.fn();
    let setBusy: (v: boolean) => void = () => {};
    defineReactElement("test-busy", () => {
      const [busy, set] = useState(true);
      setBusy = set;
      return (
        <piperun-button busy={busy} busy-label="Saving" onClick={clicks}>
          Save
        </piperun-button>
      );
    });
    const el = await mount("test-busy");
    const button = shadow(el).querySelector("piperun-button");
    if (!button) throw new Error("no button");
    const inner = shadow(button).querySelector("button") as HTMLButtonElement;
    // happy-dom doesn't retarget a click from inside a shadow root, so
    // React would never place one from the inner button: click the host.
    expect(button.busy).toBe(true);
    expect(inner.getAttribute("aria-busy")).toBe("true");
    expect(shadow(button).querySelector("[role=status]")?.textContent).toBe("Saving");
    await act(async () => button.click());
    expect(clicks).not.toHaveBeenCalled();

    await act(async () => setBusy(false));
    expect(button.hasAttribute("busy")).toBe(false);
    expect(inner.hasAttribute("aria-busy")).toBe(false);
    await act(async () => button.click());
    expect(clicks).toHaveBeenCalledOnce();

    await act(async () => setBusy(true));
    expect(inner.getAttribute("aria-busy")).toBe("true");
  });
});

describe("a submit button outside its form in JSX", () => {
  it("takes its form attribute, and submits that form by click and by Enter", async () => {
    const div = document.createElement("div");
    document.body.append(div);
    const root = createRoot(div);
    // React 19 sets a prop as a property when the element has one: a
    // form getter would refuse it and throw.
    await act(async () =>
      root.render(
        <>
          <form id="edit">
            <input name="title" />
            <input name="labels" />
          </form>
          <piperun-button type="submit" form="edit">
            Save
          </piperun-button>
        </>,
      ),
    );
    const form = div.querySelector("form") as HTMLFormElement;
    const submit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener("submit", submit);
    const button = div.querySelector("piperun-button") as HTMLElement;
    expect(button.getAttribute("form")).toBe("edit");
    shadow(button).querySelector("button")?.click();
    expect(submit).toHaveBeenCalledOnce();
    div
      .querySelector("input")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    expect(submit).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });
});

describe("HostLink", () => {
  it("moves the page with the host on a plain click", async () => {
    const navigate = vi.fn();
    const el = await mount("test-links", { navigate });
    const a = shadow(el).querySelector("a");
    expect(a?.getAttribute("href")).toBe("/builds/a");
    expect(a?.className).toBe("x");
    const plain = new MouseEvent("click", { bubbles: true, cancelable: true, composed: true });
    await act(async () => a?.dispatchEvent(plain));
    expect(navigate).toHaveBeenCalledWith("/builds/a");
    expect(plain.defaultPrevented).toBe(true);
    const tab = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
    await act(async () => a?.dispatchEvent(tab));
    expect(navigate).toHaveBeenCalledOnce();
    expect(tab.defaultPrevented).toBe(false);
  });

  it("is a plain link without a host", async () => {
    const el = await mount("test-links");
    const a = shadow(el).querySelector("a");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    a?.addEventListener("click", (e) => e.preventDefault());
    await act(async () => a?.dispatchEvent(click));
    expect(a?.textContent).toBe("loads");
  });
});

// A language picker that takes every change, recording what it saw.
const picked: string[] = [];
const pick = { shown: "" };
function Pick() {
  const [lang, setLang] = useState("de");
  pick.shown = lang;
  return (
    <Select
      aria-label="Language"
      value={lang}
      onChange={(e) => {
        picked.push(e.target.value);
        setLang(e.target.value);
      }}
    >
      <option value="en">English</option>
      <option value="de">Deutsch</option>
      <option value="he" lang="he">
        עברית
      </option>
    </Select>
  );
}

// A branch picker whose options load after it mounts.
const branches = { load: (_: string[]) => {} };
function Branches() {
  const [names, setNames] = useState<string[]>([]);
  branches.load = setNames;
  return (
    <Select aria-label="Branch" name="ref" defaultValue="develop" mono>
      {names.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </Select>
  );
}

// A picker for a value it may not list yet: a stand-in option shows it
// until the list that holds it loads.
const refs = { load: (_: string[]) => {} };
function Ref() {
  const [names, setNames] = useState<string[]>([]);
  refs.load = setNames;
  const value = "feature/x";
  return (
    <Select aria-label="From" value={value} onChange={() => {}}>
      {!names.includes(value) && <option value={value}>{value}</option>}
      {names.length > 0 && (
        <optgroup label="Branches">
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </optgroup>
      )}
    </Select>
  );
}

// A picker whose list, drawn by a component of its own, may lose the
// option of its value for a while: the Select itself doesn't render again.
const listed = { load: (_: string[]) => {} };
function Names() {
  const [names, setNames] = useState(["feature/x"]);
  listed.load = setNames;
  return names.map((n) => (
    <option key={n} value={n}>
      {n}
    </option>
  ));
}
function Listed() {
  return (
    <Select aria-label="From" value="feature/x" onChange={() => {}}>
      <Names />
    </Select>
  );
}

// Live is a switch the app keeps in its state.
function Live({ seen }: { seen: boolean[] }) {
  const [on, setOn] = useState(false);
  return (
    <Switch
      checked={on}
      onChange={(e) => {
        seen.push(e.target.checked);
        setOn(e.target.checked);
      }}
    >
      Live
    </Switch>
  );
}

describe("Terminal", () => {
  it("gives what is typed to onData", async () => {
    const into = document.createElement("div");
    document.body.append(into);
    const root = createRoot(into);
    const onData = vi.fn();
    await act(async () => root.render(<Terminal label="Console" live onData={onData} />));
    const el = into.querySelector("piperun-terminal");
    (el?.shadowRoot?.querySelector('[data-key="tab"]') as HTMLButtonElement | null)?.click();
    expect(onData).toHaveBeenCalledWith("\t");
    await act(async () => root.unmount());
  });
});

describe("Switch", () => {
  const press = (el: Element) => el.shadowRoot?.querySelector("button")?.click();
  async function render(node: React.ReactNode) {
    const into = document.createElement("div");
    document.body.append(into);
    const root = createRoot(into);
    await act(async () => root.render(node));
    const el = into.querySelector("piperun-switch");
    if (!el) throw new Error("no piperun-switch");
    return { el, root };
  }

  it("is a controlled switch: checked in, onChange out with the switch as target", async () => {
    const seen: boolean[] = [];
    const { el, root } = await render(<Live seen={seen} />);
    expect(el.checked).toBe(false);
    await act(async () => press(el));
    expect(seen).toEqual([true]);
    expect(el.checked).toBe(true);
    await act(async () => root.unmount());
  });

  it("turns back when the change isn't taken", async () => {
    const onChange = vi.fn();
    const { el, root } = await render(
      <Switch checked={false} onChange={onChange}>
        Live
      </Switch>,
    );
    await act(async () => press(el));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(el.checked).toBe(false);
    await act(async () => root.unmount());
  });

  it("starts where defaultChecked says, and is the reader's after that", async () => {
    const { el, root } = await render(<Switch defaultChecked>Live</Switch>);
    expect(el.hasAttribute("checked")).toBe(true);
    expect(el.checked).toBe(true);
    await act(async () => press(el));
    expect(el.checked).toBe(false);
    await act(async () => root.unmount());
  });
});

describe("Select", () => {
  const press = (el: Element, key: string) => {
    const t = el.shadowRoot?.querySelector(".trigger");
    t?.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }),
    );
  };
  async function render(node: React.ReactNode) {
    const into = document.createElement("div");
    document.body.append(into);
    const root = createRoot(into);
    await act(async () => root.render(node));
    const el = into.querySelector("piperun-select");
    if (!el) throw new Error("no piperun-select");
    return { el, root };
  }

  it("is a controlled select: value in, onChange out with the select as target", async () => {
    picked.length = 0;
    const { el, root } = await render(<Pick />);
    expect(el.value).toBe("de");
    await act(async () => {
      press(el, "ArrowDown");
      press(el, "ArrowDown");
      press(el, "Enter");
    });
    expect(picked).toEqual(["he"]);
    expect(pick.shown).toBe("he");
    expect(el.value).toBe("he");
    await act(async () => root.unmount());
  });

  it("shows its value again when the change isn't taken", async () => {
    const onChange = vi.fn();
    const { el, root } = await render(
      <Select aria-label="Theme" value="light" onChange={onChange}>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </Select>,
    );
    await act(async () => {
      press(el, "End");
      press(el, "Enter");
    });
    expect(onChange).toHaveBeenCalledOnce();
    expect(el.value).toBe("light");
    await act(async () => root.unmount());
  });

  it("starts on defaultValue, kept for a reset, and follows options that load later", async () => {
    const { el, root } = await render(<Branches />);
    expect(el.getAttribute("value")).toBe("develop");
    expect(el.value).toBe("");
    await act(async () => branches.load(["main", "develop"]));
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    expect(el.value).toBe("develop");
    expect(el.shadowRoot?.querySelectorAll("[role=option]")).toHaveLength(2);
    await act(async () => root.unmount());
  });

  it("keeps a controlled value when the option showing it is replaced", async () => {
    const { el, root } = await render(<Ref />);
    expect(el.value).toBe("feature/x");
    await act(async () => refs.load(["main", "feature/x"]));
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    expect(el.value).toBe("feature/x");
    expect(el.shadowRoot?.querySelector(".trigger")?.textContent).toContain("feature/x");
    await act(async () => root.unmount());
  });

  it("holds a controlled value whose option goes away until it is back", async () => {
    const { el, root } = await render(<Listed />);
    expect(el.value).toBe("feature/x");
    await act(async () => listed.load(["main"]));
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    expect(el.value).toBe("");
    await act(async () => listed.load(["main", "feature/x"]));
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    expect(el.value).toBe("feature/x");
    await act(async () => root.unmount());
  });

  it("works as the element in JSX, with the property and a lower-case onchange", async () => {
    const onchange = vi.fn();
    const { el, root } = await render(
      <piperun-select aria-label="Org" value="b" onchange={onchange}>
        <option value="a">a</option>
        <option value="b">b</option>
      </piperun-select>,
    );
    expect(el.value).toBe("b");
    await act(async () => {
      press(el, "Home");
      press(el, "Enter");
    });
    expect(onchange).toHaveBeenCalledOnce();
    expect(el.value).toBe("a");
    await act(async () => root.unmount());
  });
});

// A due date that takes every change, recording what it saw.
const due = { seen: [] as string[] };
function Due() {
  const [value, setValue] = useState("2026-12-21");
  return (
    <DatePicker
      aria-label="Due"
      value={value}
      min="2026-01-01"
      labels={{ today: "Heute" }}
      onChange={(e) => {
        due.seen.push(e.target.value);
        setValue(e.target.value);
      }}
    />
  );
}

describe("DatePicker", () => {
  async function render(node: React.ReactNode) {
    const into = document.createElement("div");
    document.body.append(into);
    const root = createRoot(into);
    await act(async () => root.render(node));
    const el = into.querySelector("piperun-date-picker");
    if (!el) throw new Error("no piperun-date-picker");
    return { el, root };
  }
  // pick opens the calendar and takes the day after the one it opens on.
  const pick = async (el: Element) => {
    const s = shadow(el);
    await act(async () => {
      (s.querySelector(".trigger") as HTMLElement).click();
      for (const key of ["ArrowRight", "Enter"]) {
        s.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }),
        );
      }
    });
  };

  it("is a controlled date: value in, onChange out, and back when it isn't taken", async () => {
    due.seen.length = 0;
    const { el, root } = await render(<Due />);
    expect(el.value).toBe("2026-12-21");
    expect(el.min).toBe("2026-01-01");
    await pick(el);
    expect(due.seen).toEqual(["2026-12-22"]);
    expect(el.value).toBe("2026-12-22");
    expect(shadow(el).querySelector(".today")?.textContent).toBe("Heute");
    await act(async () => root.unmount());

    const fixed = await render(
      <DatePicker aria-label="Due" value="2026-12-21" onChange={() => {}} />,
    );
    await pick(fixed.el);
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    expect(fixed.el.value).toBe("2026-12-21");
    await act(async () => fixed.root.unmount());
  });

  it("starts on defaultValue, kept as the attribute for a reset", async () => {
    const { el, root } = await render(<DatePicker aria-label="Due" defaultValue="2027-01-02" />);
    expect(el.getAttribute("value")).toBe("2027-01-02");
    expect(el.value).toBe("2027-01-02");
    await act(async () => root.unmount());
  });
});
