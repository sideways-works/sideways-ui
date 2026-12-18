// The look of prx pages: initPrx maps prx's element kinds to Sideways UI's
// elements and tokens, and sets it as the adapter every prx page draws
// with. Import the package (which defines the elements) and link its
// stylesheet first. A kind this leaves out draws as prx's plain HTML; an
// app's own components take the place of any.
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

export type PrxOptions = {
  // components draw kinds in the app's own way, in place of these
  components?: Partial<Record<Kind, Draw>>;
  // tokens are values for the custom properties of tokens.css, set on
  // each page's root, by name with or without its leading dashes
  tokens?: Record<string, string>;
  theme?: "light" | "dark" | "auto";
};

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

const field: Draw = (n, ctx) => {
  const input = h("input", {
    name: n.p?.name,
    type: n.p?.input || "text",
    required: !!n.p?.required,
    placeholder: ctx.text(n.p?.placeholder) || undefined,
  }) as HTMLInputElement;
  input.value = String(ctx.raw(n.p?.value) ?? "");
  return h(
    "piperun-field",
    { label: ctx.text(n.p?.text), hint: ctx.text(n.p?.hint) || undefined },
    input,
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
  return setAdapter({
    components: { ...components, ...opts.components },
    tokens: opts.tokens ?? {},
    theme: opts.theme ?? "auto",
  });
}
