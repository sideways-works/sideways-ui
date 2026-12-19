// Writes src/generated/: every language colour from GitHub linguist, and
// the brand glyphs piperun-file-icon draws, with their colours toned for
// the panel in each theme. Run it again to move to newer sources:
//   node tools/file-icons.ts && npx biome format --write src/generated
import { mkdirSync, writeFileSync } from "node:fs";

const linguist = "v9.8.2";
const simpleIcons = "16.41.0";
const devicon = "2.18.0";

// A glyph's colour comes from its language, or from its brand where the
// file is no language of its own.
type Glyph = { simple?: string; devicon?: string; language?: string };
const glyphs: Record<string, Glyph> = {
  bazel: { simple: "bazel", language: "Starlark" },
  c: { simple: "c", language: "C" },
  cpp: { simple: "cplusplus", language: "C++" },
  csharp: { devicon: "csharp", language: "C#" },
  css: { simple: "css", language: "CSS" },
  docker: { simple: "docker", language: "Dockerfile" },
  git: { simple: "git", language: "Ignore List" },
  go: { simple: "go", language: "Go" },
  html: { simple: "html5", language: "HTML" },
  java: { devicon: "java", language: "Java" },
  javascript: { simple: "javascript", language: "JavaScript" },
  json: { simple: "json", language: "JSON" },
  jupyter: { simple: "jupyter", language: "Jupyter Notebook" },
  kotlin: { simple: "kotlin", language: "Kotlin" },
  make: { simple: "gnu", language: "Makefile" },
  markdown: { simple: "markdown", language: "Markdown" },
  npm: { simple: "npm" },
  php: { simple: "php", language: "PHP" },
  python: { simple: "python", language: "Python" },
  ruby: { simple: "ruby", language: "Ruby" },
  rust: { simple: "rust", language: "Rust" },
  scss: { simple: "sass", language: "SCSS" },
  shell: { simple: "gnubash", language: "Shell" },
  svg: { simple: "svg", language: "SVG" },
  swift: { simple: "swift", language: "Swift" },
  tex: { simple: "latex", language: "TeX" },
  toml: { simple: "toml", language: "TOML" },
  typescript: { simple: "typescript", language: "TypeScript" },
  yaml: { simple: "yaml", language: "YAML" },
};

// The languages the house glyphs are drawn in.
const toned = ["SQL", "Protocol Buffer", "Go Module"];

// The panels the glyphs sit on and the ink they lean towards, from tokens.css.
const themes = {
  light: { panel: "#fffaf1", fg: "#15110d" },
  dark: { panel: "#211e1b", fg: "#fff4e2" },
};

async function get(url: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
}

const hex = /^#[0-9a-f]{6}$/i;
const pathData = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/;

// languageColours reads each language's colour from languages.yml: a
// language is a key at the start of a line, its colour an indented field.
function languageColours(yml: string): Record<string, string> {
  const out: Record<string, string> = {};
  let language = "";
  for (const line of yml.split("\n")) {
    const key = /^(?:"([^"]+)"|([^\s#][^:]*)):\s*$/.exec(line);
    if (key) {
      language = key[1] ?? key[2] ?? "";
      continue;
    }
    const colour = /^ {2}color:\s*"(#[0-9a-fA-F]{6})"/.exec(line);
    if (colour?.[1] && language) out[language] = colour[1].toLowerCase();
  }
  return out;
}

function svgPath(svg: string, url: string): { box: string; d: string } {
  const box = /viewBox="([0-9 .-]+)"/.exec(svg)?.[1];
  const paths = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map((m) => m[1] ?? "");
  if (!box || paths.length !== 1 || !pathData.test(paths[0] ?? "")) {
    throw new Error(`${url}: not one plain path`);
  }
  return { box, d: paths[0] ?? "" };
}

const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const rgb = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
const luminance = (c: string) => {
  const [r = 0, g = 0, b = 0] = rgb(c).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};
const mix = (a: string, b: string, t: number) =>
  `#${rgb(a)
    .map((v, i) => Math.round(v + ((rgb(b)[i] ?? 0) - v) * t))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;

// tone moves a colour towards the theme's ink until it stands 3:1 off the panel.
function tone(colour: string, theme: keyof typeof themes): string {
  const { panel, fg } = themes[theme];
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(colour, fg, t);
    if (contrast(c, panel) >= 3) return c;
  }
  return fg;
}

const colours = languageColours(
  await get(
    `https://raw.githubusercontent.com/github-linguist/linguist/${linguist}/lib/linguist/languages.yml`,
  ),
);
const brands = JSON.parse(
  await get(`https://cdn.jsdelivr.net/npm/simple-icons@${simpleIcons}/data/simple-icons.json`),
) as { title: string; hex: string; slug?: string }[];
const brandHex = (slug: string) => {
  const b = brands.find(
    (x) => (x.slug ?? x.title.toLowerCase().replace(/[^a-z0-9]/g, "")) === slug,
  );
  return b && hex.test(`#${b.hex}`) ? `#${b.hex.toLowerCase()}` : undefined;
};

const drawn: string[] = [];
for (const [name, g] of Object.entries(glyphs)) {
  const url = g.simple
    ? `https://cdn.jsdelivr.net/npm/simple-icons@${simpleIcons}/icons/${g.simple}.svg`
    : `https://cdn.jsdelivr.net/npm/devicon@${devicon}/icons/${g.devicon}/${g.devicon}-plain.svg`;
  const { box, d } = svgPath(await get(url), url);
  const colour = (g.language && colours[g.language]) || (g.simple && brandHex(g.simple));
  if (!colour) throw new Error(`${name}: no colour`);
  drawn.push(
    `  ${JSON.stringify(name)}: { box: ${JSON.stringify(box)}, d: ${JSON.stringify(d)}, light: "${tone(colour, "light")}", dark: "${tone(colour, "dark")}" },`,
  );
}
const tones = toned.flatMap((language) => {
  const c = colours[language];
  return c ? [`  ${JSON.stringify(language)}: ["${tone(c, "light")}", "${tone(c, "dark")}"],`] : [];
});

const head = (what: string) =>
  `// Generated by tools/file-icons.ts: ${what}. Don't edit by hand.\n`;
mkdirSync(new URL("../src/generated/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../src/generated/languages.ts", import.meta.url),
  `${head(`GitHub linguist ${linguist}'s language colours (MIT)`)}
// languageColors is every language GitHub linguist gives a colour, by its
// linguist name, as GitHub draws a repository's language bar.
export const languageColors: Readonly<Record<string, string>> = {
${Object.entries(colours)
  .map(([k, v]) => `  ${JSON.stringify(k)}: "${v}",`)
  .join("\n")}
};
`,
);
writeFileSync(
  new URL("../src/generated/file-glyphs.ts", import.meta.url),
  `${head(`simple-icons ${simpleIcons} (CC0-1.0) and devicon ${devicon} (MIT) glyphs, in linguist ${linguist}'s colours toned to stand 3:1 off the panel`)}
export type Glyph = { box: string; d: string; light: string; dark: string };

export const glyphs: Readonly<Record<string, Glyph>> = {
${drawn.join("\n")}
};

// The house glyphs' languages, as [light, dark].
export const tones: Readonly<Record<string, readonly [string, string]>> = {
${tones.join("\n")}
};
`,
);
console.log(
  `${Object.keys(colours).length} colours, ${drawn.length} glyphs, ${tones.length} tones`,
);
