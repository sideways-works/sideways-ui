import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";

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

const pointer = (el: Element, type: string, pointerType: string, x = 10, y = 10) =>
  el.dispatchEvent(
    new PointerEvent(type, { pointerType, clientX: x, clientY: y, bubbles: true, composed: true }),
  );

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("piperun-tooltip", () => {
  it("names a control that has no name, and takes the name away again", () => {
    const el = mount(
      `<piperun-tooltip text="New group"><a href="/new/group"><piperun-icon name="folder"></piperun-icon></a></piperun-tooltip>`,
      "piperun-tooltip",
    );
    const a = el.querySelector("a");
    expect(a?.getAttribute("aria-label")).toBe("New group");
    el.text = "Nuevo grupo";
    expect(a?.getAttribute("aria-label")).toBe("Nuevo grupo");
    el.remove();
    expect(a?.hasAttribute("aria-label")).toBe(false);
  });

  it("describes a control whose name says something else, and adds nothing to one it repeats", async () => {
    document.body.innerHTML = `
      <piperun-tooltip id="a" text="Opens in a new tab"><a href="/x" aria-label="Docs">D</a></piperun-tooltip>
      <piperun-tooltip id="b" text="Save"><button>Save</button></piperun-tooltip>`;
    const docs = document.querySelector("#a a");
    expect(docs?.getAttribute("aria-label")).toBe("Docs");
    expect(docs?.getAttribute("aria-description")).toBe("Opens in a new tab");
    const save = document.querySelector("#b button");
    // the control's words may arrive after it does, as a parser adds them
    await vi.waitFor(() => expect(save?.hasAttribute("aria-label")).toBe(false));
    expect(save?.hasAttribute("aria-description")).toBe(false);
  });

  it("keeps its tip out of the accessibility tree and shows its text", () => {
    const el = mount(
      `<piperun-tooltip text="New group"><button aria-label="New group">+</button></piperun-tooltip>`,
      "piperun-tooltip",
    );
    const tip = shadow(el).querySelector<HTMLElement>("[part=tip]");
    expect(tip?.getAttribute("aria-hidden")).toBe("true");
    expect(tip?.textContent).toBe("New group");
    expect(el.shown).toBe(false);
    el.show();
    expect(el.shown).toBe(true);
    expect(tip?.classList.contains("open")).toBe(true);
    el.hide();
    expect(tip?.classList.contains("open")).toBe(false);
  });

  it("shows nothing without words", () => {
    const el = mount(`<piperun-tooltip><button>x</button></piperun-tooltip>`, "piperun-tooltip");
    el.show();
    expect(el.shown).toBe(false);
  });

  it("goes on Escape before anything around it does", () => {
    const el = mount(
      `<piperun-tooltip text="Close"><button aria-label="Close">x</button></piperun-tooltip>`,
      "piperun-tooltip",
    );
    const outer = vi.fn();
    document.body.addEventListener("keydown", outer);
    el.show();
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    el.querySelector("button")?.dispatchEvent(esc);
    expect(el.shown).toBe(false);
    expect(esc.defaultPrevented).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    // with the tip gone, Escape is the page's again
    el.querySelector("button")?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(outer).toHaveBeenCalledTimes(1);
  });

  it("shows after a mouse rests on the control, where the screen can hover", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q: string) => ({ matches: q === "(hover: hover)", media: q }) as MediaQueryList,
    );
    const el = mount(
      `<piperun-tooltip text="New group" delay="400"><button aria-label="New group">+</button></piperun-tooltip>`,
      "piperun-tooltip",
    );
    pointer(el, "pointerenter", "mouse");
    vi.advanceTimersByTime(399);
    expect(el.shown).toBe(false);
    vi.advanceTimersByTime(1);
    expect(el.shown).toBe(true);
    pointer(el, "pointerleave", "mouse");
    vi.advanceTimersByTime(100);
    expect(el.shown).toBe(false);
  });

  it("shows after a long press, which then is no tap, and goes a moment after", () => {
    vi.useFakeTimers();
    const el = mount(
      `<piperun-tooltip text="New group"><a href="#go" aria-label="New group">+</a></piperun-tooltip>`,
      "piperun-tooltip",
    );
    const a = el.querySelector("a") as HTMLAnchorElement;
    const clicked = vi.fn();
    document.addEventListener("click", clicked);
    pointer(a, "pointerdown", "touch");
    vi.advanceTimersByTime(500);
    expect(el.shown).toBe(true);
    pointer(a, "pointerup", "touch");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    a.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(clicked).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(el.shown).toBe(false);
    // a short tap is a tap
    pointer(a, "pointerdown", "touch");
    vi.advanceTimersByTime(100);
    pointer(a, "pointerup", "touch");
    const tap = new MouseEvent("click", { bubbles: true, cancelable: true });
    a.dispatchEvent(tap);
    expect(el.shown).toBe(false);
    expect(clicked).toHaveBeenCalledTimes(1);
    document.removeEventListener("click", clicked);
  });

  it("names a control by its words once they arrive", async () => {
    const el = mount(`<piperun-tooltip text="Save"></piperun-tooltip>`, "piperun-tooltip");
    const b = document.createElement("button");
    el.append(b);
    await vi.waitFor(() => expect(b.getAttribute("aria-label")).toBe("Save"));
    b.textContent = "Save draft";
    await vi.waitFor(() => expect(b.hasAttribute("aria-label")).toBe(false));
    expect(b.getAttribute("aria-description")).toBe("Save");
    b.setAttribute("aria-label", "Keep");
    await vi.waitFor(() => expect(b.getAttribute("aria-description")).toBe("Save"));
    expect(b.getAttribute("aria-label")).toBe("Keep");
  });

  it("lets a finger that moves scroll the page", () => {
    vi.useFakeTimers();
    const el = mount(
      `<piperun-tooltip text="New group"><button aria-label="New group">+</button></piperun-tooltip>`,
      "piperun-tooltip",
    );
    const b = el.querySelector("button") as HTMLButtonElement;
    pointer(b, "pointerdown", "touch", 10, 10);
    pointer(b, "pointermove", "touch", 10, 40);
    vi.advanceTimersByTime(600);
    expect(el.shown).toBe(false);
  });
});

describe("piperun-skeleton", () => {
  it("draws lines of text, hidden from assistive technology, once the wait is long enough", () => {
    vi.useFakeTimers();
    const el = mount(`<piperun-skeleton lines="3"></piperun-skeleton>`, "piperun-skeleton");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    const lines = shadow(el).querySelector("[part=lines]");
    expect(lines?.querySelectorAll("[part=line]").length).toBe(3);
    expect(lines?.classList.contains("quiet")).toBe(true);
    vi.advanceTimersByTime(400);
    expect(lines?.classList.contains("quiet")).toBe(false);
    el.lines = 5;
    expect(lines?.querySelectorAll("[part=line]").length).toBe(5);
  });

  it("is one box as a block, and keeps the count sane", () => {
    const el = mount(
      `<piperun-skeleton shape="block" lines="4" delay="0"></piperun-skeleton>`,
      "piperun-skeleton",
    );
    expect(el.shape).toBe("block");
    expect(shadow(el).querySelectorAll("[part=line]").length).toBe(1);
    el.shape = "text";
    expect(shadow(el).querySelectorAll("[part=line]").length).toBe(4);
    el.setAttribute("lines", "-3");
    expect(el.lines).toBe(1);
    el.setAttribute("lines", "1000");
    expect(el.lines).toBe(50);
  });

  it("sets nothing in the mono face", () => {
    const el = mount(`<piperun-skeleton></piperun-skeleton>`, "piperun-skeleton");
    const css = [...(el.shadowRoot?.adoptedStyleSheets ?? [])]
      .flatMap((s) => [...s.cssRules].map((r) => r.cssText))
      .join("\n");
    expect(css).not.toMatch(/\.bar[^{]*\{[^}]*font-family/);
  });
});
