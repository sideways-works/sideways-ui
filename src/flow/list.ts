import { adopt, baseCSS, upgrade } from "../base";
import type { PiperunFlow } from "./flow";
import { type FlowLabels, fill, flowLabels } from "./labels";
import type { FlowEdge, FlowNode } from "./types";

const css = `
:host { display: block; color: var(--fg); }
ul { list-style: none; }
[role="tree"] { display: flex; flex-direction: column; gap: 0.375rem; outline: none; }
[role="group"] { display: flex; flex-direction: column; gap: 0.25rem; margin-top: 0.25rem; padding-inline-start: 1.25rem; }
[role="treeitem"] { outline: none; }
[role="treeitem"][aria-expanded="false"] > [role="group"] { display: none; }
.row {
  display: flex; align-items: start; gap: 0.5rem; min-height: var(--target, 2.75rem);
  padding: 0.5rem 0.75rem; border: 2px solid var(--fg); background: var(--panel); cursor: pointer;
}
.row:hover { background: var(--sel); }
[aria-level="2"] > .row, [aria-level="3"] > .row { border-width: 0; border-inline-start-width: 2px; padding-block: 0.375rem; }
[aria-selected="true"] > .row { background: var(--fg); color: var(--bg); }
[aria-selected="true"] > .row .desc { color: inherit; }
[role="treeitem"]:focus-visible > .row {
  outline: 3px solid var(--ring, #6a48d7); outline-offset: 2px; box-shadow: 0 0 0 6px var(--ring-halo, #fff);
}
[data-linking] > .row { outline: 3px dashed var(--accent); outline-offset: 2px; }
.twisty { flex: none; width: 1rem; height: 1.25rem; display: grid; place-items: center; }
.twisty svg { width: 0.75rem; height: 0.75rem; transition: rotate 120ms; }
[aria-expanded="true"] > .row .twisty svg { rotate: 90deg; }
:host(:dir(rtl)) .twisty svg { scale: -1 1; }
.text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.name { font-weight: 700; overflow-wrap: anywhere; unicode-bidi: plaintext; text-align: left; }
:host(:dir(rtl)) .name { text-align: right; }
.desc { font-size: 0.8125rem; color: var(--muted); overflow-wrap: anywhere; }
.edge-label { font-weight: 400; }
.empty { padding: 0.75rem; color: var(--muted); }
.live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (forced-colors: active) {
  [aria-selected="true"] > .row { background: Highlight; color: HighlightText; }
}
`;

const chevron =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

let lists = 0;

type Entry = {
  key: string;
  // A port is a source port (links start there); an input is a target port.
  kind: "node" | "port" | "input" | "edge";
  node: string;
  id: string;
  port?: string | null;
};

// <piperun-flow-list for="flow-id">: the flow as a tree, for keyboards and
// screen readers, sharing the canvas's selection. Each node is an item
// whose children are its links (grouped by port when it has several);
// arrow keys move and select, Space adds to the selection, Enter opens a
// node, Delete asks to delete, Alt and the arrow keys move the selected
// nodes, and L starts a link: move to the node to link to and press Enter
// (Escape stops); a node with several inputs lists them, and Enter on one
// ends the link there. Every edit goes through the flow, so the host hears
// about it from the flow's events.
export class PiperunFlowList extends HTMLElement {
  static observedAttributes = ["for", "label"];

  readonly #root: ShadowRoot;
  readonly #tree: HTMLUListElement;
  readonly #help: HTMLSpanElement;
  readonly #live: HTMLDivElement;
  readonly #prefix = `piperun-flow-list-${++lists}`;
  // The canvas shown, and the one set as the flow property (else the one
  // named by for, looked up on each connect).
  #flow: PiperunFlow | null = null;
  #given: PiperunFlow | null = null;
  #own: Partial<FlowLabels> = {};
  #entries: Entry[] = [];
  #focus = "";
  #open = new Set<string>();
  #linking: { source: string; port: string | null } | null = null;
  #shape = "";
  #onChange = () => this.#update();

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open" });
    adopt(this.#root, [baseCSS, css]);
    this.#root.innerHTML = `<ul role="tree" part="tree" aria-multiselectable="true" aria-describedby="help"></ul><span id="help" hidden></span><div class="live" aria-live="polite"></div>`;
    this.#tree = this.#root.querySelector("ul") as HTMLUListElement;
    this.#help = this.#root.querySelector("#help") as HTMLSpanElement;
    this.#live = this.#root.querySelector(".live") as HTMLDivElement;
    this.#tree.addEventListener("keydown", (e) => this.#key(e));
    this.#tree.addEventListener("click", (e) => this.#click(e));
    this.#tree.addEventListener("focusin", (e) => {
      const li = (e.target as Element).closest<HTMLElement>("[role=treeitem]");
      if (li?.dataset.key) this.#focus = li.dataset.key;
    });
  }

  // flow is the canvas the list shows: the element named by for, unless set.
  get flow(): PiperunFlow | null {
    return this.#flow ?? this.#given;
  }

  set flow(value: PiperunFlow | null) {
    this.#given = value ?? null;
    if (this.isConnected) this.#find();
  }

  get labels(): FlowLabels {
    return { ...flowLabels, ...(this.#flow?.labels ?? {}), ...this.#own };
  }

  set labels(value: Partial<FlowLabels> | null | undefined) {
    this.#own = { ...(value ?? {}) };
    this.#shape = "";
    this.#update();
  }

  connectedCallback(): void {
    upgrade(this, ["flow", "labels"]);
    this.#find();
    this.#update();
  }

  disconnectedCallback(): void {
    this.#bind(null);
  }

  attributeChangedCallback(name: string): void {
    if (!this.isConnected) return;
    if (name === "for") this.#find();
    this.#shape = "";
    this.#update();
  }

  #find(): void {
    if (this.#given) {
      this.#bind(this.#given);
      return;
    }
    const id = this.getAttribute("for");
    const root = this.getRootNode() as Document | ShadowRoot;
    const el = id ? root.getElementById?.(id) : null;
    this.#bind(el?.localName === "piperun-flow" ? (el as PiperunFlow) : null);
  }

  #bind(flow: PiperunFlow | null): void {
    if (this.#flow === flow) return;
    this.#flow?.removeEventListener("piperun-flow-change", this.#onChange);
    this.#flow?.removeEventListener("piperun-flow-select", this.#onChange);
    this.#flow = flow;
    this.#flow?.addEventListener("piperun-flow-change", this.#onChange);
    this.#flow?.addEventListener("piperun-flow-select", this.#onChange);
    this.#shape = "";
    this.#update();
  }

  #say(text: string): void {
    this.#live.textContent = "";
    requestAnimationFrame(() => {
      this.#live.textContent = text;
    });
  }

  // update draws the tree again when the flow's nodes, links or names
  // changed, and otherwise only marks the selection.
  #update(): void {
    const flow = this.#flow;
    const l = this.labels;
    this.#tree.setAttribute("aria-label", this.getAttribute("label") ?? l.list);
    this.#help.textContent = l.listHelp;
    const nodes = flow?.nodes ?? [];
    const edges = flow?.edges ?? [];
    const shape = JSON.stringify([
      nodes.map((n) => [n.id, n.label, n.description, n.ports]),
      edges,
      [...this.#open],
      l,
    ]);
    if (shape !== this.#shape) {
      this.#shape = shape;
      this.#draw(nodes, edges, l);
    }
    this.#mark();
  }

  #draw(nodes: FlowNode[], edges: FlowEdge[], l: FlowLabels): void {
    const had = this.#root.activeElement !== null;
    const names = new Map(nodes.map((n) => [n.id, n.label || n.id]));
    this.#entries = [];
    this.#tree.replaceChildren();
    if (nodes.length === 0) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = l.empty;
      this.#tree.append(li);
      return;
    }
    const item = (entry: Entry, level: number, name: string, desc: string, kids: HTMLElement[]) => {
      this.#entries.push(entry);
      const li = document.createElement("li");
      li.setAttribute("role", "treeitem");
      li.id = `${this.#prefix}-${this.#entries.length}`;
      li.dataset.key = entry.key;
      li.setAttribute("aria-level", String(level));
      li.tabIndex = -1;
      const row = document.createElement("span");
      row.className = "row";
      const twisty = document.createElement("span");
      twisty.className = "twisty";
      if (kids.length > 0) twisty.innerHTML = chevron;
      const text = document.createElement("span");
      text.className = "text";
      const n = document.createElement("span");
      n.className = "name";
      n.textContent = name;
      text.append(n);
      if (desc) {
        const d = document.createElement("span");
        d.className = "desc";
        d.textContent = desc;
        text.append(d);
      }
      row.append(twisty, text);
      li.append(row);
      if (kids.length > 0) {
        li.setAttribute("aria-expanded", String(this.#open.has(entry.key)));
        const group = document.createElement("ul");
        group.setAttribute("role", "group");
        group.append(...kids);
        li.append(group);
      }
      return li;
    };
    const edgeItem = (e: FlowEdge, level: number) =>
      item(
        { key: `e:${e.id}`, kind: "edge", node: e.source, id: e.id },
        level,
        fill(l.linkTo, { target: names.get(e.target) ?? e.target }),
        e.label ?? "",
        [],
      );
    for (const n of nodes) {
      const out = edges.filter((e) => e.source === n.id);
      const ports = n.ports.filter((p) => p.type === "source");
      const inputs = n.ports.filter((p) => p.type === "target" && p.connectable);
      let kids: HTMLElement[] = [];
      if (ports.length > 1) {
        const known = new Set(ports.map((p) => p.id));
        kids = ports.map((p, i) => {
          const mine = out.filter(
            (e) => (e.sourcePort ?? null) === p.id || (i === 0 && !known.has(e.sourcePort ?? null)),
          );
          return item(
            { key: `p:${n.id}:${p.id ?? ""}`, kind: "port", node: n.id, id: n.id, port: p.id },
            2,
            fill(l.linkPort, { port: p.label || n.label }),
            "",
            mine.map((e) => edgeItem(e, 3)),
          );
        });
      } else kids = out.map((e) => edgeItem(e, 2));
      // A node with several inputs lists them, so a link made from the
      // keyboard can end on any of them.
      if (inputs.length > 1)
        kids.unshift(
          ...inputs.map((p) =>
            item(
              { key: `i:${n.id}:${p.id ?? ""}`, kind: "input", node: n.id, id: n.id, port: p.id },
              2,
              fill(l.linkInput, { port: p.label || p.id || n.label }),
              "",
              [],
            ),
          ),
        );
      const li = item(
        { key: `n:${n.id}`, kind: "node", node: n.id, id: n.id },
        1,
        n.label || n.id,
        n.description,
        kids,
      );
      this.#tree.append(li);
    }
    if (!this.#entries.some((e) => e.key === this.#focus)) this.#focus = `n:${nodes[0]?.id ?? ""}`;
    if (had) this.#el(this.#focus)?.focus({ preventScroll: true });
  }

  #el(key: string): HTMLElement | null {
    return this.#tree.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
  }

  #mark(): void {
    const sel = this.#flow?.selection ?? { nodes: [], edges: [] };
    const nodes = new Set(sel.nodes);
    const edges = new Set(sel.edges);
    for (const li of this.#tree.querySelectorAll<HTMLElement>("[role=treeitem]")) {
      const key = li.dataset.key ?? "";
      const on =
        (key.startsWith("n:") && nodes.has(key.slice(2))) ||
        (key.startsWith("e:") && edges.has(key.slice(2)));
      li.setAttribute("aria-selected", String(on));
      li.tabIndex = key === this.#focus ? 0 : -1;
      li.toggleAttribute(
        "data-linking",
        !!this.#linking &&
          (key === `n:${this.#linking.source}` ||
            key === `p:${this.#linking.source}:${this.#linking.port ?? ""}`),
      );
    }
  }

  // visible are the items not inside a closed one, in order.
  #visible(): HTMLElement[] {
    return [...this.#tree.querySelectorAll<HTMLElement>("[role=treeitem]")].filter(
      (li) => !li.parentElement?.closest('[role=treeitem][aria-expanded="false"]'),
    );
  }

  #entry(key: string): Entry | undefined {
    return this.#entries.find((e) => e.key === key);
  }

  #moveTo(li: HTMLElement | undefined, how: "select" | "extend" | "focus"): void {
    if (!li?.dataset.key) return;
    this.#focus = li.dataset.key;
    li.focus();
    const entry = this.#entry(this.#focus);
    const flow = this.#flow;
    if (!entry || !flow) {
      this.#mark();
      return;
    }
    if (this.#linking) {
      this.#mark();
      return;
    }
    if (how !== "focus" && (entry.kind === "node" || entry.kind === "edge")) {
      const sel = flow.selection;
      const pick =
        entry.kind === "node"
          ? { nodes: [entry.id], edges: [] as string[] }
          : { nodes: [] as string[], edges: [entry.id] };
      flow.select(
        how === "extend"
          ? {
              nodes: [...new Set([...sel.nodes, ...pick.nodes])],
              edges: [...new Set([...sel.edges, ...pick.edges])],
            }
          : pick,
      );
    }
    flow.reveal(entry.node);
    this.#mark();
  }

  #toggle(entry: Entry): void {
    const flow = this.#flow;
    if (!flow || entry.kind === "port" || entry.kind === "input") return;
    const sel = flow.selection;
    const list = entry.kind === "node" ? sel.nodes : sel.edges;
    const next = list.includes(entry.id) ? list.filter((x) => x !== entry.id) : [...list, entry.id];
    flow.select(entry.kind === "node" ? { ...sel, nodes: next } : { ...sel, edges: next });
  }

  #expand(key: string, open: boolean): void {
    if (open) this.#open.add(key);
    else this.#open.delete(key);
    const li = this.#el(key);
    if (li?.hasAttribute("aria-expanded")) li.setAttribute("aria-expanded", String(open));
    this.#shape = "";
    this.#update();
  }

  #click(e: MouseEvent): void {
    const li = (e.target as Element).closest<HTMLElement>("[role=treeitem]");
    if (!li?.dataset.key) return;
    const entry = this.#entry(li.dataset.key);
    if (!entry) return;
    if ((e.target as Element).closest(".twisty") && li.hasAttribute("aria-expanded")) {
      this.#expand(entry.key, li.getAttribute("aria-expanded") !== "true");
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      this.#focus = entry.key;
      li.focus();
      this.#toggle(entry);
      return;
    }
    this.#moveTo(li, e.shiftKey ? "extend" : "select");
  }

  #key(e: KeyboardEvent): void {
    const flow = this.#flow;
    const li = (e.target as Element).closest<HTMLElement>("[role=treeitem]");
    if (!flow || !li?.dataset.key) return;
    const entry = this.#entry(li.dataset.key);
    if (!entry) return;
    const items = this.#visible();
    const i = items.indexOf(li);
    const rtl = getComputedStyle(this).direction === "rtl";
    const mod = e.ctrlKey || e.metaKey;
    const how = mod ? "focus" : e.shiftKey ? "extend" : "select";
    let k = e.key;
    if (e.altKey && k.startsWith("Arrow")) {
      e.preventDefault();
      const step = e.shiftKey ? 50 : 10;
      const d: Record<string, [number, number]> = {
        ArrowLeft: [rtl ? step : -step, 0],
        ArrowRight: [rtl ? -step : step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const [dx, dy] = d[k] ?? [0, 0];
      const ids = flow.selection.nodes;
      flow.moveBy(ids.length > 0 ? ids : entry.kind === "node" ? [entry.id] : [], dx, dy);
      return;
    }
    if (rtl && (k === "ArrowLeft" || k === "ArrowRight"))
      k = k === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    switch (k) {
      case "ArrowDown":
        e.preventDefault();
        this.#moveTo(items[i + 1], how);
        return;
      case "ArrowUp":
        e.preventDefault();
        this.#moveTo(items[i - 1], how);
        return;
      case "Home":
        e.preventDefault();
        this.#moveTo(items[0], how);
        return;
      case "End":
        e.preventDefault();
        this.#moveTo(items[items.length - 1], how);
        return;
      case "ArrowRight":
        e.preventDefault();
        if (li.getAttribute("aria-expanded") === "false") this.#expand(entry.key, true);
        else if (li.getAttribute("aria-expanded") === "true")
          this.#moveTo(li.querySelector<HTMLElement>("[role=treeitem]") ?? undefined, "focus");
        return;
      case "ArrowLeft": {
        e.preventDefault();
        if (li.getAttribute("aria-expanded") === "true") this.#expand(entry.key, false);
        else {
          const up = li.parentElement?.closest<HTMLElement>("[role=treeitem]");
          if (up) this.#moveTo(up, "focus");
        }
        return;
      }
      case " ":
        e.preventDefault();
        this.#toggle(entry);
        return;
      case "Enter":
        e.preventDefault();
        if (this.#linking) this.#finishLink(entry);
        else if (entry.kind === "node") flow.open(entry.id);
        else if (entry.kind === "edge") flow.select({ nodes: [], edges: [entry.id] });
        return;
      case "Escape":
        if (this.#linking) {
          e.preventDefault();
          e.stopPropagation();
          this.#linking = null;
          this.#say(this.labels.linkStopped);
          this.#mark();
        }
        return;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        flow.deleteSelection();
        return;
    }
    if (mod && (k === "a" || k === "A")) {
      e.preventDefault();
      flow.select({ nodes: flow.nodes.map((n) => n.id), edges: [] });
      return;
    }
    if (!mod && !e.altKey && (k === "l" || k === "L") && entry.kind !== "edge") {
      e.preventDefault();
      const node = flow.nodes.find((n) => n.id === entry.node);
      if (!node?.connectable || flow.readOnly) return;
      const port =
        entry.kind === "port"
          ? (entry.port ?? null)
          : (node.ports.find((p) => p.type === "source")?.id ?? null);
      this.#linking = { source: node.id, port };
      this.#say(fill(this.labels.linking, { name: node.label || node.id }));
      this.#mark();
    }
  }

  #finishLink(entry: Entry): void {
    const flow = this.#flow;
    const from = this.#linking;
    if (!flow || !from) return;
    const target = flow.nodes.find((n) => n.id === entry.node);
    if (!target) return;
    const inputs = target.ports.filter((p) => p.type === "target" && p.connectable);
    // Several inputs and none chosen: open the node at its inputs and ask.
    if (entry.kind !== "input" && inputs.length > 1) {
      const key = `n:${target.id}`;
      if (!this.#open.has(key)) this.#expand(key, true);
      const first = this.#el(`i:${target.id}:${inputs[0]?.id ?? ""}`);
      if (first) {
        this.#focus = first.dataset.key ?? this.#focus;
        first.focus();
        this.#mark();
      }
      this.#say(fill(this.labels.linkChoose, { name: target.label || target.id }));
      return;
    }
    const why = flow.connect({
      source: from.source,
      target: target.id,
      sourcePort: from.port,
      targetPort: entry.kind === "input" ? (entry.port ?? null) : (inputs[0]?.id ?? null),
    });
    if (why !== null) {
      if (why) this.#say(why);
      return;
    }
    const source = flow.nodes.find((n) => n.id === from.source);
    this.#linking = null;
    this.#say(
      fill(this.labels.linked, {
        source: source?.label || from.source,
        target: target.label || target.id,
      }),
    );
    this.#mark();
  }
}
