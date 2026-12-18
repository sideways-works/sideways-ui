import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import "../src/index";

const root = join(import.meta.dirname, "..");
const read = (name: string) => readFileSync(join(root, name), "utf8");

describe("the control looks", () => {
  it("come with the status looks", () => {
    expect(read("status.css")).toMatch(/^(\/\*[\s\S]*?\*\/\s*)?@import "\.\/controls\.css";/);
  });

  it("weigh nothing, so a page's own rules win", () => {
    const selectors = [
      ...read("controls.css")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/([^{}]+)\{/g),
    ]
      .map(([, s = ""]) => s.trim())
      .filter((s) => !s.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(0);
    for (const s of selectors) expect(s, s).toMatch(/^:where\((?:[^()]|\([^()]*\))*\)(::before)?$/);
  });

  it("stay out of the status chip", () => {
    document.body.innerHTML = '<piperun-status status="passed">Passed</piperun-status>';
    const chip = document.querySelector("piperun-status");
    const css = [...(chip?.shadowRoot?.adoptedStyleSheets ?? [])]
      .flatMap((sheet) => [...sheet.cssRules].map((r) => r.cssText))
      .join("\n");
    expect(css).toContain("--pass");
    expect(css).not.toContain("controls.css");
    expect(css).not.toContain('input[type="checkbox"]');
  });
});
