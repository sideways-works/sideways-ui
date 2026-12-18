import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nameIds, parse, statNames } from "../tools/woff2";

const root = join(import.meta.dirname, "..");
const read = (name: string) => readFileSync(join(root, name), "utf8");
const fontsCSS = read("fonts.css");
const tokensCSS = read("tokens.css");

const faces = [...fontsCSS.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body = ""]) => {
  const get = (name: string) => body.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim() ?? "";
  return {
    family: get("font-family").replaceAll('"', ""),
    weight: get("font-weight"),
    src: get("src"),
    range: get("unicode-range"),
  };
});

describe("the fallback faces", () => {
  it("are imported by the tokens", () => {
    expect(tokensCSS.trimStart()).toMatch(/^(\/\*[\s\S]*?\*\/\s*)?@import "\.\/fonts\.css";/);
  });

  it("declare every fallback family the type tokens name", () => {
    const named = new Set(
      [...tokensCSS.matchAll(/"(Sideways Fallback [^"]+)"/g)].map(([, family]) => family),
    );
    expect(named.size).toBeGreaterThan(0);
    for (const family of named) expect(faces.map((f) => f.family)).toContain(family);
  });

  it("each load only for their letters", () => {
    for (const face of faces) expect(face.range, face.family).not.toBe("");
  });

  it("point at files the package ships, with their licences", () => {
    const files = new Set(
      faces.flatMap((f) => [...f.src.matchAll(/url\("\.\/([^"]+)"\)/g)].map(([, p = ""]) => p)),
    );
    expect(files.size).toBeGreaterThan(0);
    for (const file of files) expect(existsSync(join(root, file)), file).toBe(true);
    for (const licence of ["golos-text.OFL.txt", "noto-sans-hebrew.OFL.txt"]) {
      expect(read(`fonts/${licence}`)).toContain("SIL Open Font License");
    }
  });

  // Firefox discards a STAT table that names a missing name record, and
  // says so on every page that loads the face.
  it("name only name records their files hold", () => {
    const files = readdirSync(join(root, "fonts")).filter((f) => f.endsWith(".woff2"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const font = parse(readFileSync(join(root, "fonts", file)));
      const have = nameIds(font);
      const named = statNames(font);
      expect(named.length, file).toBeGreaterThan(0);
      for (const r of named) expect(have.has(r.id), `${file}: STAT names ${r.id}`).toBe(true);
    }
  });

  // Chromium narrows a family to the faces of one weight range before it
  // looks at unicode-range, so a bundled face with another range never loads.
  it("give the bundled faces of a family one weight range", () => {
    const bundled = faces.filter((f) => f.src.includes("url("));
    for (const family of new Set(bundled.map((f) => f.family))) {
      const ranges = new Set(bundled.filter((f) => f.family === family).map((f) => f.weight));
      expect(ranges.size, family).toBe(1);
    }
  });
});
