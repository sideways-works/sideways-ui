/// <reference path="./grammars.d.ts" />

import { extensions, load, names, needs } from "virtual:piperun-grammars";
import { createStarryNight, type Grammar } from "@wooorm/starry-night";
import type { Element, ElementContent, Root } from "hast";
import { toString as text } from "hast-util-to-string";
import { visit } from "unist-util-visit";
import onig from "vscode-oniguruma/release/onig.wasm?url&no-inline";
import { drawnLanguages } from "./blocks/kinds";

// scopeOf is the grammar for a fence's language, as starry-night reads it:
// a name, an extension, or a path ending in one.
export function scopeOf(flag: string): string | undefined {
  const f = flag.trim().replace(/\/+$/, "").toLowerCase();
  if (names[f]) return names[f];
  const dot = f.lastIndexOf(".");
  return dot === -1 ? extensions[`.${f}`] : extensions[f.slice(dot)];
}

const loaded = new Map<string, Promise<Grammar | undefined>>();

const grammar = (scope: string) => {
  let g = loaded.get(scope);
  if (!g) {
    g = (load[scope]?.() ?? Promise.resolve(undefined)).then(
      (m) => m?.default,
      () => undefined,
    );
    loaded.set(scope, g);
  }
  return g;
};

// withNeeds is a grammar and every grammar it embeds that may be bundled.
async function withNeeds(scope: string, into = new Map<string, Grammar>()) {
  if (into.has(scope)) return into;
  const g = await grammar(scope);
  if (!g) return into;
  into.set(scope, g);
  await Promise.all((needs[scope] ?? []).map((d) => withNeeds(d, into)));
  return into;
}

// The highlighter for the grammars loaded so far; a new language makes a
// new one, as starry-night's own register would fetch its WASM elsewhere.
let current: { scopes: string; night: ReturnType<typeof createStarryNight> } | undefined;

async function night(grammars: Map<string, Grammar>) {
  const scopes = [...grammars.keys()].sort().join(" ");
  if (current?.scopes !== scopes) {
    current = {
      scopes,
      night: createStarryNight([...grammars.values()], {
        getOnigurumaUrlFetch: () => new URL(onig, document.baseURI),
      }),
    };
  }
  return current.night;
}

const all = new Map<string, Grammar>();

// highlight colors each fenced code block whose language has a grammar,
// as GitHub does; a block stays plain when its grammar can't load.
export async function highlight(tree: Root): Promise<void> {
  const blocks: { code: Element; scope: string }[] = [];
  visit(tree, "element", (e, _i, parent) => {
    if (e.tagName !== "code" || parent?.type !== "element" || parent.tagName !== "pre") return;
    const lang = (Array.isArray(e.properties.className) ? e.properties.className : [])
      .map(String)
      .find((k) => k.startsWith("language-"))
      ?.slice("language-".length);
    const plain = !lang || drawnLanguages.has(lang.toLowerCase()) || /^(csv|tsv)$/i.test(lang);
    const scope = plain ? undefined : scopeOf(lang);
    if (scope) blocks.push({ code: e, scope });
  });
  if (!blocks.length) return;
  try {
    for (const b of blocks) await withNeeds(b.scope, all);
    const n = await night(all);
    for (const b of blocks) {
      if (!all.has(b.scope)) continue;
      const out = n.highlight(text(b.code), b.scope);
      b.code.children = out.children as ElementContent[];
    }
  } catch {
    current = undefined;
  }
}
