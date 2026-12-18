import type { Context, Handlers, ServeOptions } from "@sideways-works/prx/bridge";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import "../src/prx";

// serve is faked: each call records its handlers, its options and whether
// the frame had an address yet.
const served = vi.hoisted(
  () =>
    [] as {
      handlers: Handlers;
      context: Context;
      opts: ServeOptions;
      srcAtServe: string | null;
      update: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    }[],
);
vi.mock("@sideways-works/prx/bridge", () => ({
  serve: (handlers: Handlers, context: Context, opts: ServeOptions) => {
    const s = {
      handlers,
      context,
      opts,
      srcAtServe: opts.frame.getAttribute("src"),
      update: vi.fn(),
      close: vi.fn(),
    };
    served.push(s);
    return { update: s.update, close: s.close };
  },
}));

const context: Context = {
  plugin: "editor",
  props: {},
  caller: { name: "A viewer", role: "member" },
  lang: "en",
  dir: "ltr",
  theme: "light",
  tokens: {},
};

const handlers = (): Handlers => ({ call: vi.fn(), navigate: vi.fn(), emit: vi.fn() });

function mounted(attrs: Record<string, string> = {}) {
  const el = document.createElement("piperun-plugin-frame");
  el.setAttribute("src", "https://ui.plugin.example/editor?x=1#old");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
}

// happy-dom loads no frame's page, and logs each address it was given.
afterEach(() => {
  document.body.replaceChildren();
  served.length = 0;
});

describe("piperun-plugin-frame", () => {
  it("sandboxes the frame to scripts alone, and names it", () => {
    const el = mounted({ label: "Editor" });
    expect(el.frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(el.frame.title).toBe("Editor");
    expect(el.frame.hasAttribute("src")).toBe(false);
  });

  it("serves the frame before loading it, from origin null, with the host in the fragment", () => {
    const el = mounted();
    const h = handlers();
    el.connect(h, context);
    expect(served).toHaveLength(1);
    const s = served[0];
    expect(s?.srcAtServe).toBeNull();
    expect(s?.opts.frame).toBe(el.frame);
    expect(s?.opts.origin).toBe("null");
    expect(el.frame.getAttribute("src")).toBe(
      `https://ui.plugin.example/editor?x=1#prx-host=${encodeURIComponent(location.origin)}`,
    );
    el.update({ theme: "dark" });
    expect(s?.update).toHaveBeenCalledWith({ theme: "dark" });
  });

  it("refuses an address that isn't http(s)", () => {
    const el = mounted({ src: "javascript:alert(1)" });
    expect(() => el.connect(handlers(), context)).toThrow("http(s)");
    expect(served).toHaveLength(0);
    expect(el.frame.hasAttribute("src")).toBe(false);
  });

  it("sizes the frame to the UI's height, never under its least height", () => {
    const el = mounted({ "min-height": "120" });
    expect(el.frame.style.height).toBe("120px");
    const h = handlers();
    el.connect(h, context);
    const heard: number[] = [];
    el.addEventListener("prx-height", (e) => heard.push(e.detail));
    served[0]?.handlers.emit?.("height", 300.4);
    expect(el.frame.style.height).toBe("301px");
    served[0]?.handlers.emit?.("height", 40);
    expect(el.frame.style.height).toBe("120px");
    expect(heard).toEqual([300.4, 40]);
    expect(h.emit).toHaveBeenCalledWith("height", 40);
  });

  it("hides while the UI has nothing to show, and passes on what it tells", () => {
    const el = mounted();
    const h = handlers();
    el.connect(h, context);
    const heard: [string, unknown][] = [];
    for (const type of ["prx-shows", "prx-dirty", "prx-title"] as const)
      document.body.addEventListener(type, (e) => heard.push([type, (e as CustomEvent).detail]));
    const emit = served[0]?.handlers.emit;
    emit?.("shows", false);
    expect(el.hidden).toBe(true);
    emit?.("shows", true);
    expect(el.hidden).toBe(false);
    emit?.("dirty", true);
    emit?.("title", "Draft");
    expect(heard).toEqual([
      ["prx-shows", false],
      ["prx-shows", true],
      ["prx-dirty", true],
      ["prx-title", "Draft"],
    ]);
    expect(h.emit).toHaveBeenCalledWith("title", "Draft");
  });

  it("closes the bridge on a second connect and when it leaves the page", () => {
    const el = mounted();
    el.connect(handlers(), context);
    el.connect(handlers(), context);
    expect(served[0]?.close).toHaveBeenCalled();
    expect(served[1]?.srcAtServe).toBeNull();
    el.remove();
    expect(served[1]?.close).toHaveBeenCalled();
    expect(el.frame.hasAttribute("src")).toBe(false);
  });

  it("loads a new address while connected, and nothing before", () => {
    const el = mounted();
    el.setAttribute("src", "https://ui.plugin.example/other");
    expect(el.frame.hasAttribute("src")).toBe(false);
    el.connect(handlers(), context);
    el.setAttribute("src", "https://ui.plugin.example/next");
    expect(el.frame.getAttribute("src")).toMatch(/^https:\/\/ui\.plugin\.example\/next#prx-host=/);
    el.setAttribute("label", "Editor");
    expect(served).toHaveLength(1);
  });
});
