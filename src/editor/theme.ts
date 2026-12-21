import { EditorView } from "@codemirror/view";

// The editor in the page's tokens: prose in the body face, code in the
// mono face on the dark code ground the renderer uses, markup muted.
export const theme = EditorView.theme({
  "&": {
    color: "var(--fg)",
    backgroundColor: "var(--bg)",
    fontSize: "1rem",
    minHeight: "var(--editor-min-height, 8rem)",
    maxHeight: "var(--editor-max-height, none)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--type-sans)",
    lineHeight: "1.6",
    overflow: "auto",
  },
  ".cm-content": {
    padding: "0.75rem 0",
    caretColor: "var(--fg)",
    minHeight: "var(--editor-min-height, 8rem)",
  },
  ".cm-line": { padding: "0 0.875rem" },
  ".cm-placeholder": { color: "var(--muted)" },
  "@media (pointer: coarse)": {
    "&": { fontSize: "max(16px, 1rem)" },
  },
  ".cm-md-h": {
    fontFamily: "var(--type-display, var(--type-sans))",
    fontWeight: "700",
    lineHeight: "1.25",
  },
  ".cm-md-h1": { fontSize: "2em", paddingTop: "0.4em", paddingBottom: "0.2em" },
  ".cm-md-h2": { fontSize: "1.5em", paddingTop: "0.4em", paddingBottom: "0.15em" },
  ".cm-md-h3": { fontSize: "1.25em", paddingTop: "0.3em" },
  ".cm-md-h4": { fontSize: "1em", paddingTop: "0.25em" },
  ".cm-md-h5": { fontSize: "0.875em" },
  ".cm-md-h6": { fontSize: "0.85em", color: "var(--muted)" },
  ".cm-md-setext": { lineHeight: "0.5", fontSize: "0.5em" },
  ".cm-md-strong": { fontWeight: "700" },
  ".cm-md-em": { fontStyle: "italic" },
  ".cm-md-del": { textDecoration: "line-through" },
  ".cm-md-code, .cm-md-mathsrc": {
    fontFamily: "var(--type-mono)",
    fontSize: "0.875em",
    backgroundColor: "var(--sel)",
    padding: "0.1em 0.25em",
  },
  ".cm-md-link": {
    color: "var(--accent)",
    textDecoration: "underline",
    textUnderlineOffset: "0.15em",
  },
  ".cm-md-ref": { fontWeight: "600" },
  ".cm-md-fnref": { fontSize: "0.75em", verticalAlign: "super", color: "var(--accent)" },
  ".cm-md-fndef": { color: "var(--muted)", fontFamily: "var(--type-mono)", fontSize: "0.875em" },
  ".cm-md-linkref, .cm-md-html": {
    color: "var(--muted)",
    fontFamily: "var(--type-mono)",
    fontSize: "0.875em",
  },
  ".cm-md-frontmatter": {
    fontFamily: "var(--type-mono)",
    fontSize: "0.875em",
    color: "var(--muted)",
    backgroundColor: "var(--panel)",
  },
  ".cm-md-codeblock": {
    fontFamily: "var(--type-mono)",
    fontSize: "0.875em",
    lineHeight: "1.45",
    backgroundColor: "var(--term)",
    color: "var(--term-fg)",
    caretColor: "var(--term-fg)",
    paddingInline: "1rem",
  },
  ".cm-md-codeblock-first": { paddingTop: "0.5rem" },
  ".cm-md-codeblock-last": { paddingBottom: "0.5rem" },
  ".cm-md-codeblock ::selection": { backgroundColor: "#3a5a8c", color: "inherit" },
  ".cm-md-codeinfo": {
    fontFamily: "var(--type-sans)",
    fontSize: "0.75rem",
    color: "var(--term-muted)",
  },
  ".cm-md-quote": {
    color: "var(--muted)",
    borderInlineStart: "0.25em solid var(--line)",
    paddingInlineStart: "calc(0.875rem + 0.75em)",
  },
  ".cm-md-alert": {
    color: "var(--fg)",
    backgroundColor: "var(--panel)",
    borderInlineStartColor: "var(--alert)",
  },
  ".cm-md-alert-note": { "--alert": "var(--ask)" },
  ".cm-md-alert-tip": { "--alert": "var(--pass)" },
  ".cm-md-alert-important": { "--alert": "var(--grape)" },
  ".cm-md-alert-warning": { "--alert": "var(--run)" },
  ".cm-md-alert-caution": { "--alert": "var(--fail)" },
  ".cm-md-alert-title": { fontWeight: "600" },
  ".cm-md-hr": {
    backgroundImage: "linear-gradient(var(--line), var(--line))",
    backgroundSize: "calc(100% - 1.75rem) 0.25em",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
  },
  ".cm-md-bullet": {
    display: "inline-block",
    minWidth: "1ch",
    color: "var(--muted)",
    fontWeight: "700",
  },
  ".cm-md-olmark": { color: "var(--muted)", fontVariantNumeric: "tabular-nums" },
  ".cm-md-check": {
    width: "1em",
    height: "1em",
    margin: "0",
    marginInlineEnd: "0.4em",
    verticalAlign: "-0.125em",
    fontSize: "inherit",
    cursor: "pointer",
  },
  ".cm-md-preview": { display: "inline-block", maxWidth: "100%", verticalAlign: "middle" },
  ".cm-md-preview-block": { display: "block", padding: "0.25rem 0.875rem", cursor: "text" },
  ".cm-md-preview > piperun-markdown": { display: "inline-block", maxWidth: "100%" },
  ".cm-md-preview-block > piperun-markdown": { display: "block" },
  // a table wider than the editor scrolls in its own box: its width never
  // reaches the editor's
  ".cm-md-table": { padding: "0.25rem 0.875rem", overflowX: "auto", contain: "inline-size" },
  ".cm-md-table table": { borderCollapse: "collapse", minWidth: "50%" },
  ".cm-md-table th, .cm-md-table td": {
    border: "1px solid var(--line)",
    padding: "0.375rem 0.75rem",
    minWidth: "4rem",
    verticalAlign: "top",
    whiteSpace: "pre-wrap",
    // a cell breaks between words, not inside one (the editor's lines break
    // anywhere); a table that doesn't fit scrolls
    overflowWrap: "normal",
    wordBreak: "normal",
    outline: "none",
    unicodeBidi: "plaintext",
  },
  // A header breaks only at spaces, in Chinese and Japanese too, however
  // narrow the screen: the table grows and scrolls sideways in its own box
  // instead.
  ".cm-md-table th": {
    fontWeight: "600",
    backgroundColor: "var(--panel)",
    wordBreak: "keep-all",
    hyphens: "manual",
  },
  ".cm-md-table tr:nth-child(2n+3) td": { backgroundColor: "var(--panel)" },
  ".cm-md-table :is(th, td):focus": {
    boxShadow: "inset 0 0 0 2px var(--ring, var(--accent))",
  },
  ".cm-tooltip": {
    backgroundColor: "var(--bg)",
    color: "var(--fg)",
    border: "2px solid var(--fg)",
    fontFamily: "var(--type-sans)",
  },
  // the list is never wider than the editor's card (--md-tip-width, kept by
  // layout.ts), and a long name wraps rather than hide its end
  ".cm-tooltip.cm-md-complete": { maxWidth: "var(--md-tip-width, calc(100vw - 1rem))" },
  ".cm-tooltip.cm-md-complete > ul": {
    fontFamily: "var(--type-sans)",
    maxHeight: "16rem",
    minWidth: "min(15.625rem, calc(var(--md-tip-width, 100vw) - 4px))",
    maxWidth: "none",
    whiteSpace: "normal",
  },
  ".cm-tooltip.cm-md-complete > ul > li": {
    overflowWrap: "anywhere",
    padding: "0.375rem 0.75rem",
    minHeight: "var(--target, 2.75rem)",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: "0.5rem",
  },
  ".cm-tooltip.cm-md-complete > ul > li[aria-selected]": {
    backgroundColor: "var(--sel)",
    color: "var(--fg)",
  },
  // a name reads in its own direction: @dana-k stays @dana-k in a Hebrew page
  ".cm-completionLabel, .cm-md-name, .cm-completionDetail": { unicodeBidi: "plaintext" },
  // the label takes the room left beside the value and wraps in it, or goes
  // under a long value; the note keeps to the row's end
  ".cm-md-name": { flex: "1 1 8rem", minWidth: "0" },
  // words in the other direction line up where the row starts, as the
  // rest of it does, not where their own direction starts
  ".cm-md-name:dir(ltr)": { textAlign: "left" },
  ".cm-md-name:dir(rtl)": { textAlign: "right" },
  // the detail is a note of its own, muted and smaller, after the label
  ".cm-completionDetail": {
    color: "var(--muted)",
    fontStyle: "normal",
    fontSize: "0.8125rem",
    marginInlineStart: "auto",
    minWidth: "0",
  },
  // a number or a key stays whole on its line; the title beside it wraps
  ".cm-md-reference .cm-completionLabel, .cm-md-key .cm-completionLabel": {
    flex: "none",
    whiteSpace: "nowrap",
  },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700" },
  "@media (forced-colors: active)": {
    ".cm-md-codeblock": { forcedColorAdjust: "auto" },
  },
});
