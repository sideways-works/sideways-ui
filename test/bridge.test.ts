import type { Context, Host } from "@sideways-works/prx/bridge";
import { afterEach, describe, expect, it } from "vitest";
import { tokens, tokenValues } from "../src/index";
import { applyContext, initPrxFrame } from "../src/prx";

const context: Context = {
  plugin: "editor",
  props: {},
  caller: { name: "A viewer", role: "member" },
  lang: "en",
  dir: "ltr",
  theme: "light",
  tokens: { "--bg": "#fff", accent: "#0a6" },
};

// fakeHost answers context with first and lets a test send new ones.
function fakeHost(first: Context) {
  const listeners = new Set<(c: Context) => void>();
  const host = {
    mode: "bridged",
    context: async () => first,
    onContext: (l: (c: Context) => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  } as unknown as Host;
  const send = (c: Context) => {
    for (const l of listeners) l(c);
  };
  return { host, listeners, send };
}

const root = document.documentElement;

afterEach(() => {
  root.removeAttribute("style");
  root.removeAttribute("data-theme");
  root.removeAttribute("lang");
  root.removeAttribute("dir");
});

describe("tokenValues", () => {
  it("reads every token's value as the root computes it, and only tokens", () => {
    root.style.setProperty("--bg", " #101010 ");
    root.style.setProperty("--fg", "#f4f4f4");
    root.style.setProperty("--not-a-token", "x");
    const values = tokenValues();
    expect(values["--bg"]).toBe("#101010");
    expect(values["--fg"]).toBe("#f4f4f4");
    expect(values["--not-a-token"]).toBeUndefined();
    for (const name of Object.keys(values)) expect(tokens).toContain(name);
  });
});

describe("applyContext", () => {
  it("sets tokens as custom properties, the theme, language and direction", () => {
    applyContext({ ...context, lang: "he", dir: "rtl", theme: "dark" });
    expect(root.style.getPropertyValue("--bg")).toBe("#fff");
    expect(root.style.getPropertyValue("--accent")).toBe("#0a6");
    expect(root.dataset.theme).toBe("dark");
    expect(root.lang).toBe("he");
    expect(root.dir).toBe("rtl");
  });

  it("takes away the tokens a later context leaves out", () => {
    const el = document.createElement("div");
    applyContext(context, el);
    applyContext({ ...context, tokens: { "--bg": "#000" } }, el);
    expect(el.style.getPropertyValue("--bg")).toBe("#000");
    expect(el.style.getPropertyValue("--accent")).toBe("");
  });
});

describe("initPrxFrame", () => {
  it("puts the host's look on the document, then follows each new context", async () => {
    const { host, listeners, send } = fakeHost(context);
    const frame = await initPrxFrame(host);
    expect(frame.context.plugin).toBe("editor");
    expect(root.dataset.theme).toBe("light");
    expect(root.style.getPropertyValue("--bg")).toBe("#fff");

    send({ ...context, theme: "dark", lang: "ja", tokens: { "--bg": "#111" } });
    expect(root.dataset.theme).toBe("dark");
    expect(root.lang).toBe("ja");
    expect(root.style.getPropertyValue("--bg")).toBe("#111");
    expect(root.style.getPropertyValue("--accent")).toBe("");

    frame.stop();
    expect(listeners.size).toBe(0);
    send({ ...context, theme: "light" });
    expect(root.dataset.theme).toBe("dark");
  });

  it("stops listening when the host can't answer", async () => {
    const { host, listeners } = fakeHost(context);
    host.context = () => Promise.reject(new Error("unreachable"));
    await expect(initPrxFrame(host)).rejects.toThrow("unreachable");
    expect(listeners.size).toBe(0);
  });
});
