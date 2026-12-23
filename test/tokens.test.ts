import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { look } from "../src/looks";

const root = join(import.meta.dirname, "..");
const read = (name: string) => readFileSync(join(root, name), "utf8");
const css = read("tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");

// declarations are the custom properties one rule of tokens.css sets.
function declarations(selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no ${selector} rule`);
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    out[m[1] ?? ""] = (m[2] ?? "").replace(/\s+/g, " ").trim();
  }
  return out;
}

// A theme as one element sees it: the light values, with the dark ones over
// them when dark, every var() resolved as the browser does there.
function theme(dark: boolean): (name: string) => string {
  const values = { ...declarations(":root"), ...(dark ? declarations('[data-theme="dark"]') : {}) };
  const resolve = (name: string, depth = 0): string => {
    const v = values[name];
    if (v === undefined || depth > 8) throw new Error(`${name} is not set`);
    return v.replace(/var\((--[a-z0-9-]+)\)/g, (_, n: string) => resolve(n, depth + 1));
  };
  return resolve;
}

// The dark rule seen alone, as on a dark part of a light page: what it
// sets, resolved against the values the root computed for the light theme.
function darkPart(): (name: string) => string {
  const light = theme(false);
  const dark = declarations('[data-theme="dark"]');
  const resolve = (name: string, depth = 0): string => {
    const v = dark[name];
    if (v === undefined) return light(name);
    if (depth > 8) throw new Error(`${name} loops`);
    return v.replace(/var\((--[a-z0-9-]+)\)/g, (_, n: string) => resolve(n, depth + 1));
  };
  return resolve;
}

const luminance = (hex: string): number => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`${hex} is not #rrggbb`);
  const n = Number.parseInt(m[1] ?? "", 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

// mix is color-mix(in srgb, color p, base).
const mix = (color: string, p: number, base: string): string => {
  const parts = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  const c = parts(color);
  const b = parts(base);
  return `#${c
    .map((v, i) => Math.round(v * p + (b[i] ?? 0) * (1 - p)))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
};

describe("the meaning tokens", () => {
  const light = theme(false);
  const dark = theme(true);

  it("give the accent its contrast on the page, a selected row and the bar", () => {
    expect(contrast(light("--accent"), light("--bg"))).toBeGreaterThanOrEqual(5.4);
    expect(contrast(light("--accent"), light("--sel"))).toBeGreaterThanOrEqual(4.8);
    expect(contrast(dark("--accent"), dark("--bg"))).toBeGreaterThanOrEqual(6.7);
    expect(contrast(dark("--accent"), dark("--sel"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(light("--accent-on-bar"), light("--bar"))).toBeGreaterThanOrEqual(6.8);
    expect(contrast(dark("--accent-on-bar"), dark("--bar"))).toBeGreaterThanOrEqual(7.2);
  });

  it("ring the focus in the accent with the page's own ground as its halo", () => {
    for (const t of [light, dark, darkPart()]) {
      expect(t("--ring")).toBe(t("--accent"));
      expect(t("--ring-halo")).toBe(t("--bg"));
      expect(contrast(t("--ring"), t("--ring-halo"))).toBeGreaterThanOrEqual(5.4);
    }
  });

  it("keep ink on every state fill at 6.6:1 or more", () => {
    const fills = [
      "--state-doing",
      "--state-done",
      "--pull-open",
      "--pull-merged",
      "--pull-closed",
      "--pass",
      "--fail",
      "--warn",
      "--err",
      "--run",
      "--ask",
      "--paused",
    ];
    for (const t of [light, dark]) {
      for (const f of fills) {
        expect(contrast(t(f), t("--on-state")), f).toBeGreaterThanOrEqual(6.6);
      }
    }
  });

  it("edge the fills in ink on the light page only", () => {
    expect(light("--state-edge")).toBe(light("--fg"));
    expect(dark("--state-edge")).toBe("transparent");
    expect(darkPart()("--state-edge")).toBe("transparent");
  });

  it("keep a label's text readable on its tint, whatever its colour", () => {
    let worstLight = Number.POSITIVE_INFINITY;
    let worstDark = Number.POSITIVE_INFINITY;
    for (let r = 0; r < 256; r += 17) {
      for (let g = 0; g < 256; g += 17) {
        for (let b = 0; b < 256; b += 17) {
          const c = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
          worstLight = Math.min(
            worstLight,
            contrast(mix(c, 0.24, light("--panel")), light("--fg")),
          );
          worstDark = Math.min(worstDark, contrast(mix(c, 0.24, dark("--panel")), dark("--fg")));
        }
      }
    }
    expect(worstLight).toBeGreaterThanOrEqual(10);
    expect(worstDark).toBeGreaterThanOrEqual(6.9);
  });
});

describe("the state looks", () => {
  const status = read("status.css");

  it("have a class and a host look for each state group and pull request state", () => {
    for (const name of [
      "todo",
      "doing",
      "done",
      "pull-open",
      "pull-merged",
      "pull-closed",
      "pull-draft",
    ]) {
      expect(look(name).cls).toBe(`st-${name}`);
      expect(status).toContain(`.st-${name},\n:host([look="${name}"])`);
    }
  });

  it("edge every filled look", () => {
    const rules = [...status.matchAll(/\.st-([a-z-]+),[^{]*\{([^}]*)\}/g)];
    for (const [, name, body = ""] of rules) {
      if (!/background: (var|repeating)/.test(body) || /var\(--panel\)|transparent/.test(body))
        continue;
      expect(body, name).toContain("box-shadow: inset 0 0 0 2px var(--state-edge);");
    }
  });
});

describe("the terminal's colours", () => {
  const ansi = ["red", "green", "yellow", "blue", "magenta", "cyan", "white"];
  const names = [
    ...ansi.map((n) => `--term-${n}`),
    "--term-bright-black",
    ...ansi.map((n) => `--term-bright-${n}`),
    "--term-fg",
    "--term-cursor",
  ];

  for (const dark of [false, true]) {
    it(`read on the terminal's ground, ${dark ? "dark" : "light"}`, () => {
      const t = theme(dark);
      for (const name of names)
        expect(contrast(t(name), t("--term")), name).toBeGreaterThanOrEqual(4.5);
      // the selection stands apart from the ground, the words still read on it
      expect(contrast(t("--term-selection"), t("--term"))).toBeGreaterThanOrEqual(1.5);
      expect(contrast(t("--term-fg"), t("--term-selection"))).toBeGreaterThanOrEqual(7);
    });
  }
});
