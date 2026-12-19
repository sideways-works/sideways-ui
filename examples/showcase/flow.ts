// piperun-flow on messy data: a release pipeline with long names, Hebrew
// and Japanese, a switch with case ports, refused links, and 200 nodes on
// demand (?n=200), and a 40 by 40 junction (?junction). npm run showcase, then open flow.html. The page plays the host:
// it keeps the nodes and links and applies what the canvas asks for.
import "./fonts";
import "../../src/index";
import "../../src/flow/index";
import type { FlowEdge, FlowPosition, PiperunFlow, PiperunFlowPanel } from "../../src/flow/index";

type Card = {
  id: string;
  title: string;
  kind: "trigger" | "job" | "switch" | "join";
  note?: string;
  cases?: string[];
  x?: number;
  y?: number;
  field?: boolean;
};

const root = document.documentElement;
const flow = document.querySelector("#flow") as PiperunFlow;
const panel = document.querySelector("#panel") as PiperunFlowPanel;
const facts = document.querySelector("#facts") as HTMLElement;
const log = document.querySelector("#log") as HTMLElement;

const switches = document.querySelector<HTMLFormElement>(".switches");
switches?.addEventListener("change", () => {
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
  flow.setAttribute("direction", String(view.get("flow")));
});

const sample = (): { cards: Card[]; edges: FlowEdge[] } => ({
  cards: [
    { id: "push", title: "push", kind: "trigger", note: "git push to main", x: 0, y: 120 },
    { id: "nightly", title: "nightly", kind: "trigger", note: "every day at 02:00", x: 0, y: 300 },
    { id: "build", title: "build", kind: "job", note: "go build ./... · 4 steps", x: 260, y: 120 },
    {
      id: "test-integration-against-the-shared-development-stack",
      title: "test-integration-against-the-shared-development-stack",
      kind: "job",
      note: "go test -p 1 ./... · waits for build",
      field: true,
    },
    { id: "lint", title: "lint", kind: "job", note: "בדיקת סגנון וקוד" },
    { id: "deploy", title: "デプロイ", kind: "job", note: "本番環境へのリリース" },
    { id: "route", title: "route", kind: "switch", cases: ["main", "release/*", "default"] },
    { id: "notify", title: "notify", kind: "job", note: "post to the team's channel" },
  ],
  edges: [
    { id: "e1", source: "push", target: "build" },
    { id: "e2", source: "nightly", target: "build", look: "dashed", label: "may run" },
    {
      id: "e3",
      source: "build",
      target: "test-integration-against-the-shared-development-stack",
    },
    { id: "e4", source: "build", target: "lint" },
    { id: "e5", source: "test-integration-against-the-shared-development-stack", target: "route" },
    { id: "e6", source: "lint", target: "route" },
    { id: "e7", source: "route", target: "deploy", sourcePort: "main", label: "main" },
    { id: "e8", source: "route", target: "notify", sourcePort: "default" },
  ],
});

const many = (n: number): { cards: Card[]; edges: FlowEdge[] } => {
  const cards: Card[] = [];
  const edges: FlowEdge[] = [];
  for (let i = 0; i < n; i++) {
    cards.push({
      id: `n${i}`,
      title: i % 17 === 0 ? `שלב-${i}` : i % 13 === 0 ? `段階-${i}` : `step-${i}`,
      kind: i === 0 ? "trigger" : "job",
      note: `node ${i} of ${n}`,
    });
    if (i > 0) edges.push({ id: `l${i}`, source: `n${Math.floor((i - 1) / 3)}`, target: `n${i}` });
  }
  return { cards, edges };
};

let state = sample();
const want = new URLSearchParams(location.search).get("n");
if (want) state = many(Number(want));
// A junction: a node drawn small, with an input and an output.
if (new URLSearchParams(location.search).has("junction")) {
  state.cards.push({ id: "join", title: "join", kind: "join" });
  state.edges.push(
    { id: "j1", source: "lint", target: "join" },
    { id: "j2", source: "join", target: "notify" },
  );
}

const handle = (type: "source" | "target", port?: string, label?: string) => {
  const h = document.createElement("piperun-flow-handle");
  h.setAttribute("type", type);
  if (port) h.setAttribute("port", port);
  if (label) h.setAttribute("label", label);
  return h;
};

const draw = (c: Card): HTMLElement => {
  const el = document.createElement("article");
  el.className = `card ${c.kind}`;
  el.dataset.id = c.id;
  if (c.kind === "join") {
    el.append(handle("target"), handle("source"));
    return el;
  }
  const head = document.createElement("header");
  const h = document.createElement("h3");
  h.textContent = c.title;
  const kind = document.createElement("span");
  kind.className = "kind";
  kind.textContent = c.kind;
  head.append(h, kind);
  el.append(head);
  if (c.note) {
    const p = document.createElement("p");
    p.textContent = c.note;
    el.append(p);
  }
  if (c.field) {
    const input = document.createElement("input");
    input.value = "timeout 20m";
    input.setAttribute("aria-label", "Timeout");
    el.append(input);
  }
  if (c.kind !== "trigger") el.append(handle("target"));
  if (c.cases) {
    const ol = document.createElement("ol");
    for (const k of c.cases) {
      const li = document.createElement("li");
      li.textContent = k;
      li.append(handle("source", k, k));
      ol.append(li);
    }
    el.append(ol);
  } else el.append(handle("source"));
  return el;
};

// render keeps the canvas's children in step with the cards, as a host
// framework would: existing nodes are updated in place.
const render = () => {
  const have = new Map(
    [...flow.querySelectorAll<HTMLElement>(":scope > [data-id]")].map((el) => [el.dataset.id, el]),
  );
  for (const c of state.cards) {
    let el = have.get(c.id);
    if (!el) {
      el = draw(c);
      flow.append(el);
    }
    have.delete(c.id);
    el.dataset.label = c.title;
    el.dataset.description = `${c.kind}${c.note ? ` · ${c.note}` : ""}`;
    if (c.kind === "trigger") el.dataset.deletable = "false";
    if (c.x !== undefined && c.y !== undefined) {
      el.dataset.x = String(c.x);
      el.dataset.y = String(c.y);
    }
  }
  for (const el of have.values()) el.remove();
  flow.edges = state.edges;
};

const note = (type: string, detail: unknown) => {
  const line = `${type} ${JSON.stringify(detail)}`;
  (window as unknown as { flowEvents: string[] }).flowEvents ??= [];
  (window as unknown as { flowEvents: string[] }).flowEvents.push(line);
  log.textContent = `${line}\n${log.textContent ?? ""}`.slice(0, 4000);
};

const place = (nodes: FlowPosition[]) => {
  for (const p of nodes) {
    const c = state.cards.find((x) => x.id === p.id);
    if (c) {
      c.x = p.x;
      c.y = p.y;
    }
  }
  render();
};

flow.refuse = (c) => {
  if (c.source === c.target) return "A node can't wait for itself.";
  if (state.cards.find((x) => x.id === c.target)?.kind === "trigger")
    return "A trigger starts the pipeline; nothing links into it.";
  if (
    state.edges.some(
      (e) =>
        e.source === c.source && e.target === c.target && (e.sourcePort ?? null) === c.sourcePort,
    )
  )
    return "These two are linked already.";
  return undefined;
};

flow.addEventListener("piperun-flow-move", (e) => {
  note(e.type, e.detail);
  place(e.detail.nodes);
});
flow.addEventListener("piperun-flow-layout", (e) => {
  note(e.type, e.detail);
  place(e.detail.nodes);
});
flow.addEventListener("piperun-flow-connect", (e) => {
  note(e.type, e.detail);
  const d = e.detail;
  state.edges = [
    ...state.edges,
    {
      id: `e${Date.now()}`,
      source: d.source,
      target: d.target,
      ...(d.sourcePort ? { sourcePort: d.sourcePort, label: d.sourcePort } : {}),
    },
  ];
  render();
});
flow.addEventListener("piperun-flow-delete", (e) => {
  note(e.type, e.detail);
  const nodes = new Set(e.detail.nodes);
  const edges = new Set(e.detail.edges);
  state.cards = state.cards.filter((c) => !nodes.has(c.id));
  state.edges = state.edges.filter(
    (x) => !edges.has(x.id) && !nodes.has(x.source) && !nodes.has(x.target),
  );
  render();
});
// show fills the panel with a node. On a wide screen the docked panel
// follows the selection; on a phone the sheet would cover the canvas, so it
// opens only when asked (a double tap or Enter).
const show = (id: string | undefined, ask: boolean) => {
  const card = state.cards.find((c) => c.id === id);
  if (!card) {
    panel.removeAttribute("open");
    return;
  }
  if (!ask && !matchMedia("(min-width: 768px) and (pointer: fine)").matches) return;
  panel.setAttribute("label", card.title);
  facts.replaceChildren();
  for (const [k, v] of [
    ["Kind", card.kind],
    ["About", card.note ?? ""],
    ["Links in", String(state.edges.filter((x) => x.target === id).length)],
    ["Links out", String(state.edges.filter((x) => x.source === id).length)],
  ]) {
    const dt = document.createElement("dt");
    dt.textContent = k ?? "";
    const dd = document.createElement("dd");
    dd.textContent = v ?? "";
    facts.append(dt, dd);
  }
  panel.setAttribute("open", "");
};
flow.addEventListener("piperun-flow-select", (e) => {
  note(e.type, e.detail);
  show(e.detail.nodes[0], false);
});
flow.addEventListener("piperun-flow-open", (e) => {
  note(e.type, e.detail);
  show(e.detail.id, true);
});

flow.addEventListener("piperun-flow-viewport", (e) => note(e.type, e.detail));
panel.addEventListener("piperun-close", () => flow.select({ nodes: [], edges: [] }));

document.querySelector("#tidy")?.addEventListener("click", () => void flow.layout({ all: true }));
document.querySelector("#many")?.addEventListener("click", () => {
  location.search = want ? "" : "?n=200";
});

render();
