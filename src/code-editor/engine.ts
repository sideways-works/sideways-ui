// The source editor's CodeMirror, loaded with the editor's first use: line
// numbers, undo, Tab to indent (Escape, then Tab, leaves the text),
// brackets, the page's colours and the language its file name says.
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  LanguageDescription,
  syntaxHighlighting,
} from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

// The file view's colours, so code reads the same edited as shown.
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: "var(--syn-key)" },
  { tag: [t.string, t.special(t.string), t.regexp, t.escape], color: "var(--syn-string)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--syn-number)" },
  { tag: [t.constant(t.name), t.standard(t.name), t.self], color: "var(--syn-literal)" },
  {
    tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
    color: "var(--syn-comment)",
    fontStyle: "italic",
  },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.typeName,
      t.className,
      t.tagName,
      t.definition(t.variableName),
    ],
    color: "var(--syn-ref)",
  },
  { tag: t.invalid, color: "var(--fail)" },
  { tag: t.heading, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.link, textDecoration: "underline" },
]);

const look = EditorView.theme({
  "&": {
    color: "var(--fg)",
    backgroundColor: "var(--bg)",
    fontSize: "0.8125rem",
    minHeight: "var(--code-editor-min-height, 20rem)",
    maxHeight: "var(--code-editor-max-height, none)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--type-mono)",
    lineHeight: "1.7",
    minHeight: "var(--code-editor-min-height, 20rem)",
    overscrollBehaviorX: "contain",
  },
  ".cm-content": { caretColor: "var(--fg)", padding: "0.5rem 0" },
  ".cm-line": { padding: "0 0.75rem" },
  ".cm-cursor, .cm-dropCursor": { borderInlineStartColor: "var(--fg)" },
  ".cm-gutters": {
    backgroundColor: "var(--panel)",
    color: "var(--muted)",
    borderInlineEnd: "1px solid var(--line)",
  },
  ".cm-gutter": { minHeight: "var(--code-editor-min-height, 20rem)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--sel) 55%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--sel)", color: "var(--fg)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { backgroundColor: "color-mix(in srgb, var(--accent) 30%, transparent)" },
  ".cm-matchingBracket": { outline: "1px solid var(--muted)", backgroundColor: "transparent" },
  // a phone zooms into text smaller than 16px when it takes the focus
  "@media (pointer: coarse)": { "&": { fontSize: "max(16px, 1rem)" } },
});

export type CodeEngineOptions = {
  parent: HTMLElement;
  root: ShadowRoot;
  value: string;
  path: string;
  wrap: boolean;
  editable: boolean;
  attributes: Record<string, string>;
  selection?: { anchor: number; head: number };
  onChange: (value: string) => void;
};

// languageOf finds the language a file's name says, if CodeMirror knows it.
export const languageOf = (path: string): LanguageDescription | null =>
  LanguageDescription.matchFilename(languages, path.split("/").pop() ?? path);

export class CodeEngine {
  view: EditorView;
  #language = new Compartment();
  #wrap = new Compartment();
  #editable = new Compartment();
  #attributes = new Compartment();
  #o: CodeEngineOptions;
  #path = "";
  #support: Extension = [];
  // a change made by the element itself is not heard as typing
  #quiet = false;

  constructor(o: CodeEngineOptions) {
    this.#o = { ...o };
    this.view = new EditorView({
      state: this.#state(o.value, o.selection),
      parent: o.parent,
      root: o.root,
    });
    this.setPath(o.path);
  }

  #state(doc: string, selection?: { anchor: number; head: number }): EditorState {
    const o = this.#o;
    return EditorState.create({
      doc,
      selection:
        selection && Math.max(selection.anchor, selection.head) <= doc.length
          ? selection
          : undefined,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        syntaxHighlighting(colours),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        look,
        this.#language.of(this.#support),
        this.#wrap.of(o.wrap ? EditorView.lineWrapping : []),
        this.#editable.of(editable(o.editable)),
        this.#attributes.of(EditorView.contentAttributes.of(o.attributes)),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !this.#quiet) o.onChange(u.state.doc.toString());
        }),
      ],
    });
  }

  value(): string {
    return this.view.state.doc.toString();
  }

  // setValue replaces the text, as an edit undo takes back.
  setValue(text: string): void {
    if (text === this.value()) return;
    this.#quiet = true;
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: text } });
    this.#quiet = false;
  }

  // reset starts over from text, with nothing to undo.
  reset(text: string): void {
    this.view.setState(this.#state(text));
  }

  setPath(path: string): void {
    if (path === this.#path) return;
    this.#path = path;
    const found = languageOf(path);
    if (!found) {
      this.#support = [];
      this.#configure(this.#language, []);
      return;
    }
    void found.load().then((support) => {
      if (this.#path !== path) return;
      this.#support = support;
      this.#configure(this.#language, support);
    });
  }

  setWrap(on: boolean): void {
    this.#o.wrap = on;
    this.#configure(this.#wrap, on ? EditorView.lineWrapping : []);
  }

  setEditable(on: boolean): void {
    this.#o.editable = on;
    this.#configure(this.#editable, editable(on));
  }

  setAttributes(a: Record<string, string>): void {
    this.#o.attributes = a;
    this.#configure(this.#attributes, EditorView.contentAttributes.of(a));
  }

  #configure(c: Compartment, ext: Extension): void {
    this.view.dispatch({ effects: c.reconfigure(ext) });
  }

  focus(options?: FocusOptions): void {
    this.view.contentDOM.focus(options);
  }

  destroy(): void {
    this.view.destroy();
  }
}

const editable = (on: boolean) => [EditorView.editable.of(on), EditorState.readOnly.of(!on)];
