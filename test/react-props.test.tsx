import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../src/index";
import "../src/flow/index";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// React 19 sets a prop on a custom element as a property when the element
// has one by that name, and as an attribute otherwise. A property with a
// getter and no setter makes that assignment throw, so every prop the JSX
// types offer must either not be a property or be one that can be set.

type Prop = { name: string; type: string };

// balanced reads from text[at], an opening bracket, to its closing one,
// and answers what lies between and where it ends. The > of => opens nothing.
function balanced(text: string, at: number): [string, number] {
  const close: Record<string, string> = { "{": "}", "(": ")", "[": "]", "<": ">" };
  const stack: string[] = [];
  for (let i = at; i < text.length; i++) {
    const c = text[i] as string;
    if (c === ">" && text[i - 1] === "=") continue;
    if (close[c]) stack.push(close[c]);
    else if (c === stack.at(-1)) {
      stack.pop();
      if (!stack.length) return [text.slice(at + 1, i), i + 1];
    }
  }
  throw new Error("unbalanced brackets in the JSX types");
}

// members splits a type literal's body at its top-level semicolons.
function members(body: string): Prop[] {
  const out: Prop[] = [];
  let depth = 0;
  let from = 0;
  const take = (to: number) => {
    const m = /^\s*(?:"([^"]+)"|([A-Za-z_$][\w$]*))\??:\s*([\s\S]+?)\s*$/.exec(
      body.slice(from, to),
    );
    if (m)
      out.push({ name: (m[1] ?? m[2]) as string, type: (m[3] as string).replace(/\s+/g, " ") });
    from = to + 1;
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === ">" && body[i - 1] === "=") continue;
    if (c === "{" || c === "(" || c === "[" || c === "<") depth++;
    else if (c === "}" || c === ")" || c === "]" || c === ">") depth--;
    else if (c === ";" && depth === 0) take(i);
  }
  take(body.length);
  return out;
}

// typedProps reads each element's own props from the JSX types: the second
// argument of each PiperunProps<…> in PiperunElements.
function typedProps(): Map<string, Prop[]> {
  const text = readFileSync(join(import.meta.dirname, "../src/react/elements.ts"), "utf8");
  const at = text.indexOf("export type PiperunElements = {");
  if (at < 0) throw new Error("no PiperunElements in the JSX types");
  const [body] = balanced(text, text.indexOf("{", at));
  const out = new Map<string, Prop[]>();
  for (const m of body.matchAll(/"(piperun-[a-z-]+)": PiperunProps</g)) {
    const [args] = balanced(body, (m.index ?? 0) + m[0].length - 1);
    const brace = args.indexOf("{");
    out.set(m[1] as string, brace < 0 ? [] : members(balanced(args, brace)[0]));
  }
  return out;
}

const props = typedProps();
// The props React hands to the element as listeners, not as values.
const listener = (name: string) => name.startsWith("on");

// descriptor finds where a property is declared on an element.
function descriptor(el: object, name: string): PropertyDescriptor | undefined {
  for (let o: object | null = el; o; o = Object.getPrototypeOf(o)) {
    const d = Object.getOwnPropertyDescriptor(o, name);
    if (d) return d;
  }
  return undefined;
}

// A value of each typed prop's type, for React to set.
const samples: Record<string, unknown> = {
  string: "a",
  number: 1,
  boolean: true,
  "boolean | null": true,
  "number | string": 2,
  "number[]": [0, 1],
  "[number, number]": [0, 1],
  "Line[]": [],
  "(v: number) => string": (v: number) => String(v),
  "(seconds: number) => string": (s: number) => String(s),
  ButtonVariant: "primary",
  '"small"': "small",
  '"button" | "submit" | "reset"': "button",
  '"chip" | "box"': "box",
  '"source" | "target"': "target",
  '"start" | "end" | "top" | "bottom"': "top",
  '"pan" | "zoom" | "page"': "zoom",
  '"always" | "wide" | "none"': "wide",
  IconName: "search",
  FileKind: "dir",
  Mode: "source",
  QrLevel: "M",
  SelectLook: "button",
  SkeletonShape: "block",
  SelectTone: "done",
  FlowDirection: "column",
  "FlowEdge[]": [],
  FlowSelection: { nodes: [], edges: [] },
  "Partial<FlowLabels>": {},
  "Partial<DatePickerLabels>": {},
  "Partial<TerminalLabels>": {},
  "Partial<MarkdownLabels>": {},
  'PiperunFlow["refuse"]': () => null,
  "PiperunFlow | null": null,
  MarkdownContext: {},
  ImageSigner: async (src: string) => src,
  "Record<string, MarkdownRenderer>": {},
  SnippetLoader: async () => null,
};

afterEach(async () => {
  await act(async () => {
    document.body.innerHTML = "";
  });
});

describe("the props the JSX types offer", () => {
  it("reads every element from the types", () => {
    expect(props.size).toBeGreaterThan(20);
    for (const tag of props.keys()) expect(customElements.get(tag), tag).toBeDefined();
  });

  for (const [tag, list] of props) {
    for (const { name, type } of list.filter((p) => !listener(p.name))) {
      it(`${tag} takes ${name} from React`, async () => {
        const el = document.createElement(tag);
        if (name in el) {
          const d = descriptor(el, name);
          expect(d?.set !== undefined || d?.writable === true, `${tag}.${name} has no setter`).toBe(
            true,
          );
        }
        expect(type in samples, `no sample value for ${type}`).toBe(true);
        // a flag is set both ways, as each is taken away differently
        const values = type.startsWith("boolean") ? [true, false] : [samples[type]];
        for (const value of values) {
          const box = document.createElement("div");
          document.body.append(box);
          const root = createRoot(box);
          await act(async () => root.render(createElement(tag, { [name]: value })));
          await act(async () => root.render(createElement(tag, {})));
          // taken away, the prop leaves the attribute as on an element never given it
          const fresh = document.createElement(tag);
          box.append(fresh);
          expect(box.querySelector(tag)?.getAttribute(name), `${name}=${value}`).toBe(
            fresh.getAttribute(name),
          );
          await act(async () => root.unmount());
        }
      });
    }
  }
});

async function render(node: ReturnType<typeof createElement>) {
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  await act(async () => root.render(node));
  return root;
}

describe("a field outside its form in JSX", () => {
  for (const tag of ["piperun-search", "piperun-select", "piperun-editor"]) {
    it(`${tag} takes the form's id, and lets it go`, async () => {
      const form = document.createElement("form");
      form.id = "outside";
      document.body.append(form);
      const root = await render(createElement(tag, { form: "outside", name: "q", id: "f" }));
      const el = document.getElementById("f") as HTMLElement & { form: HTMLFormElement | null };
      expect(el.getAttribute("form")).toBe("outside");
      expect(el.form).toBe(form);
      await act(async () => root.render(createElement(tag, { name: "q", id: "f" })));
      expect(el.hasAttribute("form")).toBe(false);
      expect(el.form).toBe(null);
    });
  }
});

describe("a flow's handles and direction in JSX", () => {
  it("sets a handle's type, port and side, and the flow's direction", async () => {
    const root = await render(
      createElement(
        "piperun-flow",
        { direction: "column", id: "flow" },
        createElement(
          "div",
          { "data-id": "a" },
          createElement("piperun-flow-handle", {
            id: "h",
            type: "target",
            port: "in",
            side: "top",
          }),
        ),
      ),
    );
    const flow = document.getElementById("flow") as HTMLElement & { direction: string };
    const handle = document.getElementById("h") as HTMLElement & {
      type: string;
      port: string | null;
      side: string | null;
    };
    expect(flow.getAttribute("direction")).toBe("column");
    expect(flow.direction).toBe("column");
    expect([handle.type, handle.port, handle.side]).toEqual(["target", "in", "top"]);
    expect(handle.dataset.side).toBe("top");
    await act(async () =>
      root.render(
        createElement(
          "piperun-flow",
          { id: "flow" },
          createElement(
            "div",
            { "data-id": "a" },
            createElement("piperun-flow-handle", { id: "h" }),
          ),
        ),
      ),
    );
    expect(flow.direction).toBe("row");
    expect([handle.type, handle.port, handle.side]).toEqual(["source", null, null]);
  });
});
