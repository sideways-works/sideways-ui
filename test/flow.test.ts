import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fill,
  layout,
  type PiperunFlow,
  type PiperunFlowList,
  type PiperunFlowPanel,
} from "../src/flow/index";
import { percent } from "../src/flow/labels";
import { layout as place } from "../src/flow/layout";

const frame = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.dir = "";
});

describe("layout", () => {
  const nodes = [
    { id: "a", width: 100, height: 40 },
    { id: "b", width: 100, height: 40 },
    { id: "c", width: 100, height: 40 },
  ];
  const edges = [
    { source: "a", target: "b" },
    { source: "a", target: "c" },
  ];

  it("places every node the same way each time", () => {
    const one = place(nodes, edges, { all: true });
    const two = place(nodes, edges, { all: true });
    expect(one).toEqual(two);
    expect(one.map((p) => p.id)).toEqual(["a", "b", "c"]);
    const at = Object.fromEntries(one.map((p) => [p.id, p]));
    expect(at.b?.x).toBeGreaterThan((at.a?.x ?? 0) + 100);
  });

  it("runs down the page in a column", () => {
    const at = Object.fromEntries(
      place(nodes, edges, { all: true, direction: "column" }).map((p) => [p.id, p]),
    );
    expect(at.b?.y).toBeGreaterThan((at.a?.y ?? 0) + 40);
  });

  it("places only new nodes, beside a placed neighbour, covering nothing", () => {
    const placed = [
      { id: "a", width: 100, height: 40, x: 500, y: 300 },
      { id: "b", width: 100, height: 40, x: 700, y: 300 },
      { id: "c", width: 100, height: 40 },
    ];
    const out = place(placed, edges);
    expect(out.map((p) => p.id)).toEqual(["c"]);
    const c = out[0];
    expect(c?.x).toBeGreaterThan(600);
    const b = { x: 700, y: 300, width: 100, height: 40 };
    const covers =
      (c?.x ?? 0) < b.x + b.width &&
      b.x < (c?.x ?? 0) + 100 &&
      (c?.y ?? 0) < b.y + b.height &&
      b.y < (c?.y ?? 0) + 40;
    expect(covers).toBe(false);
  });

  it("puts a node with no links below the placed ones", () => {
    const out = place(
      [
        { id: "a", width: 100, height: 40, x: 0, y: 0 },
        { id: "z", width: 100, height: 40 },
      ],
      [],
    );
    expect(out[0]?.y).toBeGreaterThanOrEqual(40);
  });

  it("is reachable from the entry without loading the canvas", async () => {
    expect(await layout(nodes, edges, { all: true })).toEqual(place(nodes, edges, { all: true }));
  });
});

describe("labels", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(fill("{name} moved to {x}, {y} {z}", { name: "build", x: 1, y: 2 })).toBe(
      "build moved to 1, 2 {z}",
    );
  });

  it("writes the zoom in the page's language", () => {
    expect(percent(1, "en")).toBe("100%");
    expect(percent(1.5, "de").replace(/\s/g, " ")).toBe("150 %");
  });
});

async function mount(html: string, edges = [{ id: "ab", source: "a", target: "b" }]) {
  document.body.innerHTML = html;
  const flow = document.querySelector("piperun-flow") as PiperunFlow;
  flow.edges = edges;
  await frame();
  await frame();
  return flow;
}

const two = `<piperun-flow id="f">
  <div data-id="a" data-x="0" data-y="0" data-label="Alpha"><piperun-flow-handle type="source"></piperun-flow-handle></div>
  <div data-id="b" data-x="300" data-y="0" data-description="the second">Beta <piperun-flow-handle type="target"></piperun-flow-handle><piperun-flow-handle type="source" port="ok" label="On success"></piperun-flow-handle></div>
</piperun-flow>`;

const record = (el: EventTarget, types: string[]) => {
  const seen: { type: string; detail: unknown }[] = [];
  for (const t of types)
    el.addEventListener(t, (e) => seen.push({ type: t, detail: (e as CustomEvent).detail }));
  return seen;
};

describe("piperun-flow", () => {
  it("reads its nodes from the children", async () => {
    const flow = await mount(two);
    const nodes = flow.nodes;
    expect(nodes.map((n) => [n.id, n.label, n.x, n.placed])).toEqual([
      ["a", "Alpha", 0, true],
      ["b", "Beta", 300, true],
    ]);
    expect(nodes[1]?.description).toBe("the second");
    expect(nodes[1]?.ports).toEqual([
      { id: null, type: "target", label: "", connectable: true },
      { id: "ok", type: "source", label: "On success", connectable: true },
    ]);
  });

  it("marks its handles with the connection contract", async () => {
    const flow = await mount(two);
    const h = flow.querySelector('[port="ok"]') as HTMLElement;
    expect([...h.classList]).toEqual(
      expect.arrayContaining(["piperun-flow__handle", "source", "connectable", "connectableend"]),
    );
    expect(h.dataset.id).toBe(`${flow.flowId}-b-ok-source`);
    expect(h.dataset.nodeid).toBe("b");
    expect(h.dataset.handlepos).toBe("right");
    expect(h.dataset.side).toBe("end");
  });

  it("sends every change as plain JSON", async () => {
    const flow = await mount(two);
    const seen = record(flow, [
      "piperun-flow-select",
      "piperun-flow-move",
      "piperun-flow-connect",
      "piperun-flow-delete",
      "piperun-flow-open",
      "piperun-flow-layout",
    ]);
    flow.select({ nodes: ["a"] });
    expect(flow.moveBy(["a"], 10, 5)).toBe(true);
    expect(flow.connect({ source: "a", target: "b", sourcePort: null, targetPort: null })).toBe(
      null,
    );
    flow.deleteSelection();
    flow.open("b");
    await flow.layout({ all: true });
    expect(seen.map((s) => s.type)).toEqual([
      "piperun-flow-select",
      "piperun-flow-move",
      "piperun-flow-connect",
      "piperun-flow-delete",
      "piperun-flow-open",
      "piperun-flow-layout",
    ]);
    for (const s of seen) expect(JSON.parse(JSON.stringify(s.detail))).toEqual(s.detail);
    expect(seen[1]?.detail).toEqual({ nodes: [{ id: "a", x: 10, y: 5 }] });
    expect(seen[3]?.detail).toEqual({ nodes: ["a"], edges: [] });
  });

  it("puts a move back when the host cancels it", async () => {
    const flow = await mount(two);
    flow.addEventListener("piperun-flow-move", (e) => e.preventDefault());
    expect(flow.moveBy(["a"], 50, 0)).toBe(false);
    expect(flow.nodes[0]?.x).toBe(0);
  });

  it("keeps a moved node where it went until the host writes a position", async () => {
    const flow = await mount(two);
    flow.moveBy(["a"], 40, 0);
    flow.querySelector('[data-id="b"]')?.setAttribute("data-label", "Beta two");
    await frame();
    await frame();
    expect(flow.nodes[0]?.x).toBe(40);
    flow.querySelector('[data-id="a"]')?.setAttribute("data-x", "7");
    await frame();
    await frame();
    expect(flow.nodes[0]?.x).toBe(7);
  });

  it("refuses links the host refuses, saying why", async () => {
    const flow = await mount(two);
    flow.refuse = (c) => (c.target === "a" ? "Nothing links into a trigger." : undefined);
    const seen = record(flow, ["piperun-flow-connect"]);
    expect(flow.connect({ source: "b", target: "a", sourcePort: "ok", targetPort: null })).toBe(
      "Nothing links into a trigger.",
    );
    expect(seen).toHaveLength(0);
  });

  it("shows a selection set by the host without sending one", async () => {
    const flow = await mount(two);
    const seen = record(flow, ["piperun-flow-select"]);
    flow.selection = { nodes: ["b"], edges: ["ab"] };
    expect(flow.selection).toEqual({ nodes: ["b"], edges: ["ab"] });
    expect(flow.querySelector('[data-id="b"]')?.hasAttribute("data-selected")).toBe(true);
    expect(seen).toHaveLength(0);
  });

  it("changes nothing when read only", async () => {
    const flow = await mount(two);
    flow.setAttribute("readonly", "");
    flow.select({ nodes: ["a"] });
    expect(flow.moveBy(["a"], 5, 5)).toBe(false);
    expect(flow.deleteSelection()).toBe(false);
    expect(flow.connect({ source: "a", target: "b", sourcePort: null, targetPort: null })).toBe("");
  });

  it("places nodes without a position and tells the host where", async () => {
    const seen = record(document, ["piperun-flow-layout"]);
    const flow = await mount(`<piperun-flow>
      <div data-id="a" data-x="0" data-y="0">A</div>
      <div data-id="b">B</div>
    </piperun-flow>`);
    await vi.waitFor(() => expect(flow.nodes.every((n) => n.placed)).toBe(true));
    expect(seen).toHaveLength(1);
    expect(seen[0]?.detail).toMatchObject({ all: false, nodes: [{ id: "b" }] });
  });

  it("names its canvas and controls from the labels", async () => {
    const flow = await mount(two);
    flow.labels = { canvas: "Leinwand", zoomIn: "Vergrößern" };
    const root = flow.shadowRoot as ShadowRoot;
    expect(root.querySelector(".viewport")?.getAttribute("aria-label")).toBe("Leinwand");
    expect(root.querySelector('[data-do="in"]')?.getAttribute("aria-label")).toBe("Vergrößern");
    flow.setAttribute("label", "Pipeline");
    expect(root.querySelector(".viewport")?.getAttribute("aria-label")).toBe("Pipeline");
  });

  it("names a button that shows a word by that word, and renames every button at once", async () => {
    const flow = await mount(two);
    const root = flow.shadowRoot as ShadowRoot;
    const fit = root.querySelector('[data-do="fit"]') as HTMLElement;
    const reset = root.querySelector('[data-do="reset"]') as HTMLElement;
    expect(fit.hasAttribute("aria-label")).toBe(false);
    expect(fit.textContent).toBe("Fit");
    expect(fit.title).toBe("Show the whole flow");
    expect(reset.getAttribute("aria-label")).toBe("100%, back to 100%");
    // The zoom stays at 100%: only the words change.
    flow.labels = {
      zoomIn: "Vergrößern",
      fit: "Einpassen",
      fitLabel: "Den ganzen Ablauf zeigen",
      zoomReset: "{zoom}, zurück auf 100 %",
    };
    expect(fit.textContent).toBe("Einpassen");
    expect(fit.hasAttribute("aria-label")).toBe(false);
    expect(fit.title).toBe("Den ganzen Ablauf zeigen");
    expect(reset.getAttribute("aria-label")).toBe("100%, zurück auf 100 %");
    expect(reset.getAttribute("aria-label")?.startsWith(reset.textContent ?? "-")).toBe(true);
    expect(root.querySelector('[data-do="in"]')?.getAttribute("aria-label")).toBe("Vergrößern");
  });

  it("tells the host every node's size with a bubbling change", async () => {
    const flow = await mount(two);
    const seen: unknown[] = [];
    document.body.addEventListener("piperun-flow-change", (e) => seen.push(e.detail));
    flow.labels = {};
    expect(seen.at(-1)).toEqual({
      nodes: [
        { id: "a", width: expect.any(Number), height: expect.any(Number) },
        { id: "b", width: expect.any(Number), height: expect.any(Number) },
      ],
    });
  });

  it("lets go of the window when it leaves the page in the middle of a box", async () => {
    const flow = await mount(two);
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const timers = vi.spyOn(window, "clearTimeout");
    try {
      const vp = flow.shadowRoot?.querySelector(".viewport") as HTMLElement;
      vp.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, composed: true, shiftKey: true, button: 0 }),
      );
      const added = add.mock.calls.filter(([t]) => t === "mousemove" || t === "mouseup");
      expect(added.map(([t]) => t).sort()).toEqual(["mousemove", "mouseup"]);
      flow.remove();
      for (const [type, fn] of added)
        expect(remove.mock.calls.some(([t, f]) => t === type && f === fn)).toBe(true);
      expect(timers).toHaveBeenCalled();
    } finally {
      add.mockRestore();
      remove.mockRestore();
      timers.mockRestore();
    }
  });

  it("sends nothing for a gesture that ends after it left the page", async () => {
    const flow = await mount(two);
    const seen = record(flow, ["piperun-flow-move", "piperun-flow-select"]);
    flow.remove();
    expect(flow.moveBy(["a"], 10, 0)).toBe(false);
    expect(seen).toEqual([]);
  });
});

describe("piperun-flow-list", () => {
  const tree = async () => {
    const flow = await mount(
      `${two}<piperun-flow-list for="f"></piperun-flow-list>`.replace(
        '<piperun-flow id="f">',
        '<piperun-flow id="f"><div data-id="c" data-x="0" data-y="200">Gamma</div>',
      ),
    );
    const list = document.querySelector("piperun-flow-list") as PiperunFlowList;
    await frame();
    const root = list.shadowRoot as ShadowRoot;
    const item = (key: string) => root.querySelector(`[data-key="${key}"]`) as HTMLElement;
    const key = (k: string, init: KeyboardEventInit = {}) =>
      (root.activeElement ?? item("n:c")).dispatchEvent(
        new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, ...init }),
      );
    return { flow, list, root, item, key };
  };

  it("is a tree of the nodes and their links", async () => {
    const { root, item } = await tree();
    expect(root.querySelector("[role=tree]")?.getAttribute("aria-multiselectable")).toBe("true");
    const names = [...root.querySelectorAll("[aria-level='1'] > .row .name")].map(
      (n) => n.textContent,
    );
    expect(names).toEqual(["Gamma", "Alpha", "Beta"]);
    expect(item("n:a").getAttribute("aria-expanded")).toBe("false");
    expect(item("e:ab")).toBeTruthy();
  });

  it("selects with the arrows, adds with Space and deletes", async () => {
    const { flow, item, key } = await tree();
    const seen = record(flow, ["piperun-flow-select", "piperun-flow-delete"]);
    item("n:c").focus();
    key("ArrowDown");
    expect(flow.selection.nodes).toEqual(["a"]);
    expect(item("n:a").getAttribute("aria-selected")).toBe("true");
    key("ArrowDown", { ctrlKey: true });
    expect(flow.selection.nodes).toEqual(["a"]);
    key(" ");
    expect(flow.selection.nodes).toEqual(["a", "b"]);
    key(" ");
    expect(flow.selection.nodes).toEqual(["a"]);
    key(" ");
    key("Delete");
    expect(seen.at(-1)).toEqual({
      type: "piperun-flow-delete",
      detail: { nodes: ["a", "b"], edges: [] },
    });
  });

  it("opens a node's links and moves its nodes", async () => {
    const { flow, item, key } = await tree();
    const seen = record(flow, ["piperun-flow-move"]);
    item("n:a").focus();
    key("ArrowRight");
    expect(item("n:a").getAttribute("aria-expanded")).toBe("true");
    key("ArrowRight");
    expect((item("e:ab").getRootNode() as ShadowRoot).activeElement).toBe(item("e:ab"));
    key("ArrowLeft");
    key("ArrowLeft");
    expect(item("n:a").getAttribute("aria-expanded")).toBe("false");
    key("ArrowDown", { altKey: true });
    expect(seen.at(-1)?.detail).toEqual({ nodes: [{ id: "a", x: 0, y: 10 }] });
  });

  it("keeps a flow set as a property when it moves in the page", async () => {
    const flow = await mount(two);
    const list = document.createElement("piperun-flow-list") as PiperunFlowList;
    list.flow = flow;
    document.body.append(list);
    const root = list.shadowRoot as ShadowRoot;
    const names = () => [...root.querySelectorAll("[aria-level='1'] > .row .name")].length;
    expect(names()).toBe(2);
    const box = document.createElement("div");
    document.body.append(box);
    box.append(list);
    document.body.append(list);
    expect(list.flow).toBe(flow);
    expect(names()).toBe(2);
    // One redraw per change: the listeners came back once, not twice.
    const draw = vi.spyOn(root.querySelector("[role=tree]") as HTMLElement, "replaceChildren");
    flow.insertAdjacentHTML("beforeend", '<div data-id="c" data-x="0" data-y="200">Gamma</div>');
    await frame();
    await frame();
    expect(names()).toBe(3);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("links to the input the reader chooses", async () => {
    const flow = await mount(
      `<piperun-flow id="f">
        <div data-id="a" data-x="0" data-y="0" data-label="Alpha"><piperun-flow-handle type="source"></piperun-flow-handle></div>
        <div data-id="j" data-x="300" data-y="0" data-label="Join">
          <piperun-flow-handle type="target" port="left" label="Left"></piperun-flow-handle>
          <piperun-flow-handle type="target" port="right" label="Right"></piperun-flow-handle>
          <piperun-flow-handle type="target" port="off" label="Off" disabled></piperun-flow-handle>
        </div>
      </piperun-flow><piperun-flow-list for="f"></piperun-flow-list>`,
      [],
    );
    const list = document.querySelector("piperun-flow-list") as PiperunFlowList;
    await frame();
    const root = list.shadowRoot as ShadowRoot;
    const item = (key: string) => root.querySelector(`[data-key="${key}"]`) as HTMLElement;
    const key = (k: string) =>
      (root.activeElement as HTMLElement).dispatchEvent(
        new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true }),
      );
    const seen = record(flow, ["piperun-flow-connect"]);
    expect(item("i:j:left")).toBeTruthy();
    expect(item("i:j:off")).toBeNull();
    item("n:a").focus();
    key("l");
    key("ArrowDown");
    // Enter on the node asks which input, and moves to the first.
    key("Enter");
    expect(seen).toEqual([]);
    expect(item("n:j").getAttribute("aria-expanded")).toBe("true");
    expect(root.activeElement).toBe(item("i:j:left"));
    key("ArrowDown");
    key("Enter");
    expect(seen.at(-1)?.detail).toEqual({
      source: "a",
      target: "j",
      sourcePort: null,
      targetPort: "right",
    });
  });

  it("links two nodes with L and Enter, and Escape stops", async () => {
    const { flow, item, key } = await tree();
    const seen = record(flow, ["piperun-flow-connect"]);
    item("n:a").focus();
    key("l");
    expect(item("n:a").hasAttribute("data-linking")).toBe(true);
    key("Escape");
    expect(item("n:a").hasAttribute("data-linking")).toBe(false);
    key("l");
    key("ArrowDown");
    key("ArrowDown");
    key("Enter");
    expect(seen.at(-1)?.detail).toEqual({
      source: "a",
      target: "b",
      sourcePort: null,
      targetPort: null,
    });
  });
});

describe("piperun-flow-panel", () => {
  it("docks on a wide screen and closes as the reader would", async () => {
    document.body.innerHTML = `<piperun-flow-panel open label="build" close-label="Schließen"><p>x</p></piperun-flow-panel>`;
    const panel = document.querySelector("piperun-flow-panel") as PiperunFlowPanel;
    const root = panel.shadowRoot as ShadowRoot;
    expect(root.querySelector(".panel")?.getAttribute("role")).toBe("complementary");
    expect(root.querySelector("h2")?.textContent).toBe("build");
    const close = root.querySelector(".close") as HTMLButtonElement;
    expect(close.getAttribute("aria-label")).toBe("Schließen");
    const seen = record(panel, ["piperun-close"]);
    close.click();
    expect(panel.open).toBe(false);
    expect(seen).toHaveLength(1);
  });

  it("is a sheet below its breakpoint", async () => {
    document.body.innerHTML = `<piperun-flow-panel breakpoint="4000" label="build"><button>Go</button></piperun-flow-panel>`;
    const panel = document.querySelector("piperun-flow-panel") as PiperunFlowPanel;
    panel.show();
    const dialog = panel.shadowRoot?.querySelector("dialog") as HTMLDialogElement;
    expect(panel.hasAttribute("data-sheet")).toBe(true);
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector(".panel")).toBeTruthy();
    panel.close();
    expect(dialog.open).toBe(false);
  });
});
