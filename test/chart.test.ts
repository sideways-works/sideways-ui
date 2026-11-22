import { afterEach, expect, it, vi } from "vitest";
import "../src/index";

const tick = () => new Promise((r) => setTimeout(r));

function chart() {
  const el = document.createElement("piperun-chart");
  el.setAttribute("label", "CPU busy, in cores");
  el.setAttribute("capacity", "of 8 cores");
  el.x = [100, 110, 120];
  el.lines = [{ label: "busy", values: [1, 2, 3], color: "var(--ask)" }];
  el.format = (v) => `${v} cores`;
  el.at = (s) => `at ${s}`;
  el.range = [100, 120];
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

it("names itself with the caller's title and capacity", async () => {
  const el = chart();
  await tick();
  const root = el.shadowRoot as ShadowRoot;
  expect(root.querySelector(".title")?.textContent).toBe("CPU busy, in cores");
  expect(root.querySelector(".capacity")?.textContent).toBe("of 8 cores");
  expect(root.querySelector(".plot")?.getAttribute("role")).toBe("img");
  expect(root.querySelector(".plot")?.getAttribute("aria-label")).toBe("CPU busy, in cores");
  expect(root.querySelector(".u-over")).not.toBeNull();
  expect((root.querySelector("[data-tip]") as HTMLElement).hidden).toBe(true);
});

it("on a touch screen, a tap shows the values at that moment", async () => {
  const media = window.matchMedia.bind(window);
  vi.stubGlobal("matchMedia", (q: string) =>
    q === "(hover: none)" ? { ...media(q), matches: true } : media(q),
  );
  const el = chart();
  await tick();
  const root = el.shadowRoot as ShadowRoot;
  const over = root.querySelector(".u-over") as HTMLElement;
  expect(over.style.touchAction).toBe("pan-y");
  const touch = new Event("touchstart") as Event & { touches: unknown };
  Object.defineProperty(touch, "touches", { value: [{ clientX: 0, clientY: 0 }] });
  over.dispatchEvent(touch);
  const tip = root.querySelector("[data-tip]") as HTMLElement;
  expect(tip.hidden).toBe(false);
  expect(tip.textContent).toContain("busy");
  expect(tip.textContent).toContain("1 cores");
  expect(tip.textContent).toContain("at 100");
});

it("asks to zoom out on a double click", async () => {
  const el = chart();
  await tick();
  const reset = vi.fn();
  el.addEventListener("piperun-reset", reset);
  el.shadowRoot?.querySelector(".u-over")?.dispatchEvent(new MouseEvent("dblclick"));
  expect(reset).toHaveBeenCalledOnce();
});

it("read at a glance, it names only its first and last moment", async () => {
  const el = chart();
  el.setAttribute("axes", "");
  await tick();
  await tick();
  const ends = (el.shadowRoot as ShadowRoot).querySelector(".ends") as HTMLElement;
  expect(ends.hidden).toBe(false);
  expect(Array.from(ends.children).map((s) => s.textContent)).toEqual(["at 100", "at 120"]);
});

it("on a right-to-left page, its ends still read left to right", async () => {
  document.documentElement.dir = "rtl";
  try {
    const el = chart();
    el.setAttribute("axes", "");
    await tick();
    await tick();
    const ends = (el.shadowRoot as ShadowRoot).querySelector(".ends") as HTMLElement;
    expect(ends.getAttribute("dir")).toBe("ltr");
    expect(ends.firstElementChild?.textContent).toBe("at 100");
  } finally {
    document.documentElement.dir = "";
  }
});
