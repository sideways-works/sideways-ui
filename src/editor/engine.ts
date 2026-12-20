import { completionStatus } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, redo, undo } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import {
  Compartment,
  EditorSelection,
  EditorState,
  type Extension,
  Prec,
  type StateCommand,
  type Text,
} from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import {
  codeBlock,
  continueMarkup,
  deleteMarkup,
  type Format,
  formatsAt,
  inCode,
  indentCode,
  indentList,
  insertAlert,
  insertBlock,
  insertFootnote,
  insertLink,
  insertRule,
  insertTable,
  setHeading,
  toggleInline,
  toggleList,
  toggleQuote,
  toggleTask,
} from "./commands";
import {
  completion,
  type Providers,
  providers,
  type SlashCommand,
  slashCommands,
} from "./complete";
import type { EditorLabels } from "./labels";
import { layout } from "./layout";
import { live, liveConfig } from "./live";
import { highlight, markdownSupport } from "./syntax";
import { focusCell, tableEdit } from "./table";
import { theme } from "./theme";

export type Mode = "rich" | "source";

// Upload sends a pasted or dropped file to the app, which answers with the
// address the markdown links to.
export type Upload = (file: File) => Promise<{ url: string; name?: string }>;

export type EngineOptions = {
  parent: HTMLElement;
  root: ShadowRoot;
  value: string;
  mode: Mode;
  labels: EditorLabels;
  providers: Providers;
  editable: boolean;
  placeholder: string;
  attributes: Record<string, string>;
  preview: (el: HTMLElement) => void;
  upload?: Upload;
  selection?: { anchor: number; head: number };
  onChange: (value: string) => void;
  onFormats: (formats: Set<Format>) => void;
  announce: (text: string) => void;
  onToolbar: () => void;
  onMode: () => void;
  // margins keep the cursor clear of what covers the editor, such as a toolbar over the keyboard.
  margins?: () => { bottom?: number; top?: number } | null;
};

export type Command =
  | Format
  | "paragraph"
  | "math"
  | "diagram"
  | "footnote"
  | "rule"
  | "note"
  | "tip"
  | "important"
  | "warning"
  | "caution"
  | "image"
  | "undo"
  | "redo"
  | "addRow"
  | "addColumn"
  | "deleteRow"
  | "deleteColumn";

// separator is the line break a text was written with: the one it uses most.
function separator(text: string): string {
  const crlf = text.match(/\r\n/g)?.length ?? 0;
  const cr = text.match(/\r(?!\n)/g)?.length ?? 0;
  const lf = text.match(/(?<!\r)\n/g)?.length ?? 0;
  return crlf > lf && crlf >= cr ? "\r\n" : cr > lf ? "\r" : "\n";
}

// diff is the one change that turns a into b: what lies between their
// common start and common end.
export function diff(a: string, b: string): { from: number; to: number; insert: string } | null {
  if (a === b) return null;
  let start = 0;
  const min = Math.min(a.length, b.length);
  while (start < min && a.charCodeAt(start) === b.charCodeAt(start)) start++;
  let end = 0;
  while (end < min - start && a.charCodeAt(a.length - 1 - end) === b.charCodeAt(b.length - 1 - end))
    end++;
  return { from: start, to: a.length - end, insert: b.slice(start, b.length - end) };
}

let uploads = 0;

const signal = (f: () => void) => {
  f();
  return true;
};

export class Engine {
  readonly view: EditorView;
  #o: EngineOptions;
  #original: string;
  #loaded: Text;
  #sep: string;
  #mode = new Compartment();
  #editable = new Compartment();
  #placeholder = new Compartment();
  #attrs = new Compartment();
  #config = new Compartment();
  #emitted: string;
  #quiet = false;

  constructor(o: EngineOptions) {
    this.#o = o;
    this.#original = o.value;
    this.#sep = separator(o.value);
    this.#emitted = o.value;
    const state = EditorState.create({
      doc: o.value,
      selection: o.selection
        ? EditorSelection.single(
            Math.min(o.selection.anchor, o.value.length),
            Math.min(o.selection.head, o.value.length),
          )
        : undefined,
      extensions: this.#extensions(),
    });
    this.#loaded = state.doc;
    this.view = new EditorView({ state, parent: o.parent, root: o.root });
  }

  #extensions(): Extension[] {
    const o = this.#o;
    const run = (c: Command) => () => this.run(c);
    return [
      history(),
      markdownSupport(),
      syntaxHighlighting(highlight),
      theme,
      EditorView.lineWrapping,
      EditorView.perLineTextDirection.of(true),
      layout(),
      EditorView.scrollMargins.of(() => o.margins?.() ?? null),
      this.#mode.of(o.mode === "rich" ? live() : []),
      this.#config.of(this.#configs(o.labels, o.providers)),
      this.#editable.of(this.#editables(o.editable)),
      this.#placeholder.of(o.placeholder ? placeholder(o.placeholder) : []),
      this.#attrs.of(EditorView.contentAttributes.of(o.attributes)),
      completion(),
      Prec.high(
        keymap.of([
          { key: "Enter", run: continueMarkup },
          { key: "Backspace", run: deleteMarkup },
          { key: "Tab", run: (v) => indentList(false)(v) || indentCode(v) },
          { key: "Shift-Tab", run: indentList(true) },
          { key: "Mod-b", run: run("bold") },
          { key: "Mod-i", run: run("italic") },
          { key: "Mod-e", run: run("code") },
          { key: "Mod-Shift-x", run: run("strikethrough") },
          { key: "Mod-k", run: run("link") },
          { key: "Mod-Alt-0", run: run("paragraph") },
          { key: "Mod-Alt-1", run: run("heading1") },
          { key: "Mod-Alt-2", run: run("heading2") },
          { key: "Mod-Alt-3", run: run("heading3") },
          { key: "Mod-Shift-7", run: run("orderedList") },
          { key: "Mod-Shift-8", run: run("bulletList") },
          { key: "Mod-Shift-9", run: run("taskList") },
          { key: "Mod-Shift-.", run: run("quote") },
          { key: "Mod-Alt-c", run: run("codeBlock") },
          { key: "Mod-Enter", run: (v) => this.#toggleTaskAtCursor(v) },
          { key: "Mod-/", run: () => signal(o.onMode) },
          { key: "Alt-F10", run: () => signal(o.onToolbar) },
          { key: "ArrowDown", run: (v) => this.#intoTable(v, 1) },
          { key: "ArrowUp", run: (v) => this.#intoTable(v, -1) },
        ]),
      ),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) this.#changed();
        if (u.docChanged || u.selectionSet || u.focusChanged) o.onFormats(formatsAt(u.state));
      }),
      EditorView.domEventHandlers({
        paste: (e, view) => this.#paste(e, view),
        drop: (e, view) => this.#drop(e, view),
      }),
    ];
  }

  // lookups are the app's current providers, read when a completion asks.
  #lookups: Providers = {
    mentions: (q, s) => this.#ask("mentions", q, s),
    references: (q, s) => this.#ask("references", q, s),
    keys: (q, s) => this.#ask("keys", q, s),
    repositoryReferences: (repository, q, s) => {
      const p = this.#o.providers.repositoryReferences;
      return p ? p(repository, q, s) : Promise.reject(new Error("no provider"));
    },
  };

  #ask(kind: "mentions" | "references" | "keys", q: string, s: AbortSignal) {
    const p = this.#o.providers[kind];
    return p ? p(q, s) : Promise.reject(new Error("no provider"));
  }

  #configs(labels: EditorLabels, _p: Providers): Extension {
    return [
      liveConfig.of({ labels, preview: this.#o.preview }),
      providers.of(this.#lookups),
      slashCommands.of(this.#slash(labels)),
      EditorState.phrases.of({ Completions: labels.commands }),
    ];
  }

  #editables(editable: boolean): Extension {
    return [EditorView.editable.of(editable), EditorState.readOnly.of(!editable)];
  }

  #slash(l: EditorLabels): SlashCommand[] {
    const c = (name: Command, label: string, keywords = ""): SlashCommand => ({
      name,
      label,
      keywords,
      run: () => this.run(name),
    });
    return [
      c("heading1", l.heading1, "h1 #"),
      c("heading2", l.heading2, "h2 ##"),
      c("heading3", l.heading3, "h3 ###"),
      c("bulletList", l.bulletList, "ul -"),
      c("orderedList", l.orderedList, "ol 1."),
      c("taskList", l.taskList, "todo checkbox [ ]"),
      c("quote", l.quote, ">"),
      c("codeBlock", l.codeBlock, "```"),
      c("table", l.table, "|"),
      c("math", l.math, "$$ latex katex"),
      c("diagram", l.diagram, "mermaid"),
      c("image", l.image, "upload file"),
      c("link", l.link, "url"),
      c("footnote", l.footnote, "[^1]"),
      c("rule", l.rule, "--- hr"),
      c("note", l.note, "alert [!NOTE]"),
      c("tip", l.tip, "alert [!TIP]"),
      c("important", l.important, "alert [!IMPORTANT]"),
      c("warning", l.warning, "alert [!WARNING]"),
      c("caution", l.caution, "alert [!CAUTION]"),
    ];
  }

  // value is the markdown: exactly what was loaded while nothing changed,
  // and afterwards the text with the line breaks it was written with.
  value(): string {
    const doc = this.view.state.doc;
    if (doc === this.#loaded || doc.eq(this.#loaded)) return this.#original;
    return doc.sliceString(0, doc.length, this.#sep);
  }

  #changed(): void {
    if (this.#quiet) return;
    const v = this.value();
    if (v === this.#emitted) return;
    this.#emitted = v;
    this.#o.onChange(v);
  }

  // setValue takes a value from the app: only what differs changes, so the
  // cursor and the undo history around it stay.
  setValue(value: string): void {
    if (value === this.value()) return;
    const state = this.view.state;
    const next = value.replace(/\r\n?/g, "\n");
    const change = diff(state.doc.toString(), next);
    this.#emitted = value;
    this.#original = value;
    this.#sep = separator(value);
    this.#quiet = true;
    try {
      if (change) this.view.dispatch({ changes: change, userEvent: "set" });
    } finally {
      this.#quiet = false;
    }
    this.#loaded = this.view.state.doc;
  }

  // reset loads a value as new: no change event and no history to undo into.
  reset(value: string): void {
    const state = EditorState.create({ doc: value, extensions: this.#extensions() });
    this.#original = value;
    this.#emitted = value;
    this.#sep = separator(value);
    this.#loaded = state.doc;
    this.view.setState(state);
  }

  setMode(mode: Mode): void {
    this.#o.mode = mode;
    this.view.dispatch({ effects: this.#mode.reconfigure(mode === "rich" ? live() : []) });
  }

  setEditable(editable: boolean): void {
    this.#o.editable = editable;
    this.view.dispatch({ effects: this.#editable.reconfigure(this.#editables(editable)) });
  }

  setPlaceholder(text: string): void {
    this.#o.placeholder = text;
    this.view.dispatch({ effects: this.#placeholder.reconfigure(text ? placeholder(text) : []) });
  }

  setAttributes(attributes: Record<string, string>): void {
    this.#o.attributes = attributes;
    this.view.dispatch({
      effects: this.#attrs.reconfigure(EditorView.contentAttributes.of(attributes)),
    });
  }

  configure(labels: EditorLabels, p: Providers): void {
    this.#o.providers = p;
    // new lookups are read through #lookups; only new words reconfigure
    if (labels === this.#o.labels) return;
    this.#o.labels = labels;
    this.view.dispatch({ effects: this.#config.reconfigure(this.#configs(labels, p)) });
  }

  setUpload(upload: Upload | undefined): void {
    this.#o.upload = upload;
  }

  focus(): void {
    this.view.focus();
  }

  destroy(): void {
    this.view.destroy();
  }

  // cell is the table cell that has the focus, if one has.
  #cell(): { wrap: HTMLElement; cell: HTMLElement } | null {
    const active = this.#o.root.activeElement as HTMLElement | null;
    const cell = active?.closest?.("[data-cell]") as HTMLElement | null;
    const wrap = cell?.closest(".cm-md-table") as HTMLElement | null;
    return cell && wrap && this.view.contentDOM.contains(wrap) ? { wrap, cell } : null;
  }

  // run carries out a toolbar button's or a slash command's action, and
  // says what changed.
  run(c: Command): boolean {
    const view = this.view;
    if (!view.state.facet(EditorView.editable)) return false;
    const l = this.#o.labels;
    const cell = this.#cell();
    if (c === "undo" || c === "redo") {
      const done = (c === "undo" ? undo : redo)(view);
      if (!cell) view.focus();
      return done;
    }
    if (c === "addRow" || c === "addColumn" || c === "deleteRow" || c === "deleteColumn") {
      if (!cell) return false;
      tableEdit(view, cell.wrap, cell.cell, c);
      this.#o.announce(l[c]);
      return true;
    }
    const before = formatsAt(view.state);
    const cmd = this.#command(c);
    if (!cmd) return false;
    const done = cmd(view);
    if (!done) return false;
    const after = formatsAt(view.state);
    const name = (l as Record<string, string>)[c] ?? "";
    if (before.has(c as Format) !== after.has(c as Format) && name) {
      this.#o.announce(`${name} ${after.has(c as Format) ? l.on : l.off}`);
    } else if (name) this.#o.announce(name);
    view.focus();
    return true;
  }

  #command(c: Command): StateCommand | ((v: EditorView) => boolean) | null {
    const l = this.#o.labels;
    switch (c) {
      case "bold":
      case "italic":
      case "strikethrough":
      case "code":
        return toggleInline(c);
      case "link":
        return insertLink;
      case "paragraph":
        return setHeading(0);
      case "heading":
      case "heading2":
        return setHeading(2);
      case "heading1":
        return setHeading(1);
      case "heading3":
        return setHeading(3);
      case "bulletList":
        return toggleList("bullet");
      case "orderedList":
        return toggleList("ordered");
      case "taskList":
        return toggleList("task");
      case "quote":
        return toggleQuote;
      case "codeBlock":
        return codeBlock();
      case "math":
        return insertBlock("$$\n\n$$", 3);
      case "diagram":
        return codeBlock("mermaid");
      case "table":
        return insertTable(l.column);
      case "footnote":
        return insertFootnote;
      case "rule":
        return insertRule;
      case "note":
      case "tip":
      case "important":
      case "warning":
      case "caution":
        return insertAlert(c);
      case "image":
        return () => this.#pick();
      default:
        return null;
    }
  }

  #toggleTaskAtCursor(view: EditorView): boolean {
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    const m = /^(?:\s*>)*\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]/.exec(line.text);
    if (!m) return false;
    const at = line.from + m[0].length - 3;
    const tr = toggleTask(view.state, at);
    if (!tr) return false;
    view.dispatch(tr);
    const l = this.#o.labels;
    this.#o.announce(view.state.sliceDoc(at + 1, at + 2) === " " ? l.unchecked : l.checked);
    return true;
  }

  // intoTable moves the focus into a table's cells when the cursor's next
  // line up or down is one, which the editor's own motion would skip.
  #intoTable(view: EditorView, dir: 1 | -1): boolean {
    if (completionStatus(view.state)) return false;
    const r = view.state.selection.main;
    if (!r.empty) return false;
    const line = view.state.doc.lineAt(r.head);
    const n = line.number + dir;
    if (n < 1 || n > view.state.doc.lines) return false;
    const next = view.state.doc.line(n);
    const block = view.lineBlockAt(next.from);
    const tables = [...view.contentDOM.querySelectorAll<HTMLElement>(".cm-md-table")];
    for (const wrap of tables) {
      let pos: number;
      try {
        pos = view.posAtDOM(wrap);
      } catch {
        continue;
      }
      if (pos < block.from || pos > block.to) continue;
      const rows = wrap.querySelectorAll("tr").length;
      return focusCell(wrap, dir === 1 ? 0 : rows - 1, 0);
    }
    return false;
  }

  #pick(): boolean {
    if (!this.#o.upload) return false;
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.addEventListener("change", () => {
      for (const f of input.files ?? []) this.#upload(f);
    });
    input.click();
    return true;
  }

  #upload(file: File, at?: number): void {
    const upload = this.#o.upload;
    if (!upload) return;
    const view = this.view;
    const l = this.#o.labels;
    const name = file.name || "file";
    const safe = name.replace(/([[\]\\])/g, "\\$1");
    const holder = `![${l.uploading.replace("{name}", safe)}](uploading:${++uploads})`;
    const pos = at ?? view.state.selection.main.head;
    view.dispatch({
      changes: { from: pos, insert: holder },
      selection: EditorSelection.cursor(pos + holder.length),
      userEvent: "input.paste",
    });
    const replace = (insert: string) => {
      const i = view.state.doc.toString().indexOf(holder);
      if (i < 0) return;
      view.dispatch({
        changes: { from: i, to: i + holder.length, insert },
        userEvent: "input.paste",
      });
    };
    upload(file)
      .then(({ url, name: given }) => {
        const label = (given ?? name).replace(/([[\]\\])/g, "\\$1");
        const href = url.replace(/[()\s]/g, encodeURIComponent);
        replace(file.type.startsWith("image/") ? `![${label}](${href})` : `[${label}](${href})`);
      })
      .catch(() => {
        replace("");
        this.#o.announce(l.uploadFailed.replace("{name}", name));
      });
  }

  #paste(e: ClipboardEvent, view: EditorView): boolean {
    const data = e.clipboardData;
    if (!data || !view.state.facet(EditorView.editable)) return false;
    const files = [...data.files];
    if (files.length && this.#o.upload) {
      e.preventDefault();
      for (const f of files) this.#upload(f);
      return true;
    }
    const plain = data.getData("text/plain");
    const r = view.state.selection.main;
    if (inCode(view.state, r.head)) return false;
    // an address pasted over words makes them a link
    if (
      !r.empty &&
      /^https?:\/\/\S+$/.test(plain.trim()) &&
      !/\n/.test(view.state.sliceDoc(r.from, r.to))
    ) {
      e.preventDefault();
      const text = view.state.sliceDoc(r.from, r.to);
      view.dispatch({
        changes: { from: r.from, to: r.to, insert: `[${text}](${plain.trim()})` },
        userEvent: "input.paste",
      });
      return true;
    }
    const html = data.getData("text/html");
    if (!html) return false;
    e.preventDefault();
    void import("./html").then(({ htmlToMarkdown, worth }) => {
      let text = plain;
      if (worth(html)) {
        try {
          text = htmlToMarkdown(html) || plain;
        } catch {
          text = plain;
        }
      }
      view.dispatch(view.state.replaceSelection(text), {
        userEvent: "input.paste",
        scrollIntoView: true,
      });
    });
    return true;
  }

  #drop(e: DragEvent, view: EditorView): boolean {
    const files = [...(e.dataTransfer?.files ?? [])];
    if (!files.length || !this.#o.upload || !view.state.facet(EditorView.editable)) return false;
    e.preventDefault();
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.selection.main.head;
    for (const f of files) this.#upload(f, pos);
    return true;
  }
}
