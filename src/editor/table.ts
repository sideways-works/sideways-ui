import { redo, undo } from "@codemirror/commands";
import { EditorSelection, type EditorState, type Text } from "@codemirror/state";
import { type EditorView, WidgetType } from "@codemirror/view";
import { enclosing } from "./commands";

// A table's cells are edited in place in a grid. Each edit changes only
// the cell's own text in the source, so the table keeps the padding and
// pipes it was written with, and undo is the editor's.

export type Cell = { from: number; to: number; text: string };

// prefix is how far a row's quote markers and indentation reach.
export const prefix = (line: string): number => /^(?:\s*>)*\s*/.exec(line)?.[0].length ?? 0;

// cellsOf reads a table row's cells: each one's text without the spaces
// around it, and where that text is in the document.
export function cellsOf(line: string, offset = 0): Cell[] {
  const pipes: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === "|") pipes.push(i);
  }
  const start = prefix(line);
  const end = line.trimEnd().length;
  const bounds = [...pipes];
  if (pipes[0] !== start) bounds.unshift(start - 1);
  if (pipes[pipes.length - 1] !== end - 1 || pipes.length === 0) bounds.push(end);
  const cells: Cell[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const s = (bounds[i] ?? 0) + 1;
    const e = bounds[i + 1] ?? s;
    const raw = line.slice(s, e);
    const lead = raw.length - raw.trimStart().length;
    const text = raw.trim();
    const from = text ? s + lead : s + Math.min(1, e - s);
    cells.push({ from: offset + from, to: offset + from + text.length, text });
  }
  return cells;
}

const alignOf = (cell: string): string => {
  const l = cell.startsWith(":");
  const r = cell.endsWith(":");
  return l && r ? "center" : r ? "right" : l ? "left" : "";
};

// shown is a cell's text as the grid shows it: \| is a pipe there.
const shown = (text: string) => text.replace(/\\\|/g, "|");
// written is a cell's text for the source: one line, plain spaces (a
// browser types a space at a cell's end as a no-break space), pipes escaped.
const written = (text: string) =>
  text
    .replace(/\r?\n/g, " ")
    .replace(/\u00a0/g, " ")
    .trim()
    .replace(/(?<!\\)\|/g, "\\|");

type Grid = { rows: string[][]; align: string[] };

function gridOf(text: string): Grid {
  const lines = text.split(/\r\n?|\n/);
  const align = cellsOf(lines[1] ?? "").map((c) => alignOf(c.text));
  const rows = lines.filter((_, i) => i !== 1).map((l) => cellsOf(l).map((c) => shown(c.text)));
  return { rows, align };
}

// The table's lines as the document holds them, by grid row: the
// delimiter row isn't one.
function lineOf(doc: Text, tableFrom: number, row: number) {
  const first = doc.lineAt(tableFrom).number;
  return doc.line(first + (row === 0 ? 0 : row + 1));
}

function tableFrom(view: EditorView, wrap: HTMLElement): number | null {
  let pos: number;
  try {
    pos = view.posAtDOM(wrap);
  } catch {
    return null;
  }
  const node = enclosing(view.state, pos, ["Table"], 1);
  return node ? node.from : null;
}

export type TableLabels = { cell: string; table: string };

export class TableWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly labels: TableLabels,
  ) {
    super();
  }

  override eq(other: TableWidget): boolean {
    return other.text === this.text && other.labels === this.labels;
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "cm-md-table";
    wrap.contentEditable = "false";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", this.labels.table);
    this.#fill(wrap);
    wrap.addEventListener("input", (e) => {
      if (!(e as InputEvent).isComposing) commit(view, wrap, e.target as HTMLElement);
    });
    wrap.addEventListener("compositionend", (e) => commit(view, wrap, e.target as HTMLElement));
    wrap.addEventListener("keydown", (e) => keydown(view, wrap, e));
    wrap.addEventListener("beforeinput", (e) => {
      const t = e.inputType;
      if (t === "historyUndo" || t === "historyRedo") {
        e.preventDefault();
        (t === "historyUndo" ? undo : redo)(view);
        if (!wrap.isConnected) view.focus();
      } else if (t === "insertParagraph" || t === "insertLineBreak") {
        e.preventDefault();
      }
    });
    wrap.addEventListener("paste", (e) => {
      const cell = (e.target as Element).closest?.("[data-cell]") as HTMLElement | null;
      const text = e.clipboardData?.getData("text/plain");
      if (!cell || text === undefined) return;
      e.preventDefault();
      insertText(cell, text.replace(/\r?\n/g, " "));
      commit(view, wrap, cell);
    });
    wrap.addEventListener("focusin", () => wrap.classList.add("cm-md-table-focus"));
    wrap.addEventListener("focusout", () => wrap.classList.remove("cm-md-table-focus"));
    return wrap;
  }

  override updateDOM(dom: HTMLElement): boolean {
    const grid = gridOf(this.text);
    const cells = [...dom.querySelectorAll<HTMLElement>("[data-cell]")];
    const same =
      cells.length === grid.rows.reduce((a, r) => a + r.length, 0) &&
      grid.rows.every((r, i) => dom.querySelectorAll(`[data-row="${i}"]`).length === r.length);
    if (!same) {
      const active = (dom.getRootNode() as Document | ShadowRoot)
        .activeElement as HTMLElement | null;
      const at = active && dom.contains(active) ? [active.dataset.row, active.dataset.col] : null;
      this.#fill(dom);
      if (at) focusCell(dom, Number(at[0]), Number(at[1]));
      return true;
    }
    for (const el of cells) {
      const text = grid.rows[Number(el.dataset.row)]?.[Number(el.dataset.col)] ?? "";
      const focused = (dom.getRootNode() as Document | ShadowRoot).activeElement === el;
      const typed = (el.textContent ?? "").replace(/\u00a0/g, " ").trim();
      // the cell being typed in keeps its own spaces while its text is the same
      if (focused ? typed !== text : el.textContent !== text) {
        el.textContent = text;
        if (focused) caretAtEnd(el);
      }
    }
    return true;
  }

  #fill(wrap: HTMLElement): void {
    const { rows, align } = gridOf(this.text);
    const table = document.createElement("table");
    const width = Math.max(...rows.map((r) => r.length), 1);
    rows.forEach((row, r) => {
      const tr = document.createElement("tr");
      for (let c = 0; c < width; c++) {
        const cell = document.createElement(r === 0 ? "th" : "td");
        cell.dataset.cell = "";
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.textContent = row[c] ?? "";
        cell.contentEditable = editable();
        cell.spellcheck = true;
        cell.setAttribute("role", r === 0 ? "columnheader" : "cell");
        cell.setAttribute("aria-label", `${this.labels.cell} ${r + 1}, ${c + 1}`);
        if (align[c]) cell.style.textAlign = align[c] ?? "";
        tr.append(cell);
      }
      table.append(tr);
    });
    wrap.replaceChildren(table);
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

let plainOnly: boolean | undefined;
function editable(): string {
  if (plainOnly === undefined) {
    const probe = document.createElement("div");
    probe.contentEditable = "plaintext-only";
    plainOnly = probe.contentEditable === "plaintext-only";
  }
  return plainOnly ? "plaintext-only" : "true";
}

function caretAtEnd(el: HTMLElement): void {
  const sel =
    (el.getRootNode() as Document & { getSelection?: () => Selection | null }).getSelection?.() ??
    getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

function insertText(cell: HTMLElement, text: string): void {
  const sel = getSelection();
  const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
  if (!range || !cell.contains(range.startContainer)) {
    cell.textContent = (cell.textContent ?? "") + text;
    caretAtEnd(cell);
    return;
  }
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  sel?.removeAllRanges();
  sel?.addRange(range);
}

export function focusCell(wrap: HTMLElement, row: number, col: number, select = false): boolean {
  const el = wrap.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${col}"]`);
  if (!el) return false;
  el.focus({ preventScroll: false });
  if (select) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  } else caretAtEnd(el);
  return true;
}

// commit writes a cell's text into its place in the source.
function commit(view: EditorView, wrap: HTMLElement, cell: HTMLElement | null): void {
  if (!cell?.dataset || cell.dataset.cell === undefined) return;
  const from = tableFrom(view, wrap);
  if (from === null) return;
  const row = Number(cell.dataset.row);
  const col = Number(cell.dataset.col);
  const line = lineOf(view.state.doc, from, row);
  const cells = cellsOf(line.text, line.from);
  const text = written(cell.textContent ?? "");
  const at = cells[col];
  if (at) {
    if (at.text === text) return;
    view.dispatch({ changes: { from: at.from, to: at.to, insert: text }, userEvent: "input.type" });
    return;
  }
  // a row shorter than the header gets the cells it lacks
  const closed = /\|\s*$/.test(line.text);
  const missing = col - cells.length;
  const insert = `${closed ? "" : " |"}${"  |".repeat(missing)} ${text} |`;
  view.dispatch({ changes: { from: line.to, insert }, userEvent: "input.type" });
}

// leave puts the editor's cursor before or after the table and the focus back in the editor.
function leave(view: EditorView, wrap: HTMLElement, after: boolean): void {
  const from = tableFrom(view, wrap);
  if (from === null) return;
  const node = enclosing(view.state, from, ["Table"], 1);
  const doc = view.state.doc;
  let pos: number;
  if (after) {
    const end = doc.lineAt(node?.to ?? from);
    pos = end.number < doc.lines ? doc.line(end.number + 1).from : end.to;
    if (end.number === doc.lines) {
      view.dispatch({
        changes: { from: end.to, insert: "\n" },
        selection: EditorSelection.cursor(end.to + 1),
      });
      view.focus();
      return;
    }
  } else {
    const start = doc.lineAt(from);
    pos = start.number > 1 ? doc.line(start.number - 1).to : start.from;
  }
  view.dispatch({ selection: EditorSelection.cursor(pos), scrollIntoView: true });
  view.focus();
}

function keydown(view: EditorView, wrap: HTMLElement, e: KeyboardEvent): void {
  const cell = (e.target as Element).closest?.("[data-cell]") as HTMLElement | null;
  if (!cell || e.isComposing) return;
  const row = Number(cell.dataset.row);
  const col = Number(cell.dataset.col);
  const rows = wrap.querySelectorAll("tr").length;
  const cols = wrap.querySelector("tr")?.children.length ?? 1;
  const mod = e.metaKey || e.ctrlKey;
  const done = () => {
    e.preventDefault();
    e.stopPropagation();
  };
  if (mod && !e.altKey && (e.key === "z" || e.key === "Z" || e.key === "y")) {
    done();
    (e.key === "y" || e.shiftKey ? redo : undo)(view);
    // an undo can take the table away with the cell
    if (!cell.isConnected) view.focus();
    return;
  }
  // select all means the cell's text, not the document (Chromium would
  // select the whole editor and the next key would replace it)
  if (mod && !e.altKey && !e.shiftKey && (e.key === "a" || e.key === "A")) {
    done();
    focusCell(wrap, row, col, true);
    return;
  }
  switch (e.key) {
    case "Tab": {
      done();
      const n = row * cols + col + (e.shiftKey ? -1 : 1);
      if (n < 0) {
        leave(view, wrap, false);
        return;
      }
      if (n >= rows * cols) {
        addRow(view, wrap, rows - 1);
        focusCell(wrap, rows, 0);
        return;
      }
      focusCell(wrap, Math.floor(n / cols), n % cols, true);
      return;
    }
    case "Enter":
      done();
      if (row + 1 >= rows) {
        addRow(view, wrap, row);
        focusCell(wrap, row + 1, col);
      } else focusCell(wrap, row + 1, col);
      return;
    case "ArrowUp":
      done();
      if (row === 0) leave(view, wrap, false);
      else focusCell(wrap, row - 1, col);
      return;
    case "ArrowDown":
      done();
      if (row + 1 >= rows) leave(view, wrap, true);
      else focusCell(wrap, row + 1, col);
      return;
    case "Escape":
      done();
      leave(view, wrap, true);
      return;
  }
}

// addRow puts an empty row after a grid row, as many cells wide as the header.
export function addRow(view: EditorView, wrap: HTMLElement, after: number): void {
  const from = tableFrom(view, wrap);
  if (from === null) return;
  const header = lineOf(view.state.doc, from, 0);
  const width = cellsOf(header.text).length;
  const line = lineOf(view.state.doc, from, after);
  const lead = header.text[prefix(header.text)] === "|";
  const body = Array.from({ length: width }, () => " ").join("|");
  const insert = `\n${header.text.slice(0, prefix(header.text))}${lead ? "|" : ""}${body}${lead ? "|" : ""}`;
  view.dispatch({ changes: { from: line.to, insert }, userEvent: "input" });
}

// tableEdit adds or deletes the row or column of the focused cell.
export function tableEdit(
  view: EditorView,
  wrap: HTMLElement,
  cell: HTMLElement,
  what: "addRow" | "addColumn" | "deleteRow" | "deleteColumn",
): void {
  const from = tableFrom(view, wrap);
  if (from === null) return;
  const row = Number(cell.dataset.row);
  const col = Number(cell.dataset.col);
  const doc = view.state.doc;
  const node = enclosing(view.state, from, ["Table"], 1);
  const first = doc.lineAt(from).number;
  const last = doc.lineAt(node?.to ?? from).number;
  if (what === "addRow") {
    addRow(view, wrap, row);
    focusCell(wrap, row + 1, col);
    return;
  }
  if (what === "deleteRow") {
    if (row === 0) return;
    const line = lineOf(doc, from, row);
    view.dispatch({ changes: { from: line.from - 1, to: line.to }, userEvent: "delete" });
    focusCell(wrap, Math.min(row, wrap.querySelectorAll("tr").length - 1), col);
    return;
  }
  const changes = [];
  for (let n = first; n <= last; n++) {
    const line = doc.line(n);
    const delim = n === first + 1;
    const pipes: number[] = [];
    for (let i = 0; i < line.text.length; i++) {
      if (line.text[i] === "\\") i++;
      else if (line.text[i] === "|") pipes.push(i);
    }
    const lead = pipes[0] === prefix(line.text);
    const bounds = lead ? pipes : [-1, ...pipes];
    const before = bounds[col];
    const after = bounds[col + 1];
    if (before === undefined) continue;
    if (what === "addColumn") {
      const at = after ?? line.text.trimEnd().length;
      const cellText = delim ? " --- " : "  ";
      changes.push(
        after === undefined
          ? { from: line.from + at, insert: ` |${cellText}` }
          : { from: line.from + at, insert: `|${cellText}` },
      );
    } else {
      if (cellsOf(line.text).length <= 1) return;
      const s = before + 1;
      const e = after === undefined ? line.text.trimEnd().length : after + 1;
      changes.push({ from: line.from + (after === undefined ? before : s), to: line.from + e });
    }
  }
  view.dispatch({ changes, userEvent: what === "addColumn" ? "input" : "delete" });
  focusCell(wrap, row, what === "addColumn" ? col + 1 : Math.max(0, col - 1));
}

export function tableOf(state: EditorState, pos: number) {
  return enclosing(state, pos, ["Table"]);
}
