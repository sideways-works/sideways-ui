import { syntaxTree } from "@codemirror/language";
import {
  type EditorState,
  type Extension,
  Facet,
  type Range,
  StateEffect,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import type { SyntaxNode, SyntaxNodeRef } from "@lezer/common";
import { toggleTask } from "./commands";
import { type EditorLabels, englishLabels } from "./labels";
import { drawn } from "./syntax";
import { TableWidget } from "./table";

// The written page: each element of the markdown is shown as it reads,
// and its markup comes back while the cursor is in it. Nothing here
// changes the document; only how it looks.

export type LiveConfig = {
  labels: EditorLabels;
  // preview readies a piperun-markdown element that draws math, a diagram or an image.
  preview: (el: HTMLElement) => void;
};

export const liveConfig = Facet.define<LiveConfig, LiveConfig>({
  combine: (v) => v[v.length - 1] ?? { labels: englishLabels, preview: () => {} },
});

const setFocus = StateEffect.define<boolean>();

const focused = StateField.define<boolean>({
  create: () => false,
  update: (v, tr) => {
    for (const e of tr.effects) if (e.is(setFocus)) v = e.value;
    return v;
  },
});

// touches says whether the cursor or a selection is in from..to, so its markup shows.
function touches(state: EditorState, from: number, to: number): boolean {
  if (!state.field(focused, false)) return false;
  return state.selection.ranges.some((r) => r.from <= to && r.to >= from);
}

function touchesLines(state: EditorState, from: number, to: number): boolean {
  return touches(state, state.doc.lineAt(from).from, state.doc.lineAt(to).to);
}

const fenceInfo = (state: EditorState, node: SyntaxNode): string => {
  const info = node.getChild("CodeInfo");
  return info
    ? (state.sliceDoc(info.from, info.to).trim().split(/\s/)[0]?.toLowerCase() ?? "")
    : "";
};

class PreviewWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly block: boolean,
    readonly preview: LiveConfig["preview"],
  ) {
    super();
  }
  override eq(other: PreviewWidget): boolean {
    return (
      other.source === this.source && other.block === this.block && other.preview === this.preview
    );
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement(this.block ? "div" : "span");
    wrap.className = this.block ? "cm-md-preview cm-md-preview-block" : "cm-md-preview";
    const md = document.createElement("piperun-markdown") as HTMLElement & { source: string };
    if (!this.block) md.setAttribute("inline", "");
    this.preview(md);
    md.source = this.source;
    wrap.append(md);
    return wrap;
  }
  override get estimatedHeight(): number {
    return this.block ? 80 : -1;
  }
  override ignoreEvent(): boolean {
    return false;
  }
}

class BulletWidget extends WidgetType {
  constructor(readonly depth: number) {
    super();
  }
  override eq(other: BulletWidget): boolean {
    return other.depth === this.depth;
  }
  toDOM(): HTMLElement {
    const s = document.createElement("span");
    s.className = "cm-md-bullet";
    s.setAttribute("aria-hidden", "true");
    s.textContent = ["•", "◦", "▪"][this.depth % 3] ?? "•";
    return s;
  }
  override ignoreEvent(): boolean {
    return false;
  }
}

class CheckWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly label: string,
  ) {
    super();
  }
  override eq(other: CheckWidget): boolean {
    return other.checked === this.checked && other.label === this.label;
  }
  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "cm-md-check";
    box.checked = this.checked;
    box.tabIndex = -1;
    box.setAttribute("aria-label", this.label);
    box.addEventListener("mousedown", (e) => e.preventDefault());
    box.addEventListener("click", (e) => {
      e.preventDefault();
      if (!view.state.facet(EditorView.editable)) return;
      const at = view.posAtDOM(box);
      const line = view.state.doc.lineAt(at);
      const open = line.text.indexOf("[", at - line.from);
      if (open < 0) return;
      const tr = toggleTask(view.state, line.from + open);
      if (tr) view.dispatch(tr);
    });
    return box;
  }
  override ignoreEvent(): boolean {
    return true;
  }
}

class TextWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly cls: string,
  ) {
    super();
  }
  override eq(other: TextWidget): boolean {
    return other.text === this.text && other.cls === this.cls;
  }
  toDOM(): HTMLElement {
    const s = document.createElement("span");
    s.className = this.cls;
    s.textContent = this.text;
    return s;
  }
  override ignoreEvent(): boolean {
    return false;
  }
}

const hide = Decoration.replace({});
const line = (cls: string, attributes?: Record<string, string>) =>
  Decoration.line({ class: cls, ...(attributes ? { attributes } : {}) });

const alertKind = /^ {0,3}> ?\[!(note|tip|important|warning|caution)\]\s*$/i;

// The tables, and the math and diagrams the cursor isn't in, drawn as
// blocks: a state field, as block decorations can't come from a plugin.
function blocks(state: EditorState): DecorationSet {
  const { labels, preview } = state.facet(liveConfig);
  const out: Range<Decoration>[] = [];
  const doc = state.doc;
  const whole = (n: SyntaxNodeRef) => [doc.lineAt(n.from).from, doc.lineAt(n.to).to] as const;
  syntaxTree(state).iterate({
    enter(n) {
      switch (n.name) {
        case "Table": {
          const [from, to] = whole(n);
          const widget = new TableWidget(state.sliceDoc(n.from, n.to), {
            cell: labels.cell,
            table: labels.table,
          });
          out.push(Decoration.replace({ widget, block: true }).range(from, to));
          return false;
        }
        case "FencedCode": {
          const lang = fenceInfo(state, n.node);
          if (!drawn.has(lang) || touchesLines(state, n.from, n.to)) return false;
          const [from, to] = whole(n);
          const widget = new PreviewWidget(state.sliceDoc(n.from, n.to), true, preview);
          out.push(Decoration.replace({ widget, block: true }).range(from, to));
          return false;
        }
        case "MathBlock": {
          if (touchesLines(state, n.from, n.to)) return false;
          const [from, to] = whole(n);
          const widget = new PreviewWidget(state.sliceDoc(n.from, n.to), true, preview);
          out.push(Decoration.replace({ widget, block: true }).range(from, to));
          return false;
        }
        case "Paragraph":
        case "CodeBlock":
        case "HTMLBlock":
        case "FrontMatter":
        case "LinkReference":
          return false;
      }
      return n.name.includes("Heading") ? false : undefined;
    },
  });
  return Decoration.set(out, true);
}

const blockField = StateField.define<DecorationSet>({
  create: blocks,
  update(deco, tr) {
    if (
      tr.docChanged ||
      tr.selection ||
      tr.effects.some((e) => e.is(setFocus)) ||
      syntaxTree(tr.state) !== syntaxTree(tr.startState) ||
      tr.state.facet(liveConfig) !== tr.startState.facet(liveConfig)
    ) {
      return blocks(tr.state);
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const normal = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();
const defs = new WeakMap<object, Set<string>>();

// definitions are the labels of the document's link reference definitions.
function definitions(state: EditorState): Set<string> {
  let set = defs.get(state.doc);
  if (!set) {
    set = new Set();
    for (const m of state.doc.toString().matchAll(/^ {0,3}(?:> ?)*\[([^\]]+)\]:/gm))
      set.add(normal(m[1] ?? ""));
    defs.set(state.doc, set);
  }
  return set;
}

const refPattern =
  /(?<![\w@/`])@[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\/[\w.-]+)?|(?<![\w&/#])#\d+\b|(?<![\w-])[A-Z][A-Z0-9]{1,9}-\d+\b/g;
const notText = new Set([
  "InlineCode",
  "FencedCode",
  "CodeBlock",
  "URL",
  "Link",
  "Image",
  "Autolink",
  "HTMLTag",
  "HTMLBlock",
  "Comment",
  "LinkReference",
  "FrontMatter",
  "MathBlock",
  "InlineMath",
]);

// The markup around the text: hidden unless the cursor is in it.
function inline(view: EditorView): DecorationSet {
  const { state } = view;
  const { labels, preview } = state.facet(liveConfig);
  const doc = state.doc;
  const out: Range<Decoration>[] = [];
  const lines = (from: number, to: number, cls: string, attrs?: Record<string, string>) => {
    for (let n = doc.lineAt(from).number, last = doc.lineAt(to).number; n <= last; n++) {
      out.push(line(cls, attrs).range(doc.line(n).from));
    }
  };
  const hideMarks = (node: SyntaxNode, names: string[], trailing = false) => {
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (!names.includes(c.name)) continue;
      let to = c.to;
      if (trailing && /[ \t]/.test(state.sliceDoc(to, to + 1)) && c.from === node.from) to++;
      if (to > c.from) out.push(hide.range(c.from, to));
    }
  };
  const tree = syntaxTree(state);
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(ref) {
        const n = ref.node;
        const name = n.name;
        const shown = touches(state, n.from, n.to);
        switch (name) {
          case "Table":
            return false;
          case "FrontMatter":
            lines(n.from, n.to, "cm-md-frontmatter");
            return false;
          case "FencedCode":
          case "CodeBlock":
          case "MathBlock": {
            lines(n.from, n.to, "cm-md-codeblock");
            out.push(line("cm-md-codeblock-first").range(doc.lineAt(n.from).from));
            out.push(line("cm-md-codeblock-last").range(doc.lineAt(n.to).from));
            if (name === "FencedCode" && !touchesLines(state, n.from, n.to)) {
              const info = n.getChild("CodeInfo");
              for (let c = n.firstChild; c; c = c.nextSibling) {
                if (c.name === "CodeMark") out.push(hide.range(c.from, c.to));
              }
              if (info)
                out.push(Decoration.mark({ class: "cm-md-codeinfo" }).range(info.from, info.to));
            }
            return false;
          }
          case "HTMLBlock":
          case "HTMLTag":
          case "Comment":
            out.push(Decoration.mark({ class: "cm-md-html" }).range(n.from, n.to));
            return false;
          case "LinkReference":
            out.push(Decoration.mark({ class: "cm-md-linkref" }).range(n.from, n.to));
            return false;
          case "Emphasis":
          case "StrongEmphasis":
          case "Strikethrough":
          case "InlineCode": {
            const tag = {
              Emphasis: "em",
              StrongEmphasis: "strong",
              Strikethrough: "del",
              InlineCode: "code",
            }[name];
            out.push(Decoration.mark({ tagName: tag, class: `cm-md-${tag}` }).range(n.from, n.to));
            if (!shown) hideMarks(n, ["EmphasisMark", "StrikethroughMark", "CodeMark"]);
            return name !== "InlineCode";
          }
          case "Link": {
            const marks = n.getChildren("LinkMark");
            const open = marks[0];
            const close = marks[1];
            if (!open || !close || state.sliceDoc(open.from, open.to) !== "[") return;
            // [text] alone is a link only when the document defines it, as GitHub reads it
            if (!n.getChild("URL") && !n.getChild("LinkLabel")) {
              const label = state.sliceDoc(open.to, close.from);
              if (!definitions(state).has(normal(label))) return;
            }
            if (close.from > open.to) {
              out.push(Decoration.mark({ class: "cm-md-link" }).range(open.to, close.from));
            }
            if (!shown) {
              out.push(hide.range(open.from, open.to));
              out.push(hide.range(close.from, n.to));
            }
            return;
          }
          case "Image":
            if (!shown) {
              const widget = new PreviewWidget(state.sliceDoc(n.from, n.to), false, preview);
              out.push(Decoration.replace({ widget }).range(n.from, n.to));
            }
            return false;
          case "Autolink":
            out.push(Decoration.mark({ class: "cm-md-link" }).range(n.from, n.to));
            if (!shown) hideMarks(n, ["LinkMark"]);
            return false;
          case "URL":
            if (!["Link", "Image", "Autolink", "LinkReference"].includes(n.parent?.name ?? "")) {
              out.push(Decoration.mark({ class: "cm-md-link" }).range(n.from, n.to));
            }
            return false;
          case "Escape":
            if (!shown) out.push(hide.range(n.from, n.from + 1));
            return false;
          case "InlineMath":
            if (!shown) {
              const widget = new PreviewWidget(state.sliceDoc(n.from, n.to), false, preview);
              out.push(Decoration.replace({ widget }).range(n.from, n.to));
            } else out.push(Decoration.mark({ class: "cm-md-mathsrc" }).range(n.from, n.to));
            return false;
          case "FootnoteReference": {
            const ln = doc.lineAt(n.from);
            const def = n.from === ln.from && state.sliceDoc(n.to, n.to + 1) === ":";
            out.push(
              Decoration.mark({ class: def ? "cm-md-fndef" : "cm-md-fnref" }).range(n.from, n.to),
            );
            if (!shown && !def) hideMarks(n, ["FootnoteMark"]);
            return false;
          }
          case "HorizontalRule":
            if (!touchesLines(state, n.from, n.to)) {
              out.push(line("cm-md-hr").range(doc.lineAt(n.from).from));
              out.push(hide.range(n.from, n.to));
            }
            return false;
          case "Blockquote": {
            let depth = 0;
            for (let p = n.parent; p; p = p.parent) if (p.name === "Blockquote") depth++;
            lines(n.from, n.to, depth ? "cm-md-quote cm-md-quote-nested" : "cm-md-quote");
            const first = doc.lineAt(n.from);
            const kind = depth === 0 ? alertKind.exec(first.text)?.[1]?.toLowerCase() : undefined;
            if (kind) {
              lines(n.from, n.to, `cm-md-alert cm-md-alert-${kind}`);
              if (!touchesLines(state, first.from, first.to)) {
                const at = first.text.indexOf("[!");
                const title = labels[kind as "note"] ?? kind;
                out.push(
                  Decoration.replace({ widget: new TextWidget(title, "cm-md-alert-title") }).range(
                    first.from + at,
                    first.from + first.text.trimEnd().length,
                  ),
                );
              }
            }
            return;
          }
          case "QuoteMark": {
            const ln = doc.lineAt(n.from);
            if (!touches(state, ln.from, ln.to)) {
              const to = /[ \t]/.test(state.sliceDoc(n.to, n.to + 1)) ? n.to + 1 : n.to;
              out.push(hide.range(n.from, to));
            }
            return false;
          }
          case "ListMark": {
            const item = n.parent;
            const task =
              n.nextSibling?.name === "Task" ? n.nextSibling.getChild("TaskMarker") : null;
            if (task) {
              out.push(line("cm-md-task").range(doc.lineAt(n.from).from));
              if (!touches(state, n.from, task.to)) {
                const checked = /x/i.test(state.sliceDoc(task.from, task.to));
                const label = state.sliceDoc(task.to, doc.lineAt(task.to).to).trim().slice(0, 80);
                out.push(
                  Decoration.replace({
                    widget: new CheckWidget(checked, label || labels.taskList),
                  }).range(n.from, task.to),
                );
              }
              return false;
            }
            if (item?.parent?.name === "OrderedList") {
              out.push(Decoration.mark({ class: "cm-md-olmark" }).range(n.from, n.to));
              return false;
            }
            if (!touches(state, n.from, n.to + 1)) {
              let depth = 0;
              for (let p = item?.parent?.parent; p; p = p.parent) if (/List$/.test(p.name)) depth++;
              out.push(Decoration.replace({ widget: new BulletWidget(depth) }).range(n.from, n.to));
            }
            return false;
          }
          default: {
            const h = /^(ATX|Setext)Heading(\d)$/.exec(name);
            if (!h) return;
            const level = h[2] ?? "1";
            const attrs = { role: "heading", "aria-level": level };
            if (h[1] === "ATX") {
              out.push(line(`cm-md-h cm-md-h${level}`, attrs).range(doc.lineAt(n.from).from));
              if (!touchesLines(state, n.from, n.to)) hideMarks(n, ["HeaderMark"], true);
              return;
            }
            const mark = n.getChild("HeaderMark");
            const end = mark ? mark.from - 1 : n.to;
            lines(n.from, Math.max(n.from, end), `cm-md-h cm-md-h${level}`, attrs);
            if (mark && !touchesLines(state, n.from, n.to)) {
              out.push(line("cm-md-setext").range(doc.lineAt(mark.from).from));
              out.push(hide.range(mark.from, mark.to));
            }
            return;
          }
        }
      },
    });
    // mentions, #123 and KEY-12 in the visible text
    const text = state.sliceDoc(from, to);
    for (const m of text.matchAll(refPattern)) {
      const at = from + (m.index ?? 0);
      let skip = false;
      for (let p: SyntaxNode | null = tree.resolveInner(at, 1); p; p = p.parent) {
        if (notText.has(p.name)) {
          skip = true;
          break;
        }
      }
      if (!skip) out.push(Decoration.mark({ class: "cm-md-ref" }).range(at, at + m[0].length));
    }
  }
  // an element that runs over a line break (math, a link's address on the
  // next line) keeps its markup: a plugin can't hide a line break
  const kept = out.filter(
    (r) =>
      r.from === r.to ||
      r.value.spec.class ||
      r.value.spec.tagName ||
      doc.lineAt(r.from).number === doc.lineAt(r.to).number,
  );
  return Decoration.set(kept, true);
}

const inlinePlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = inline(view);
    }
    update(u: ViewUpdate) {
      // a composition in progress keeps the decorations where they are: redrawing next to it would end it
      if (u.view.composing) {
        this.decorations = this.decorations.map(u.changes);
        return;
      }
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.selectionSet ||
        u.focusChanged ||
        u.transactions.some((t) => t.effects.some((e) => e.is(setFocus))) ||
        syntaxTree(u.state) !== syntaxTree(u.startState) ||
        u.state.facet(liveConfig) !== u.startState.facet(liveConfig)
      ) {
        this.decorations = inline(u.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

// openLink follows a link under the pointer on Ctrl or Cmd click.
const openLink = EditorView.domEventHandlers({
  click(e, view) {
    if (!(e.ctrlKey || e.metaKey)) return false;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos === null) return false;
    for (let n: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos); n; n = n.parent) {
      if (!["Link", "Autolink", "URL"].includes(n.name)) continue;
      const url = n.name === "URL" ? n : n.getChild("URL");
      const href = url ? view.state.sliceDoc(url.from, url.to) : "";
      if (!/^(https?:|mailto:|\/|#|\.)/i.test(href)) return false;
      e.preventDefault();
      window.open(href, "_blank", "noopener,noreferrer");
      return true;
    }
    return false;
  },
});

// live is the written page: the decorations and what they need.
export function live(): Extension {
  return [
    focused,
    EditorView.focusChangeEffect.of((_, f) => setFocus.of(f)),
    blockField,
    inlinePlugin,
    openLink,
  ];
}

// focusTracker is the focus state alone, for source mode, so switching keeps it.
export const focusState = focused;
