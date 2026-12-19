import type { Drawn } from "./engines/index";
import type { Theme } from "./theme";
import type { Answer, Ask } from "./workers/serve";

// How long one block may draw in a worker before the worker is stopped.
export const drawTime = 15_000;

// Each engine runs in a worker of its own, a file that holds the engine and
// nothing else, so a page loads only the engines its blocks need and any
// bundler can copy each worker as it is.
const spawn: Record<string, () => Worker> = {
  vega: () =>
    new Worker(new URL("./workers/vega.ts", import.meta.url), { type: "module", name: "vega" }),
  wavedrom: () =>
    new Worker(new URL("./workers/wavedrom.ts", import.meta.url), {
      type: "module",
      name: "wavedrom",
    }),
  nomnoml: () =>
    new Worker(new URL("./workers/nomnoml.ts", import.meta.url), {
      type: "module",
      name: "nomnoml",
    }),
};

const groupOf = (key: string) => (key === "vega-lite" ? "vega" : key);

const workers = new Map<string, Worker>();
let asked = 0;
const waiting = new Map<number, { ok: (d: Drawn) => void; fail: (e: Error) => void }>();
// one block draws at a time, so each one's time limit is its own
let queue: Promise<unknown> = Promise.resolve();

function stop(group: string, why: string): void {
  workers.get(group)?.terminate();
  workers.delete(group);
  for (const w of waiting.values()) w.fail(new Error(why));
  waiting.clear();
}

function worker(group: string): Worker {
  let w = workers.get(group);
  if (w) return w;
  const make = spawn[group];
  if (!make) throw new Error(`no engine draws ${group}`);
  w = make();
  w.addEventListener("message", (e: MessageEvent<Answer>) => {
    const a = e.data;
    const at = waiting.get(a.id);
    waiting.delete(a.id);
    if (a.error !== undefined || a.svg === undefined) at?.fail(new Error(a.error ?? "no drawing"));
    else at?.ok({ svg: a.svg, title: a.title });
  });
  w.addEventListener("error", () => stop(group, "the engine worker failed"));
  workers.set(group, w);
  return w;
}

// drawInWorker draws one block in its engine's worker, stopping the worker
// (a new one starts for the next block) once it takes longer than ms.
export function drawInWorker(key: string, source: string, theme: Theme, ms = drawTime) {
  // tests run in a page with no workers; the engines draw there instead
  if (import.meta.env.MODE === "test") {
    return import("./engines/index").then((m) => m.drawWith(key, source, theme));
  }
  const group = groupOf(key);
  const run = queue.then(
    () =>
      new Promise<Drawn>((ok, fail) => {
        const w = worker(group);
        const id = ++asked;
        const timer = setTimeout(() => stop(group, "the drawing took too long"), ms);
        const done =
          <T>(f: (v: T) => void) =>
          (v: T) => {
            clearTimeout(timer);
            f(v);
          };
        waiting.set(id, { ok: done(ok), fail: done(fail) });
        w.postMessage({ id, key, source, theme } satisfies Ask);
      }),
  );
  queue = run.catch(() => {});
  return run;
}
