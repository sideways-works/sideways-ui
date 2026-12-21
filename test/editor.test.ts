import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CompletionContext } from "@codemirror/autocomplete";
import { undo } from "@codemirror/commands";
import { EditorSelection, EditorState, type StateCommand } from "@codemirror/state";
import { EditorView, runScopeHandlers } from "@codemirror/view";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  continueMarkup,
  deleteMarkup,
  formatsAt,
  indentList,
  insertFootnote,
  insertLink,
  setHeading,
  toggleInline,
  toggleList,
  toggleQuote,
  toggleTask,
} from "../src/editor/commands";
import {
  providers as providerFacet,
  references,
  slash,
  slashCommands,
} from "../src/editor/complete";
import { diff, Engine } from "../src/editor/engine";
import { htmlToMarkdown, worth } from "../src/editor/html";
import { englishLabels } from "../src/editor/labels";
import { markdownSupport } from "../src/editor/syntax";
import { cellsOf } from "../src/editor/table";

// happy-dom has no ElementInternals: a stand-in records the form value and
// the validity, as in the select's tests.
class Internals {
  value: string | null = null;
  flags: Record<string, boolean> = {};
  message = "";
  constructor(private readonly host: HTMLElement) {}
  get form() {
    return this.host.closest("form");
  }
  get labels() {
    const id = this.host.id;
    return [...document.querySelectorAll("label")].filter(
      (l) => (id && l.htmlFor === id) || l.contains(this.host),
    );
  }
  setFormValue(v: string | null) {
    this.value = v;
  }
  setValidity(flags: Record<string, boolean> = {}, message = "") {
    if (Object.values(flags).some(Boolean) && !message) throw new TypeError("empty message");
    this.flags = flags;
    this.message = message;
  }
  get validity() {
    return { ...this.flags, valid: !Object.values(this.flags).some(Boolean) } as ValidityState;
  }
  get validationMessage() {
    return this.message;
  }
  get willValidate() {
    return true;
  }
  checkValidity() {
    return this.validity.valid;
  }
  reportValidity() {
    return this.validity.valid;
  }
}
const internals = new WeakMap<HTMLElement, Internals>();

// happy-dom sends selectionchange whenever a selection is set, even to
// where it was, from inside the editor's own update, and the editor and it
// then answer each other without end. The tests set selections through the
// editor, so the event is dropped.
const dispatch = document.dispatchEvent.bind(document);
document.dispatchEvent = (e: Event) => (e.type === "selectionchange" ? true : dispatch(e));

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "attachInternals", {
    value(this: HTMLElement) {
      const i = new Internals(this);
      internals.set(this, i);
      return i;
    },
    configurable: true,
  });
});
afterAll(() => {
  delete (HTMLElement.prototype as { attachInternals?: unknown }).attachInternals;
});

// the engine is a chunk of its own: on a busy CI worker it takes a while
vi.setConfig({ testTimeout: 30000 });

const { PiperunEditor } = await import("../src/index");
type Editor = InstanceType<typeof PiperunEditor>;

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

const view = (el: Editor) =>
  EditorView.findFromDOM(el.shadowRoot?.querySelector(".cm-editor") as HTMLElement) as EditorView;

async function make(
  attrs: Record<string, string> = {},
  into: HTMLElement = document.body,
): Promise<Editor> {
  const el = document.createElement("piperun-editor") as Editor;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  into.append(el);
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector(".cm-editor")).toBeTruthy(), {
    timeout: 20000,
  });
  return el;
}

// state runs a command on a document whose cursor or selection is marked
// with | (a cursor) or [ and ] around a selection written as «…».
function state(text: string): EditorState {
  const a = text.indexOf("«");
  const sel =
    a >= 0
      ? EditorSelection.single(a, text.indexOf("»") - 1)
      : EditorSelection.single(Math.max(0, text.indexOf("|")));
  const doc = text.replace(/[«»|]/g, "");
  return EditorState.create({ doc, selection: sel, extensions: [markdownSupport()] });
}

function apply(cmd: StateCommand, text: string): string {
  let s = state(text);
  cmd({
    state: s,
    dispatch: (tr) => {
      s = tr.state;
    },
  });
  const r = s.selection.main;
  const doc = s.doc.toString();
  return r.empty
    ? `${doc.slice(0, r.head)}|${doc.slice(r.head)}`
    : `${doc.slice(0, r.from)}«${doc.slice(r.from, r.to)}»${doc.slice(r.to)}`;
}

// The corpus: every README the package's dependencies ship (hundreds of
// real documents: badges, HTML, tables, reference links, CRLF), and the
// issues, pull requests and edge cases in test/editor/corpus.
function corpus(): [string, string][] {
  const out: [string, string][] = [];
  const dir = join(import.meta.dirname, "editor/corpus");
  for (const f of readdirSync(dir)) out.push([f, readFileSync(join(dir, f), "utf8")]);
  const modules = join(import.meta.dirname, "../node_modules");
  const lock = JSON.parse(readFileSync(join(import.meta.dirname, "../package-lock.json"), "utf8"));
  for (const key of Object.keys(lock.packages as object)) {
    if (!/^node_modules\/(@[^/]+\/)?[^/]+$/.test(key)) continue;
    for (const n of ["README.md", "readme.md", "Readme.md"]) {
      const p = join(modules, key.slice("node_modules/".length), n);
      if (existsSync(p)) {
        out.push([key, readFileSync(p, "utf8")]);
        break;
      }
    }
  }
  return out;
}

describe("the markdown round trip", () => {
  const docs = corpus();

  it("has a corpus of real documents", () => {
    expect(docs.length).toBeGreaterThan(300);
    expect(docs.some(([, d]) => d.includes("\r\n"))).toBe(true);
  });

  it("gives back every document exactly as loaded, in both modes", async () => {
    const el = await make();
    const changed: string[] = [];
    for (const [name, doc] of docs) {
      el.setAttribute("value", doc);
      if (el.value !== doc) changed.push(`${name} (rich)`);
    }
    el.mode = "source";
    for (const [name, doc] of docs.slice(0, 40)) {
      el.setAttribute("value", doc);
      if (el.value !== doc) changed.push(`${name} (source)`);
    }
    expect(changed).toEqual([]);
  }, 60000);

  it("changes only what is typed when every document is edited at both ends", async () => {
    const el = await make();
    const v = view(el);
    const changed: string[] = [];
    let mixed = 0;
    for (const [name, doc] of docs) {
      const breaks = new Set(doc.match(/\r\n|\r|\n/g) ?? []);
      // a document that mixes line breaks takes its commonest one once edited
      if (breaks.size > 1) {
        mixed++;
        continue;
      }
      el.value = doc;
      if (el.value !== doc) changed.push(`${name} (set)`);
      v.dispatch({ changes: { from: 0, insert: "X" } });
      v.dispatch({ changes: { from: v.state.doc.length, insert: "Y" } });
      if (el.value !== `X${doc}Y`) changed.push(name);
    }
    expect(changed).toEqual([]);
    expect(mixed).toBeLessThan(docs.length / 10);
  }, 120000);

  it("keeps the line breaks a document was written with when it is edited", async () => {
    const crlf = readFileSync(join(import.meta.dirname, "editor/corpus/issue-template.md"), "utf8");
    const el = await make({ value: crlf });
    const v = view(el);
    v.dispatch({ changes: { from: 0, insert: "Edited.\n\n" } });
    expect(el.value).toBe(`Edited.\r\n\r\n${crlf}`);
    expect(el.value.replace(/\r\n/g, "").includes("\n")).toBe(false);
  });

  it("gives back a document with mixed line breaks unchanged after an edit is undone", async () => {
    const mixed = "a\r\nb\nc\rd\r\n";
    const el = await make({ value: mixed });
    const v = view(el);
    v.dispatch({ changes: { from: 1, insert: "!" } });
    expect(el.value).not.toBe(mixed);
    undo(v);
    expect(el.value).toBe(mixed);
  });

  it("keeps a value's line breaks when it is set before the editor has loaded", async () => {
    const el = document.createElement("piperun-editor") as Editor;
    el.setAttribute("value", "a\r\nb\r\n");
    document.body.append(el);
    expect(el.value).toBe("a\r\nb\r\n");
    await vi.waitFor(() => expect(el.shadowRoot?.querySelector(".cm-editor")).toBeTruthy());
    expect(el.value).toBe("a\r\nb\r\n");
  });

  it("keeps a byte order mark and a missing final newline", async () => {
    const doc = "\ufeff# Title\n\ntext";
    const el = await make({ value: doc });
    view(el).dispatch({ changes: { from: doc.length - 1, insert: "s" } });
    expect(el.value).toBe("\ufeff# Title\n\ntexst");
  });
});

describe("minimal changes", () => {
  it("ticks a task by changing one character", () => {
    const s = state("- [ ] write tests\n- [x] done");
    const tr = toggleTask(s, 2);
    expect(tr?.changes.length).toBe(s.doc.length);
    let n = 0;
    tr?.changes.iterChanges((fa, ta, _fb, _tb, ins) => {
      n++;
      expect([fa, ta, ins.toString()]).toEqual([3, 4, "x"]);
    });
    expect(n).toBe(1);
    expect(tr?.state.doc.toString()).toBe("- [x] write tests\n- [x] done");
    expect(toggleTask(s, 18 + 2)?.state.doc.toString()).toBe("- [ ] write tests\n- [ ] done");
  });

  it("finds a table row's cells and where their text is", () => {
    expect(cellsOf("| a | bb  |   |")).toEqual([
      { from: 2, to: 3, text: "a" },
      { from: 6, to: 8, text: "bb" },
      { from: 12, to: 12, text: "" },
    ]);
    expect(cellsOf("a | b \\| c")).toEqual([
      { from: 0, to: 1, text: "a" },
      { from: 4, to: 10, text: "b \\| c" },
    ]);
    expect(cellsOf("> | q | r |").map((c) => c.text)).toEqual(["q", "r"]);
  });

  it("changes only the edited cell's text when a cell is typed in", async () => {
    const doc =
      "Intro\n\n| Name   | Size |\n|:-------|-----:|\n| alpha  |    1 |\n| beta   |   22 |\n\nEnd\n";
    const el = await make({ value: doc });
    const cell = el.shadowRoot?.querySelector<HTMLElement>('[data-row="2"][data-col="0"]');
    expect(cell?.textContent).toBe("beta");
    if (!cell) return;
    cell.textContent = "be|ta2";
    cell.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(el.value).toBe(doc.replace("| beta   |", "| be\\|ta2   |"));
    const d = diff(doc, el.value);
    const at = doc.indexOf("beta");
    expect(d).toEqual({ from: at + 2, to: at + 4, insert: "\\|ta2" });
  });

  it("keeps a cell's spaces while it is typed in, and writes plain spaces", async () => {
    const el = await make({ value: "| a | b |\n|---|---|\n| c | d |" });
    const cell = el.shadowRoot?.querySelector<HTMLElement>('[data-row="1"][data-col="0"]');
    if (!cell) throw new Error("no cell");
    cell.focus();
    cell.textContent = "two\u00a0";
    cell.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(el.value).toBe("| a | b |\n|---|---|\n| two | d |");
    expect(cell.textContent).toBe("two\u00a0");
    cell.textContent = "two words";
    cell.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(el.value).toBe("| a | b |\n|---|---|\n| two words | d |");
  });

  it("applies an app value as the one change that differs, keeping history", async () => {
    const el = await make({ value: "one two three" });
    const v = view(el);
    v.dispatch({ changes: { from: 0, to: 3, insert: "ONE" } });
    el.value = "ONE two three!";
    expect(view(el).state.doc.toString()).toBe("ONE two three!");
    undo(v);
    expect(el.value).toBe("ONE two three");
    undo(v);
    expect(el.value).toBe("one two three");
    expect(diff("abcdef", "abXdef")).toEqual({ from: 2, to: 3, insert: "X" });
  });
});

describe("formatting commands", () => {
  it("toggles bold, italic, strikethrough and code", () => {
    expect(apply(toggleInline("bold"), "a «word» b")).toBe("a **«word»** b");
    expect(apply(toggleInline("bold"), "a **«word»** b")).toBe("a «word» b");
    expect(apply(toggleInline("bold"), "a **wo|rd** b")).toBe("a wo|rd b");
    expect(apply(toggleInline("italic"), "a «word » b")).toBe("a _«word»_  b");
    expect(apply(toggleInline("italic"), "in«sid»e")).toBe("in*«sid»*e");
    expect(apply(toggleInline("strikethrough"), "«x»")).toBe("~~«x»~~");
    expect(apply(toggleInline("code"), "«a`b»")).toBe("`` «a`b» ``");
    expect(apply(toggleInline("bold"), "a | b")).toBe("a **|** b");
    expect(apply(toggleInline("bold"), "a **|** b")).toBe("a | b");
    expect(apply(toggleInline("italic"), "a _|_ b")).toBe("a | b");
  });

  it("sets headings and back to paragraphs", () => {
    expect(apply(setHeading(2), "Ti|tle")).toBe("## Ti|tle");
    expect(apply(setHeading(2), "## Ti|tle")).toBe("Ti|tle");
    expect(apply(setHeading(1), "### Ti|tle")).toBe("# Ti|tle");
    expect(apply(setHeading(0), "> ## Quo|ted")).toBe("> Quo|ted");
  });

  it("makes and unmakes lists and quotes", () => {
    expect(apply(toggleList("bullet"), "«a\nb»")).toBe("- «a\n- b»");
    expect(apply(toggleList("ordered"), "«- a\n- b»")).toBe("«1. a\n2. b»");
    expect(apply(toggleList("task"), "- |a")).toBe("- [ ] |a");
    expect(apply(toggleList("task"), "- [ ] |a")).toBe("|a");
    expect(apply(toggleQuote, "«a\n\nb»")).toBe("> «a\n>\n> b»");
    expect(apply(toggleQuote, "> «a\n> b»")).toBe("«a\nb»");
  });

  it("makes links", () => {
    expect(apply(insertLink, "see «docs»")).toBe("see [docs](«https://»)");
    expect(apply(insertLink, "«https://x.dev»")).toBe("[|](https://x.dev)");
  });

  it("adds a footnote and its note", () => {
    expect(apply(insertFootnote, "Text[^1]|\n\n[^1]: one\n")).toBe(
      "Text[^1][^2]\n\n[^1]: one\n\n[^2]: |",
    );
  });

  it("continues lists and quotes on Enter and ends them on an empty item", () => {
    expect(apply(continueMarkup, "- a|")).toBe("- a\n- |");
    expect(apply(continueMarkup, "9. a|")).toBe("9. a\n10. |");
    expect(apply(continueMarkup, "- [x] a|")).toBe("- [x] a\n- [ ] |");
    expect(apply(continueMarkup, "- a\n- |")).toBe("- a\n|");
    expect(apply(continueMarkup, "> a|")).toBe("> a\n> |");
    expect(apply(continueMarkup, "> a\n> |")).toBe("> a\n|");
    expect(apply(continueMarkup, "```\n- a|\n```")).toBe("```\n- a|\n```");
    expect(apply(continueMarkup, "plain|")).toBe("plain|");
  });

  it("takes away a marker on Backspace right after it", () => {
    expect(apply(deleteMarkup, "- |a")).toBe("|a");
    expect(apply(deleteMarkup, "  1. |a")).toBe("  |a");
    expect(apply(deleteMarkup, "> |a")).toBe("|a");
    expect(apply(deleteMarkup, "a|b")).toBe("a|b");
  });

  it("indents list items, and leaves Tab alone outside lists", () => {
    expect(apply(indentList(), "- a\n- |b")).toBe("- a\n  - |b");
    expect(apply(indentList(true), "- a\n  - |b")).toBe("- a\n- |b");
    expect(apply(indentList(), "pl|ain")).toBe("pl|ain");
  });

  it("knows the formats around the cursor", () => {
    expect([...formatsAt(state("**a _b|_**"))].sort()).toEqual(["bold", "italic"]);
    expect([...formatsAt(state("## H|i"))].sort()).toEqual(["heading", "heading2"]);
    expect([...formatsAt(state("> - [ ] t|ask"))].sort()).toEqual(["quote", "taskList"]);
  });
});

describe("keyboard", () => {
  const mac = /Mac/.test(navigator.platform);
  const key = (v: EditorView, k: string, mods: { shift?: boolean; alt?: boolean } = {}) =>
    runScopeHandlers(
      v,
      new KeyboardEvent("keydown", {
        key: k,
        ctrlKey: !mac,
        metaKey: mac,
        shiftKey: mods.shift ?? false,
        altKey: mods.alt ?? false,
      }),
      "editor",
    );

  it("formats with shortcuts and says what changed", async () => {
    const el = await make({ value: "word" });
    const v = view(el);
    v.dispatch({ selection: EditorSelection.single(0, 4) });
    expect(key(v, "b")).toBe(true);
    expect(el.value).toBe("**word**");
    await new Promise((r) => requestAnimationFrame(r));
    expect(el.shadowRoot?.querySelector(".live")?.textContent).toBe("Bold on");
    key(v, "i");
    expect(el.value).toBe("**_word_**");
    expect(el.shadowRoot?.querySelector('[aria-label="Bold"]')?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    key(v, "b");
    expect(el.value).toBe("_word_");
    expect(key(v, "z")).toBe(true);
    expect(el.value).toBe("**_word_**");
    key(v, "z");
    key(v, "z");
    expect(el.value).toBe("word");
  });

  it("toggles a task with Mod-Enter and the source with Mod-/", async () => {
    const el = await make({ value: "- [ ] ship" });
    const v = view(el);
    v.dispatch({ selection: EditorSelection.cursor(8) });
    key(v, "Enter");
    expect(el.value).toBe("- [x] ship");
    const modes: string[] = [];
    el.addEventListener("modechange", (e) => modes.push((e as CustomEvent).detail.mode));
    key(v, "/");
    expect(el.mode).toBe("source");
    expect(modes).toEqual(["source"]);
  });

  it("puts Tab to lists and leaves it to the page elsewhere", async () => {
    const el = await make({ value: "- a\n- b\n\nplain" });
    const v = view(el);
    v.dispatch({ selection: EditorSelection.cursor(7) });
    expect(runScopeHandlers(v, new KeyboardEvent("keydown", { key: "Tab" }), "editor")).toBe(true);
    expect(el.value).toBe("- a\n  - b\n\nplain");
    v.dispatch({ selection: EditorSelection.cursor(el.value.length) });
    expect(runScopeHandlers(v, new KeyboardEvent("keydown", { key: "Tab" }), "editor")).toBe(false);
  });

  it("moves between table cells and adds a row past the last", async () => {
    const el = await make({ value: "| a | b |\n|---|---|\n| c | d |" });
    const cells = () => [...(el.shadowRoot?.querySelectorAll<HTMLElement>("[data-cell]") ?? [])];
    const last = cells().at(-1);
    last?.focus();
    last?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    expect(el.value).toBe("| a | b |\n|---|---|\n| c | d |\n| | |");
    expect(cells()).toHaveLength(6);
  });
});

describe("paste", () => {
  it("turns HTML into markdown and drops what could run", () => {
    const md = htmlToMarkdown(
      `<h2 onclick="steal()">Title</h2><p>Some <b>bold</b> and <a href="javascript:alert(1)">bad</a> and <a href="https://ok.dev">good</a>.</p><script>alert(1)</script><style>p{}</style><img src="x" onerror="alert(1)"><iframe src="https://evil.dev"></iframe>`,
    );
    expect(md).toBe("## Title\n\nSome **bold** and bad and [good](https://ok.dev).\n\n![](x)");
    expect(md).not.toMatch(/alert|steal|script|style|evil|onerror/);
  });

  it("reads word processors' styles and tables", () => {
    expect(
      htmlToMarkdown(
        `<b style="font-weight:normal" id="docs-internal-guid-1"><span style="font-weight:700">Bold</span> <span style="font-style:italic">it</span></b>`,
      ),
    ).toBe("**Bold** _it_");
    expect(
      htmlToMarkdown("<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>"),
    ).toBe("| A | B |\n| - | - |\n| 1 | 2 |");
    expect(htmlToMarkdown("<ul><li><input type=checkbox checked> done</li></ul>")).toBe(
      "- [x] done",
    );
  });

  it("keeps plain text for HTML without formatting or from a code editor", () => {
    expect(worth("<div><span>text</span></div>")).toBe(false);
    expect(worth('<div class="vscode-x"><b>x</b></div>')).toBe(false);
    expect(worth("<p><a href=x>x</a></p>")).toBe(true);
  });

  const paste = (v: EditorView, data: Record<string, string>, files: File[] = []) => {
    const e = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "clipboardData", {
      value: { getData: (t: string) => data[t] ?? "", files, types: Object.keys(data) },
    });
    v.contentDOM.dispatchEvent(e);
    return e;
  };

  it("pastes HTML as markdown through the editor", async () => {
    const el = await make({ value: "" });
    const v = view(el);
    v.focus();
    paste(v, { "text/html": "<p><em>hi</em> <script>x()</script></p>", "text/plain": "hi" });
    await vi.waitFor(() => expect(el.value).toBe("_hi_"));
  });

  it("makes selected words a link when an address is pasted", async () => {
    const el = await make({ value: "read the docs" });
    const v = view(el);
    v.dispatch({ selection: EditorSelection.single(9, 13) });
    paste(v, { "text/plain": "https://x.dev/docs" });
    expect(el.value).toBe("read the [docs](https://x.dev/docs)");
  });

  it("uploads pasted files through the app and links them", async () => {
    const el = await make({ value: "" });
    let finish: (v: { url: string }) => void = () => {};
    el.upload = () => new Promise((r) => (finish = r));
    const v = view(el);
    paste(v, {}, [new File(["x"], "shot [1].png", { type: "image/png" })]);
    expect(el.value).toMatch(/^!\[Uploading shot \\\[1\\\]\.png\]\(uploading:\d+\)$/);
    finish({ url: "/files/a b.png" });
    await vi.waitFor(() => expect(el.value).toBe("![shot \\[1\\].png](/files/a%20b.png)"));
    undo(v);
    undo(v);
    expect(el.value).toBe("");
  });

  it("removes the placeholder and says so when an upload fails", async () => {
    const el = await make({ value: "a" });
    el.upload = () => Promise.reject(new Error("no"));
    paste(view(el), {}, [new File(["x"], "notes.txt")]);
    await vi.waitFor(() => expect(el.value).toBe("a"));
    await vi.waitFor(() =>
      expect(el.shadowRoot?.querySelector(".live")?.textContent).toBe(
        "notes.txt could not be uploaded. Try again.",
      ),
    );
  });
});

describe("the written page", () => {
  it("draws markup as it reads and never runs what the text holds", async () => {
    (window as unknown as { hacked?: boolean }).hacked = false;
    const el = await make({
      value:
        '# Title\n\n**bold** and [link](https://x.dev)\n\n- [ ] task\n\n<img src=x onerror="window.hacked=true">\n\n<script>window.hacked=true</script>\n\n$x^2$\n',
    });
    const root = el.shadowRoot as ShadowRoot;
    expect(root.querySelector(".cm-md-h1")?.getAttribute("aria-level")).toBe("1");
    expect(root.querySelector("strong.cm-md-strong")?.textContent).toBe("bold");
    expect(root.querySelector(".cm-content")?.textContent).not.toContain("**");
    expect(root.querySelector("input.cm-md-check")).toBeTruthy();
    expect(root.querySelector(".cm-md-preview piperun-markdown[inline]")).toBeTruthy();
    expect(root.querySelector("script")).toBeNull();
    expect(root.querySelector("[onerror]")).toBeNull();
    expect((window as unknown as { hacked?: boolean }).hacked).toBe(false);
  });

  it("shows the markup where the cursor is", async () => {
    const el = await make({ value: "a **bold** b" });
    const v = view(el);
    v.focus();
    v.dispatch({ selection: EditorSelection.cursor(5) });
    await vi.waitFor(() =>
      expect(el.shadowRoot?.querySelector(".cm-content")?.textContent).toContain("**bold**"),
    );
  });

  it("draws a math block as a preview and alerts with their title", async () => {
    el0 = await make({ value: "> [!TIP]\n> Use it.\n\n$$\nx\n$$\n" });
    const root = el0.shadowRoot as ShadowRoot;
    expect(root.querySelector(".cm-md-alert-title")?.textContent).toBe("Tip");
    expect(root.querySelector(".cm-md-preview-block piperun-markdown")).toBeTruthy();
  });
  let el0: Editor;

  it("ticks a task from its box", async () => {
    const el = await make({ value: "- [ ] one" });
    const changes: string[] = [];
    el.addEventListener("change", () => changes.push(el.value));
    el.shadowRoot?.querySelector<HTMLInputElement>("input.cm-md-check")?.click();
    expect(el.value).toBe("- [x] one");
    expect(changes).toEqual(["- [x] one"]);
  });
});

describe("as a form control", () => {
  it("takes part in a form: value, required, reset and events", async () => {
    const form = document.createElement("form");
    document.body.append(form);
    const el = await make(
      { name: "body", required: "", "required-message": "Write something" },
      form,
    );
    const i = internals.get(el) as Internals;
    expect(i.flags.valueMissing).toBe(true);
    expect(i.message).toBe("Write something");
    const inputs: string[] = [];
    el.addEventListener("input", () => inputs.push(el.value));
    view(el).dispatch({ changes: { from: 0, insert: "hi" } });
    expect(inputs).toEqual(["hi"]);
    expect(i.value).toBe("hi");
    expect(i.flags.valueMissing).toBeFalsy();
    el.setAttribute("value", "start");
    expect(el.value).toBe("hi");
    el.formResetCallback();
    expect(el.value).toBe("start");
    expect(i.value).toBe("start");
  });

  it("follows its value attribute until it is edited", async () => {
    const el = await make({ value: "a" });
    el.setAttribute("value", "b");
    expect(el.value).toBe("b");
  });

  it("is named by its label and describes how to leave it", async () => {
    document.body.innerHTML = '<label for="e">Comment</label>';
    const el = await make({ id: "e" });
    await Promise.resolve();
    const content = el.shadowRoot?.querySelector(".cm-content");
    expect(content?.getAttribute("aria-label")).toBe("Comment");
    expect(content?.getAttribute("role")).toBe("textbox");
    expect(content?.getAttribute("aria-description")).toContain("Escape");
  });

  it("is read only when disabled", async () => {
    const el = await make({ value: "x", disabled: "" });
    expect(view(el).state.readOnly).toBe(true);
    expect(el.run("bold")).toBe(false);
    el.disabled = false;
    expect(view(el).state.readOnly).toBe(false);
  });

  it("stays in source mode through a form reset", async () => {
    const el = await make({ value: "**bold**" });
    el.mode = "source";
    el.formResetCallback();
    expect(el.mode).toBe("source");
    expect(el.shadowRoot?.querySelector(".cm-md-strong")).toBeNull();
    expect(el.shadowRoot?.querySelector(".cm-content")?.textContent).toContain("**bold**");
  });

  it("remembers the mode per reader key", async () => {
    const a = await make({ "mode-key": "u1" });
    expect(a.mode).toBe("rich");
    a.toggleMode();
    const b = await make({ "mode-key": "u1" });
    expect(b.mode).toBe("source");
    const c = await make({ "mode-key": "u2" });
    expect(c.mode).toBe("rich");
    const d = await make({ "mode-key": "u1", mode: "rich" });
    expect(d.mode).toBe("rich");
  });
});

describe("completion", () => {
  const ctx = (doc: string, extensions = [] as never[]) =>
    new CompletionContext(
      EditorState.create({ doc, extensions: [markdownSupport(), ...extensions] }),
      doc.length,
      true,
    );

  it("asks the app's providers for @, # and KEY-12", async () => {
    const mentions = vi.fn(async (q: string) => [
      { value: `${q}a`, label: "Ann", detail: "Maintainer" },
    ]);
    const refs = vi.fn(async () => [{ value: "12", label: "Fix it" }]);
    const keys = vi.fn(async (q: string) => [{ value: `${q}3` }]);
    const ext = [providerFacet.of({ mentions, references: refs, keys })] as never[];
    const m = await references(ctx("hi @an", ext));
    expect(mentions).toHaveBeenCalledWith("an", expect.any(AbortSignal));
    expect(m?.options[0]).toMatchObject({
      label: "@ana",
      name: "Ann",
      detail: "Maintainer",
      apply: "@ana ",
    });
    expect((await references(ctx("see #1", ext)))?.options[0]).toMatchObject({
      label: "#12",
      apply: "#12",
    });
    expect((await references(ctx("PROJ-1", ext)))?.options[0]).toMatchObject({ apply: "PROJ-13" });
    expect(await references(ctx("mail a@b", ext))).toBeNull();
    expect(await references(ctx("`@an", ext))).toBeNull();
  });

  it("asks for a named repository's numbers after owner/name#, and only then", async () => {
    const refs = vi.fn(async () => [{ value: "12", label: "Fix it" }]);
    const named = vi.fn(async (repository: string, q: string) => [
      { value: `${q}7`, label: `In ${repository}` },
    ]);
    const ext = [providerFacet.of({ references: refs, repositoryReferences: named })] as never[];
    const r = await references(ctx("see acme/platform/dns#1", ext));
    expect(named).toHaveBeenCalledWith("acme/platform/dns", "1", expect.any(AbortSignal));
    expect(refs).not.toHaveBeenCalled();
    expect(r?.from).toBe(4);
    expect(r?.options[0]).toMatchObject({
      label: "#17",
      name: "In acme/platform/dns",
      apply: "acme/platform/dns#17",
    });
    // without the lookup, a named repository gets no list rather than this one's numbers
    const only = [providerFacet.of({ references: refs })] as never[];
    expect(await references(ctx("acme/web#", only))).toBeNull();
    expect(refs).not.toHaveBeenCalled();
    // a path in a URL is no repository
    expect(await references(ctx("https://x.example/a/b#", ext))).toBeNull();
  });

  it("lists slash commands by name or keyword", () => {
    const run = vi.fn();
    const ext = [
      slashCommands.of([
        { name: "heading1", label: "Heading 1", keywords: "h1", run },
        { name: "table", label: "Table", run },
      ]),
    ] as never[];
    expect(slash(ctx("/h1", ext))?.options.map((o) => o.label)).toEqual(["Heading 1"]);
    expect(slash(ctx("x /ta", ext))?.options.map((o) => o.label)).toEqual(["Table"]);
    expect(slash(ctx("and/or", ext))).toBeNull();
    expect(slash(ctx("https://", ext))).toBeNull();
  });

  it("offers the slash commands in the reader's words", async () => {
    const el = await make();
    el.labels = { heading1: "Überschrift 1" };
    const s = view(el).state;
    expect(s.facet(slashCommands).map((c) => c.label)).toContain("Überschrift 1");
    expect(englishLabels.heading1).toBe("Heading 1");
  });
});

describe("the engine alone", () => {
  it("loads and gives back a value without the element", () => {
    const parent = document.createElement("div");
    document.body.append(parent);
    const root = parent.attachShadow({ mode: "open" });
    const host = document.createElement("div");
    root.append(host);
    const e = new Engine({
      parent: host,
      root,
      value: "x\r\n",
      mode: "rich",
      labels: englishLabels,
      providers: {},
      editable: true,
      placeholder: "",
      attributes: {},
      preview: () => {},
      onChange: () => {},
      onFormats: () => {},
      announce: () => {},
      onToolbar: () => {},
      onMode: () => {},
    });
    expect(e.value()).toBe("x\r\n");
    e.destroy();
  });
});
