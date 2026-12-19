import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import type { Plugin } from "vite";

const id = "virtual:piperun-grammars";

// Licences a grammar may carry to be bundled.
const permissive = new Set(["mit", "isc", "apache-2.0", "bsd-2-clause", "bsd-3-clause"]);

const strings = (src: string, field: string): string[] => {
  const m = new RegExp(`^  ${field}: \\[([^\\]]*)\\]`, "m").exec(src);
  return m ? [...(m[1] ?? "").matchAll(/'([^']*)'/g)].map((x) => x[1] ?? "") : [];
};

// licences maps each third-party grammar to its SPDX id, from the package's
// notice; a grammar it doesn't name is the package's own, under MIT.
function licences(root: string): Map<string, string> {
  const out = new Map<string, string>();
  const notice = readFileSync(join(root, "notice"), "utf8");
  for (const m of notice.matchAll(/^Files in `starry-night`: (.*)\n(?:.*\n)*?SPDX: (.*)$/gm)) {
    for (const f of (m[1] ?? "").split(",")) out.set(f.trim(), (m[2] ?? "").trim().toLowerCase());
  }
  return out;
}

// index reads starry-night's grammars: each permissively licensed one's
// names, extensions and needs, without loading them.
function index(): string {
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve("@wooorm/starry-night"));
  const lang = join(root, "lang");
  const licence = licences(root);
  const names: Record<string, string> = {};
  const extensions: Record<string, string> = {};
  const needs: Record<string, string[]> = {};
  const load: string[] = [];
  for (const file of readdirSync(lang).sort()) {
    if (!file.endsWith(".js")) continue;
    if (!permissive.has(licence.get(`lang/${file}`) ?? "mit")) continue;
    const src = readFileSync(join(lang, file), "utf8");
    const scope = /^ {2}scopeName: '([^']+)'/m.exec(src)?.[1];
    if (!scope) continue;
    for (const n of strings(src, "names")) names[n] ??= scope;
    for (const e of [...strings(src, "extensions"), ...strings(src, "extensionsWithDot")]) {
      extensions[e] ??= scope;
    }
    const deps = strings(src, "dependencies");
    if (deps.length) needs[scope] = deps;
    load.push(
      `${JSON.stringify(scope)}: () => import(${JSON.stringify(`@wooorm/starry-night/${file.slice(0, -3)}`)})`,
    );
  }
  return [
    `export const names = ${JSON.stringify(names)};`,
    `export const extensions = ${JSON.stringify(extensions)};`,
    `export const needs = ${JSON.stringify(needs)};`,
    `export const load = {${load.join(",\n")}};`,
  ].join("\n");
}

// markdownBuild is what building <piperun-markdown> takes: the grammar
// index as a module, each grammar a chunk of its own that loads when a code
// block asks for its language, and mermaid without its ELK layout, whose
// EPL or GPL licence the package can't carry.
export function markdownBuild(): Plugin[] {
  return [
    {
      name: "piperun-grammars",
      resolveId: (source) => (source === id ? `\0${id}` : undefined),
      load: (source) => (source === `\0${id}` ? index() : undefined),
    },
    {
      name: "piperun-no-elk",
      config: () => ({
        resolve: {
          alias: {
            "elkjs/lib/elk.bundled.js": join(import.meta.dirname, "src/markdown/no-elk.ts"),
          },
        },
      }),
    },
  ];
}

// packageOf is the package a bundled module comes from: its directory below
// the last node_modules in its path.
function packageOf(file: string): string | undefined {
  const at = file.lastIndexOf(`${sep}node_modules${sep}`);
  if (at < 0) return undefined;
  const rest = file.slice(at + 14).split(sep);
  const name = rest[0]?.startsWith("@") ? rest.slice(0, 2) : rest.slice(0, 1);
  return file.slice(0, at + 14) + name.join(sep);
}

// licenceFile writes LICENSES.txt beside the bundle: the licence of every
// package the bundle carries a part of, and starry-night's grammar notice.
export function licenceFile(fileName = "LICENSES.txt"): Plugin {
  return {
    name: "piperun-licences",
    apply: "build",
    generateBundle() {
      const dirs = new Set<string>();
      for (const id of this.getModuleIds()) {
        const dir = packageOf(id.replace(/^\0/, "").split("?")[0] ?? "");
        if (dir && existsSync(join(dir, "package.json"))) dirs.add(dir);
      }
      const parts: string[] = [];
      for (const dir of [...dirs].sort()) {
        const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
        const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f));
        const text = file
          ? readFileSync(join(dir, file), "utf8").trim()
          : `License: ${JSON.stringify(pkg.license)}`;
        parts.push(`${pkg.name} ${pkg.version}\n\n${text}`);
        if (pkg.name === "@wooorm/starry-night")
          parts.push(readFileSync(join(dir, "notice"), "utf8").trim());
      }
      this.emitFile({
        type: "asset",
        fileName,
        source: `${parts.join(`\n\n${"=".repeat(72)}\n\n`)}\n`,
      });
    },
  };
}
