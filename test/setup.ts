import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// happy-dom draws nothing: a canvas gets a 2D context that only measures.
const noop = () => {};
const context = new Proxy(
  { measureText: (s: string) => ({ width: s.length * 6 }), canvas: null },
  { get: (t, k) => (k in t ? t[k as keyof typeof t] : noop), set: () => true },
);
HTMLCanvasElement.prototype.getContext = (() => context) as never;

// starry-night's WASM, which a page fetches from the gateway, read from disk.
const wasm = createRequire(import.meta.url).resolve("vscode-oniguruma/release/onig.wasm");
const fetched = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
  String(input).includes("onig.wasm")
    ? new Response(readFileSync(wasm), { headers: { "content-type": "application/wasm" } })
    : fetched(input, init)) as typeof fetch;
