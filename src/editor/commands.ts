import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import {
  type ChangeSpec,
  EditorSelection,
  type EditorState,
  type SelectionRange,
  type StateCommand,
} from "@codemirror/state";
import type { SyntaxNode, Tree } from "@lezer/common";

// Every command here is a source edit: it changes only the characters its
// format needs, so the markdown around it stays as it was written.

export const tree = (state: EditorState, upto = state.doc.length): Tree =>
  ensureSyntaxTree(state, upto, 200) ?? syntaxTree(state);

// enclosing is the nearest node named one of names around pos.
export function enclosing(
  state: EditorState,
  pos: number,
  names: readonly string[],
  side: -1 | 0 | 1 = 0,
): SyntaxNode | null {
  for (let n: SyntaxNode | null = tree(state, pos).resolveInner(pos, side); n; n = n.parent) {
    if (names.includes(n.name)) return n;
  }
  return null;
}

const code = ["FencedCode", "CodeBlock", "MathBlock", "FrontMatter", "InlineCode", "InlineMath"];

// inCode says whether pos is in code, math or front matter, where markup is text.
export const inCode = (state: EditorState, pos: number): boolean =>
  enclosing(state, pos, code, -1) !== null && enclosing(state, pos, code, 1) !== null;

export type Inline = "bold" | "italic" | "strikethrough" | "code";

const inlines: Record<Inline, { node: string; mark: string }> = {
  bold: { node: "StrongEmphasis", mark: "**" },
  italic: { node: "Emphasis", mark: "_" },
  strikethrough: { node: "Strikethrough", mark: "~~" },
  code: { node: "InlineCode", mark: "`" },
};

const word = /[\p{L}\p{N}_]/u;

// toggleInline wraps each selection in the format's marks, or takes away
// the marks of the format the selection is already in.
export const toggleInline =
  (kind: Inline): StateCommand =>
  ({ state, dispatch }) => {
    const spec = inlines[kind];
    const tx = state.changeByRange((range) => {
      const node = enclosing(state, range.from, [spec.node]);
      if (node && node.to >= range.to) {
        const first = node.firstChild;
        const last = node.lastChild;
        if (first && last && first !== last) {
          const changes = state.changes([
            { from: first.from, to: first.to },
            { from: last.from, to: last.to },
          ]);
          return { changes, range: range.map(changes) };
        }
      }
      // an empty pair of marks around the cursor goes away again
      if (range.empty) {
        const marks = kind === "italic" ? ["_", "*"] : [spec.mark];
        for (const m of marks) {
          const at = range.from;
          if (state.sliceDoc(at - m.length, at) === m && state.sliceDoc(at, at + m.length) === m) {
            const changes = state.changes({ from: at - m.length, to: at + m.length });
            return { changes, range: EditorSelection.cursor(at - m.length) };
          }
        }
      }
      let { from, to } = range;
      // marks hug the words: spaces at the ends of a selection stay outside
      while (from < to && /\s/.test(state.sliceDoc(from, from + 1))) from++;
      while (to > from && /\s/.test(state.sliceDoc(to - 1, to))) to--;
      let mark = spec.mark;
      if (kind === "italic") {
        const before = state.sliceDoc(from - 1, from);
        const after = state.sliceDoc(to, to + 1);
        if (word.test(before) || word.test(after)) mark = "*";
      }
      const text = state.sliceDoc(from, to);
      let open = mark;
      let close = mark;
      if (kind === "code" && text.includes("`")) {
        open = "`` ";
        close = " ``";
      }
      const changes = state.changes([
        { from, insert: open },
        { from: to, insert: close },
      ]);
      return {
        changes,
        range: EditorSelection.range(from + open.length, to + open.length),
      };
    });
    dispatch(state.update(tx, { scrollIntoView: true, userEvent: "input.format" }));
    return true;
  };

// link makes the selection a link's text and selects the address to type;
// a selected address becomes the link's address.
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const tx = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    if (/^https?:\/\/\S+$/.test(text)) {
      const insert = `[](${text})`;
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.cursor(range.from + 1),
      };
    }
    const insert = `[${text}](https://)`;
    const at = range.from + text.length + 3;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.range(at, at + 8),
    };
  });
  dispatch(state.update(tx, { scrollIntoView: true, userEvent: "input.format" }));
  return true;
};

// lines are the lines each selection touches, once each.
function selectedLines(state: EditorState) {
  const seen = new Set<number>();
  const out = [];
  for (const r of state.selection.ranges) {
    const last = state.doc.lineAt(r.to).number;
    for (let n = state.doc.lineAt(r.from).number; n <= last; n++) {
      if (seen.has(n)) continue;
      seen.add(n);
      out.push(state.doc.line(n));
    }
  }
  return out.sort((a, b) => a.number - b.number);
}

// container is a line's quote markers, which every block format keeps.
const container = /^(?: {0,3}>[ \t]?)*/;
const listMark = /^(\s*)([-*+]|\d{1,9}[.)])([ \t]+|$)(\[[ xX]\][ \t]+)?/;
const headingMark = /^ {0,3}#{1,6}(?:[ \t]+|$)/;

// setHeading makes the selected lines headings of a level, or paragraphs
// at level 0 or when they already are of that level.
export const setHeading =
  (level: number): StateCommand =>
  ({ state, dispatch }) => {
    const lines = selectedLines(state);
    const changes: ChangeSpec[] = [];
    const all = lines.every((l) => {
      const rest = l.text.slice(container.exec(l.text)?.[0].length ?? 0);
      return new RegExp(`^ {0,3}#{${level}}(?:[ \\t]+|$)`).test(rest);
    });
    for (const l of lines) {
      const pre = container.exec(l.text)?.[0].length ?? 0;
      const rest = l.text.slice(pre);
      const had = headingMark.exec(rest)?.[0] ?? "";
      const want = level === 0 || all ? "" : `${"#".repeat(level)} `;
      if (had === want) continue;
      changes.push({ from: l.from + pre, to: l.from + pre + had.length, insert: want });
    }
    if (!changes.length) return false;
    dispatch(state.update({ changes, scrollIntoView: true, userEvent: "input.format" }));
    return true;
  };

export type ListKind = "bullet" | "ordered" | "task";

const kindOf = (m: RegExpExecArray): ListKind =>
  m[4] ? "task" : /\d/.test(m[2] ?? "") ? "ordered" : "bullet";

// toggleList makes the selected lines items of a list kind, or plain lines
// when they already are.
export const toggleList =
  (kind: ListKind): StateCommand =>
  ({ state, dispatch }) => {
    const lines = selectedLines(state).filter((l, _, all) => all.length === 1 || l.text.trim());
    const parts = lines.map((l) => {
      const pre = container.exec(l.text)?.[0].length ?? 0;
      return { l, pre, m: listMark.exec(l.text.slice(pre)) };
    });
    const all = parts.every((p) => p.m && kindOf(p.m) === kind);
    const changes: ChangeSpec[] = [];
    parts.forEach(({ l, pre, m }, i) => {
      const indent = m?.[1] ?? "";
      const from = l.from + pre + indent.length;
      const to = l.from + pre + (m ? m[0].length : 0);
      const marker =
        kind === "bullet"
          ? "- "
          : kind === "task"
            ? "- [ ] "
            : `${i + 1}${m?.[2]?.match(/[.)]$/)?.[0] ?? "."} `;
      changes.push({ from, to, insert: all ? "" : marker });
    });
    dispatch(state.update({ changes, scrollIntoView: true, userEvent: "input.format" }));
    return true;
  };

// toggleQuote puts the selected lines in a quote, or out of one.
export const toggleQuote: StateCommand = ({ state, dispatch }) => {
  const lines = selectedLines(state);
  const all = lines.every((l) => /^ {0,3}>/.test(l.text));
  const changes: ChangeSpec[] = lines.map((l) => {
    if (!all) return { from: l.from, insert: l.text ? "> " : ">" };
    const m = /^ {0,3}>[ \t]?/.exec(l.text);
    return { from: l.from, to: l.from + (m?.[0].length ?? 0) };
  });
  dispatch(state.update({ changes, scrollIntoView: true, userEvent: "input.format" }));
  return true;
};

// insertBlock puts text on lines of its own, below the cursor's line unless
// that is empty, and the cursor at caret within it.
export const insertBlock =
  (text: string, caret = text.length, select = 0): StateCommand =>
  ({ state, dispatch }) => {
    const range = state.selection.main;
    const line = state.doc.lineAt(range.head);
    const empty = !line.text.trim();
    const from = empty ? line.from : line.to;
    const to = empty ? line.to : line.to;
    const lead = empty ? "" : "\n\n";
    const at = from + lead.length + caret;
    dispatch(
      state.update({
        changes: { from, to, insert: lead + text },
        selection: EditorSelection.range(at, at + select),
        scrollIntoView: true,
        userEvent: "input.format",
      }),
    );
    return true;
  };

// codeBlock fences the selected lines, or opens an empty block.
export const codeBlock =
  (lang = ""): StateCommand =>
  (target) => {
    const { state, dispatch } = target;
    const r = state.selection.main;
    if (r.empty) return insertBlock(`\`\`\`${lang}\n\n\`\`\``, 4 + lang.length)(target);
    const first = state.doc.lineAt(r.from);
    const last = state.doc.lineAt(r.to);
    const fence = state.sliceDoc(first.from, last.to).includes("```") ? "~~~" : "```";
    dispatch(
      state.update({
        changes: [
          { from: first.from, insert: `${fence}${lang}\n` },
          { from: last.to, insert: `\n${fence}` },
        ],
        scrollIntoView: true,
        userEvent: "input.format",
      }),
    );
    return true;
  };

export const insertTable = (column: string): StateCommand =>
  insertBlock(`| ${column} | ${column} |\n| --- | --- |\n|  |  |`, 2, column.length);

export const insertRule: StateCommand = insertBlock("---\n");

export const insertAlert = (kind: string): StateCommand =>
  insertBlock(`> [!${kind.toUpperCase()}]\n> `);

// insertFootnote cites the next free number at the cursor and starts its
// note at the end of the document.
export const insertFootnote: StateCommand = ({ state, dispatch }) => {
  const text = state.doc.toString();
  let n = 1;
  for (const m of text.matchAll(/\[\^(\d+)\]/g)) n = Math.max(n, Number(m[1]) + 1);
  const at = state.selection.main.head;
  const end = state.doc.length;
  const tail = text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";
  const note = `${tail}[^${n}]: `;
  const cite = `[^${n}]`;
  dispatch(
    state.update({
      changes: [
        { from: at, insert: cite },
        { from: end, insert: note },
      ],
      selection: EditorSelection.cursor(end + cite.length + note.length),
      scrollIntoView: true,
      userEvent: "input.format",
    }),
  );
  return true;
};

// toggleTask ticks or clears the task box whose [ starts at pos: one character.
export function toggleTask(state: EditorState, pos: number) {
  const box = state.sliceDoc(pos, pos + 3);
  if (!/^\[[ xX]\]$/.test(box)) return null;
  const insert = box[1] === " " ? "x" : " ";
  return state.update({
    changes: { from: pos + 1, to: pos + 2, insert },
    userEvent: "input.check",
  });
}

// continueMarkup starts the next list item or quote line on Enter, and
// ends the list or quote on an empty one.
export const continueMarkup: StateCommand = ({ state, dispatch }) => {
  const r = state.selection.main;
  if (!r.empty || state.selection.ranges.length > 1 || inCode(state, r.head)) return false;
  if (enclosing(state, r.head, ["Table"])) return false;
  const line = state.doc.lineAt(r.head);
  const pre = container.exec(line.text)?.[0] ?? "";
  const m = listMark.exec(line.text.slice(pre.length));
  const head = r.head - line.from;
  if (m && head >= pre.length + m[0].length) {
    const after = line.text.slice(pre.length + m[0].length);
    if (!after.trim() && head === line.text.length) {
      dispatch(
        state.update({
          changes: { from: line.from + pre.length, to: line.to },
          userEvent: "input",
          scrollIntoView: true,
        }),
      );
      return true;
    }
    const mark = m[2] ?? "-";
    const num = /^(\d+)([.)])$/.exec(mark);
    const next = num ? `${Number(num[1]) + 1}${num[2]}` : mark;
    const spaces = m[3] || " ";
    const insert = `\n${pre}${m[1]}${next}${spaces}${m[4] ? "[ ] " : ""}`;
    dispatch(
      state.update({
        changes: { from: r.head, to: r.head, insert },
        selection: EditorSelection.cursor(r.head + insert.length),
        userEvent: "input",
        scrollIntoView: true,
      }),
    );
    return true;
  }
  if (pre && head >= pre.length) {
    if (!line.text.slice(pre.length).trim()) {
      const outer = pre.replace(/ {0,3}>[ \t]?$/, "");
      dispatch(
        state.update({
          changes: { from: line.from + outer.length, to: line.to },
          userEvent: "input",
          scrollIntoView: true,
        }),
      );
      return true;
    }
    const insert = `\n${pre}`;
    dispatch(
      state.update({
        changes: { from: r.head, insert },
        selection: EditorSelection.cursor(r.head + insert.length),
        userEvent: "input",
        scrollIntoView: true,
      }),
    );
    return true;
  }
  return false;
};

// deleteMarkup takes away a list marker or a quote marker when Backspace is
// pressed right after it.
export const deleteMarkup: StateCommand = ({ state, dispatch }) => {
  const r = state.selection.main;
  if (!r.empty || state.selection.ranges.length > 1 || inCode(state, r.head)) return false;
  const line = state.doc.lineAt(r.head);
  const pre = container.exec(line.text)?.[0] ?? "";
  const m = listMark.exec(line.text.slice(pre.length));
  const head = r.head - line.from;
  if (m && head === pre.length + m[0].length) {
    const from = line.from + pre.length + (m[1]?.length ?? 0);
    dispatch(state.update({ changes: { from, to: r.head }, userEvent: "delete" }));
    return true;
  }
  if (pre && head === pre.length) {
    const outer = pre.replace(/ {0,3}>[ \t]?$/, "");
    dispatch(
      state.update({
        changes: { from: line.from + outer.length, to: r.head },
        userEvent: "delete",
      }),
    );
    return true;
  }
  return false;
};

// indentList moves the selected list items in by one level, or out with
// out set; false when the cursor isn't in a list, so Tab leaves the editor.
export const indentList =
  (out = false): StateCommand =>
  ({ state, dispatch }) => {
    const lines = selectedLines(state);
    const first = lines[0];
    if (!first) return false;
    const pre0 = container.exec(first.text)?.[0].length ?? 0;
    const m0 = listMark.exec(first.text.slice(pre0));
    if (!m0) return false;
    const width = Math.max(2, (m0[2]?.length ?? 1) + 1);
    const changes: ChangeSpec[] = [];
    for (const l of lines) {
      const pre = container.exec(l.text)?.[0].length ?? 0;
      if (!out) {
        changes.push({ from: l.from + pre, insert: " ".repeat(width) });
        continue;
      }
      const lead = /^ */.exec(l.text.slice(pre))?.[0].length ?? 0;
      const cut = Math.min(lead, width);
      if (cut) changes.push({ from: l.from + pre, to: l.from + pre + cut });
    }
    if (changes.length)
      dispatch(state.update({ changes, userEvent: out ? "delete.dedent" : "input.indent" }));
    return true;
  };

// indentCode puts two spaces at the cursor in a code block, so Tab indents
// code; false elsewhere.
export const indentCode: StateCommand = ({ state, dispatch }) => {
  const r = state.selection.main;
  if (!enclosing(state, r.head, ["FencedCode", "CodeBlock"])) return false;
  dispatch(state.update(state.replaceSelection("  "), { userEvent: "input.indent" }));
  return true;
};

export type Format =
  | Inline
  | "link"
  | "heading1"
  | "heading2"
  | "heading3"
  | "heading"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "quote"
  | "codeBlock"
  | "table";

// formatsAt are the formats around a selection's head, for the toolbar's
// pressed buttons and for saying what changed.
export function formatsAt(
  state: EditorState,
  range: SelectionRange = state.selection.main,
): Set<Format> {
  const out = new Set<Format>();
  for (
    let n: SyntaxNode | null = tree(state, range.head).resolveInner(range.head, -1);
    n;
    n = n.parent
  ) {
    switch (n.name) {
      case "StrongEmphasis":
        out.add("bold");
        break;
      case "Emphasis":
        out.add("italic");
        break;
      case "Strikethrough":
        out.add("strikethrough");
        break;
      case "InlineCode":
        out.add("code");
        break;
      case "Link":
        out.add("link");
        break;
      case "Blockquote":
        out.add("quote");
        break;
      case "FencedCode":
      case "CodeBlock":
        out.add("codeBlock");
        break;
      case "Table":
        out.add("table");
        break;
      case "ListItem": {
        const list = n.parent?.name;
        const text = state.sliceDoc(n.from, Math.min(n.to, n.from + 12));
        if (/^\s*([-*+]|\d+[.)])\s+\[[ xX]\]/.test(text)) out.add("taskList");
        else if (list === "OrderedList") out.add("orderedList");
        else out.add("bulletList");
        break;
      }
      default: {
        const h = /^(?:ATX|Setext)Heading(\d)$/.exec(n.name);
        if (h) {
          out.add("heading");
          if (Number(h[1]) <= 3) out.add(`heading${h[1]}` as Format);
        }
      }
    }
  }
  return out;
}
