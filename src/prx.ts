// The look of prx pages: initPrx maps prx's element kinds to Sideways UI's
// elements and tokens, and sets it as the adapter every prx page draws
// with. Import the package (which defines the elements) and link its
// stylesheet first. A kind this leaves out draws as prx's plain HTML; an
// app's own components take the place of any.
//
// It also holds both ends of a plugin's own UI in a sandboxed frame:
// piperun-plugin-frame mounts the UI in the host's page and answers it over
// prx's bridge, and initPrxFrame gives the UI inside the frame the host's
// look, live.
import {
  type Adapter,
  type Draw,
  type DrawContext,
  h,
  type Kind,
  type Node,
  plain,
  setAdapter,
} from "@sideways-works/prx";
import type { Context, Host } from "@sideways-works/prx/bridge";
import { define } from "./base";
import type { EditorLabels } from "./editor/labels";
import { PiperunPluginFrame } from "./plugin-frame";

export { PiperunPluginFrame, type PluginFrameEvents } from "./plugin-frame";

export type PrxOptions = {
  // components draw kinds in the app's own way, in place of these
  components?: Partial<Record<Kind, Draw>>;
  // tokens are values for the custom properties of tokens.css, set on
  // each page's root, by name with or without its leading dashes
  tokens?: Record<string, string>;
  theme?: "light" | "dark" | "auto";
  // closeLabel names a dialog's close button in the page's language
  // ("Close" unless set)
  closeLabel?: string;
  // editorLabels are the words of a markdown field's editor in the page's
  // language (English unless set)
  editorLabels?: Partial<EditorLabels>;
};

// The close button's name on every dialog the adapter draws.
let closeLabel = "";
// The words of every markdown field's editor the adapter draws.
let editorLabels: Partial<EditorLabels> | undefined;

// The tones a prx button takes, as the button's variants.
const variants: Record<string, string> = { primary: "primary", danger: "danger", quiet: "quiet" };

const button: Draw = (n, ctx) => {
  const pending = ctx.state.pressed[n.k] !== undefined;
  const b = h(
    "piperun-button",
    {
      variant: variants[n.p?.tone ?? ""] ?? "secondary",
      type: n.p?.submit ? "submit" : "button",
      disabled: !!n.p?.disabled,
      busy: pending,
      icon: n.p?.icon,
    },
    ctx.text(n.p?.text),
  );
  if (!n.p?.submit) b.addEventListener("click", () => n.p?.on && ctx.press(n.k, n.p.on, n.p.arg));
  return b;
};

const status: Draw = (n, ctx) =>
  h("piperun-status", {
    status: n.p?.status,
    shape: n.p?.shape === "box" ? "box" : "chip",
    label: ctx.text(n.p?.text),
  });

const empty: Draw = (n, ctx) => {
  const e = h("piperun-empty", {}, ctx.text(n.p?.text));
  const hint = ctx.text(n.p?.hint);
  if (hint) e.append(h("p", {}, hint));
  e.append(...ctx.children(n));
  return e;
};

const loading: Draw = (n, ctx) => h("piperun-empty", { loading: true }, ctx.text(n.p?.text));

const markdown: Draw = (n, ctx) => {
  const label = ctx.text(n.p?.text);
  return h("piperun-markdown", {
    source: ctx.text(n.p?.value),
    inline: !label,
    "aria-label": label || undefined,
  });
};

const glyph: Draw = (n) => h("piperun-icon", { name: n.p?.icon });

const spark: Draw = (n, ctx) =>
  h("piperun-spark", {
    label: ctx.text(n.p?.text),
    values: (n.p?.series?.[0]?.y ?? []).join(" "),
  });

// palette colours a chart's lines, one token each, in order.
const palette = ["var(--run)", "var(--pass)", "var(--fail)", "var(--ask)"];

const chart: Draw = (n, ctx) => {
  const c = h("piperun-chart", { label: ctx.text(n.p?.text) }) as HTMLElement & {
    x?: number[];
    lines?: { label: string; values: number[]; color: string }[];
  };
  const series = n.p?.series ?? [];
  c.x = series[0]?.x ?? [];
  c.lines = series.map((s, i) => ({
    label: ctx.text(s.label),
    values: s.y,
    color: palette[i % palette.length] ?? "fg",
  }));
  return c;
};

const dialog: Draw = (n, ctx) => {
  const open = ctx.raw(n.p?.value);
  const d = h("piperun-dialog", {
    label: ctx.text(n.p?.text),
    open: open === true || open === "true",
    "close-label": closeLabel || undefined,
  });
  d.append(...ctx.children(n));
  d.addEventListener("piperun-close", () => n.p?.on && ctx.press(n.k, n.p.on));
  return d;
};

const tabs: Draw = (n, ctx: DrawContext) => {
  const now = ctx.state.chosen[n.k]?.value ?? String(ctx.raw(n.p?.value) ?? "");
  const t = h("piperun-tabs", { selected: now });
  for (const tab of n.c ?? []) {
    const name = tab.k.slice(tab.k.lastIndexOf("/") + 1);
    t.append(h("button", { slot: "tab", value: name }, ctx.text(tab.p?.text)));
    // the chosen tab's panel is drawn; the others wait until they are
    t.append(
      name === now ? panel(tab, name, ctx) : h("section", { slot: "panel", "data-tab": name }),
    );
  }
  t.addEventListener("piperun-select", (e) => {
    const value = (e as CustomEvent<{ value: string }>).detail.value;
    if (n.p?.on) ctx.choose(n.k, n.p.on, value);
  });
  return t;
};

function panel(tab: Node, name: string, ctx: DrawContext): HTMLElement {
  const s = h("section", { slot: "panel", "data-tab": name });
  s.append(...ctx.children(tab));
  return s;
}

// field draws a field by its input: markdown in piperun-editor, several
// lines in a textarea, anything else (text, number) in an input of that
// type. The starting value stays the control's default, so a form's reset
// goes back to it.
const field: Draw = (n, ctx) => {
  const kind = n.p?.input || "text";
  const value = String(ctx.raw(n.p?.value) ?? "");
  const attrs = {
    name: n.p?.name,
    required: !!n.p?.required,
    placeholder: ctx.text(n.p?.placeholder) || undefined,
  };
  let control: HTMLElement;
  if (kind === "markdown") {
    const editor = h("piperun-editor", { ...attrs, value }) as HTMLElement & {
      labels: Partial<EditorLabels>;
    };
    if (editorLabels) editor.labels = editorLabels;
    control = editor;
  } else if (kind === "multiline") {
    control = h("textarea", attrs, value);
  } else {
    const input = h("input", { ...attrs, type: kind }) as HTMLInputElement;
    input.value = value;
    control = input;
  }
  return h(
    "piperun-field",
    { label: ctx.text(n.p?.text), hint: ctx.text(n.p?.hint) || undefined },
    control,
  );
};

// table puts prx's plain table into Sideways UI's, which lays its rows out
// as cards on a phone.
const table =
  (kind: "table" | "data"): Draw =>
  (n, ctx) =>
    h("piperun-table", {}, plain[kind](n, ctx));

// components are the kinds Sideways UI draws; the rest draw as prx's
// plain HTML.
export const components: Partial<Record<Kind, Draw>> = {
  button,
  status,
  empty,
  loading,
  skeleton: loading,
  markdown,
  glyph,
  spark,
  chart,
  dialog,
  tabs,
  field,
  table: table("table"),
  data: table("data"),
};

// initPrx sets Sideways UI as the look of every prx page mounted after it,
// with the app's own components and tokens over it, and answers the
// adapter.
export function initPrx(opts: PrxOptions = {}): Adapter {
  if (typeof customElements !== "undefined" && !customElements.get("piperun-button"))
    throw new Error(
      "initPrx: import @sideways-works/sideways-ui first, which defines its elements",
    );
  closeLabel = opts.closeLabel ?? "";
  editorLabels = opts.editorLabels;
  return setAdapter({
    components: { ...components, ...opts.components },
    tokens: opts.tokens ?? {},
    theme: opts.theme ?? "auto",
  });
}

// The look a context gives a frame's page.
export type FrameLook = Pick<Context, "tokens" | "theme" | "lang" | "dir">;

const applied = new WeakMap<HTMLElement, Set<string>>();

// applyContext puts a context's look on root, the document's by default:
// its tokens as custom properties, set through the CSSOM, which a frame's
// style policy allows where it refuses style attributes and elements; its
// theme as data-theme; its language and direction. Tokens an earlier
// context set and this one leaves out are taken away.
export function applyContext(look: FrameLook, root: HTMLElement = document.documentElement): void {
  const before = applied.get(root) ?? new Set<string>();
  const now = new Set<string>();
  for (const [key, value] of Object.entries(look.tokens)) {
    const name = key.startsWith("--") ? key : `--${key}`;
    root.style.setProperty(name, value);
    now.add(name);
  }
  for (const name of before) if (!now.has(name)) root.style.removeProperty(name);
  applied.set(root, now);
  root.dataset.theme = look.theme;
  root.lang = look.lang;
  root.dir = look.dir;
}

export type PrxFrame = {
  // context is the host's context when the frame started
  context: Context;
  adapter: Adapter;
  // stop stops following the host's context
  stop(): void;
};

// initPrxFrame starts a plugin's UI in a frame: it sets the adapter as
// initPrx does, puts the host's look on the document (its tokens, theme,
// language and direction), and follows each new context the host sends,
// such as another theme or language, until stopped. The look goes on the
// document alone, so a page's root inherits it and changes with it.
export async function initPrxFrame(host: Host, opts: PrxOptions = {}): Promise<PrxFrame> {
  const adapter = initPrx(opts);
  // listening before asking keeps a context the host sends meanwhile
  const stop = host.onContext((c) => applyContext(c));
  try {
    const context = await host.context();
    applyContext(context);
    return { context, adapter, stop };
  } catch (e) {
    stop();
    throw e;
  }
}

if (typeof customElements !== "undefined") define("piperun-plugin-frame", PiperunPluginFrame);
