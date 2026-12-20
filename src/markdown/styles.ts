import controlsCSS from "../../controls.css?raw";

// GitHub's reading measure and rhythm in the tokens' type and colors.
// Code blocks are dark in both themes. Task list boxes
// take the page's control looks, at the size of the text.
export const markdownCSS = `
${controlsCSS}
:host { display: block; color: var(--fg); font-family: var(--type-sans); }
:host([inline]) { display: inline; }
.body { line-height: 1.5; overflow-wrap: break-word; max-width: 60rem; }
:host([inline]) .body { display: inline; max-width: none; }
.pending { white-space: pre-wrap; }
.body > :first-child, .body > .markdown-heading:first-child > * { margin-top: 0 !important; }
.body > :last-child { margin-bottom: 0 !important; }
p, blockquote, ul, ol, dl, table, pre, details, .code, .markdown-alert, figure, nav.toc { margin: 0 0 1rem; }
h1, h2, h3, h4, h5, h6 {
  margin: 1.5rem 0 1rem; font-weight: 600; line-height: 1.25; font-family: var(--type-display);
}
h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: var(--rule) solid var(--line); }
h2 { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: var(--rule) solid var(--line); }
h3 { font-size: 1.25em; }
h4 { font-size: 1em; }
h5 { font-size: 0.875em; }
h6 { font-size: 0.85em; color: var(--muted); }
/* A heading's permalink follows its words inside the text's box (never in
   a gutter a card's edge cuts off), shown on hover or keyboard focus. On a
   screen that can't hover it stays out of sight, since a tap would leave it
   showing, but keeps its place: a link to the heading lands on it. */
.markdown-heading { display: flex; align-items: baseline; gap: 0.5rem; margin: 1.5rem 0 1rem; }
.markdown-heading > :is(h1, h2, h3, h4, h5, h6) { flex: 0 1 auto; min-width: 0; margin: 0; }
.markdown-heading:has(> :is(h1, h2)) {
  padding-bottom: 0.3em; border-bottom: var(--rule) solid var(--line);
}
.markdown-heading > :is(h1, h2) { padding-bottom: 0; border-bottom: 0; }
.markdown-heading .anchor {
  flex: none; align-self: center; display: flex; align-items: center; padding: 0.25rem;
  color: var(--fg); opacity: 0;
}
.markdown-heading:hover .anchor, .anchor:focus-visible { opacity: 1; }
@media (hover: none) {
  .markdown-heading .anchor:not(:focus-visible) { opacity: 0; pointer-events: none; }
}
.octicon { display: inline-block; fill: currentColor; vertical-align: text-bottom; overflow: visible; }
a { color: inherit; text-decoration: underline; text-underline-offset: 0.15em; }
a:hover { text-decoration-thickness: 2px; }
strong, b { font-weight: 600; }
em, i { font-style: italic; }
del, s, strike { text-decoration: line-through; }
ul, ol { padding-inline-start: 2em; }
ul { list-style: disc; }
ol { list-style: decimal; }
ul ul, ol ul { list-style: circle; }
ol ol, ul ol { list-style: lower-roman; }
li + li { margin-top: 0.25em; }
li > p { margin-top: 1rem; }
ul ul, ul ol, ol ol, ol ul { margin-bottom: 0; }
.contains-task-list { list-style: none; padding-inline-start: 0.4em; }
.task-list-item input { width: 1em; height: 1em; margin-inline-end: 0.4em; vertical-align: -0.125em; font-size: inherit; }
dl dt { font-weight: 600; font-style: italic; margin-top: 1rem; }
dl dd { margin-inline-start: 0; padding-inline: 1rem; }
blockquote {
  padding: 0 1em; color: var(--muted); border-inline-start: 0.25em solid var(--line);
}
hr { height: 0.25em; margin: 1.5rem 0; background: var(--line); border: 0; }
img { max-width: 100%; box-sizing: content-box; }
img[align="right"] { padding-inline-start: 1.25em; }
img[align="left"] { padding-inline-end: 1.25em; }
picture img { display: inline-block; }
table { display: block; width: max-content; max-width: 100%; overflow: auto; border-collapse: collapse; }
th, td { padding: 6px 13px; border: 1px solid var(--line); }
th { font-weight: 600; }
tr { background: var(--bg); }
tr:nth-child(2n) { background: var(--panel); }
td > :last-child { margin-bottom: 0; }
code, kbd, samp, tt { font-family: var(--type-mono); font-size: 85%; }
:not(pre) > code {
  padding: 0.2em 0.4em; background: var(--sel); white-space: break-spaces;
}
kbd {
  display: inline-block; padding: 0.2em 0.4em; line-height: 1; vertical-align: middle;
  background: var(--panel); border: 1px solid var(--line); box-shadow: inset 0 -2px 0 var(--line);
}
sub, sup { font-size: 75%; line-height: 0; position: relative; vertical-align: baseline; }
sup { top: -0.5em; }
sub { bottom: -0.25em; }
details summary { cursor: pointer; }
details > :not(summary) { margin-top: 1rem; }
.code { position: relative; }
pre {
  margin: 0; padding: 1rem; overflow: auto; font-size: 85%; line-height: 1.45;
  background: var(--term); color: var(--term-fg); white-space: pre; word-wrap: normal;
  font-family: var(--type-mono); direction: ltr; text-align: left;
}
pre code { font-size: 100%; padding: 0; background: none; white-space: pre; }
.copy {
  position: absolute; inset-block-start: 0.5rem; inset-inline-end: 0.5rem; padding: 0.25rem 0.6rem;
  font: 600 0.75rem var(--type-sans); color: var(--term-fg); background: var(--term);
  border: var(--rule) solid var(--term-muted); cursor: pointer; opacity: 0;
}
.code:hover .copy, .copy:focus-visible { opacity: 1; }
/* On touch screens the button stays visible, so it sits in its own row
   above the code instead of covering the first line. */
@media (hover: none) {
  .code { display: flex; flex-direction: column; background: var(--term); }
  .copy { position: static; align-self: flex-end; opacity: 1; min-height: 44px; margin: 0.25rem; }
}
figure { margin-inline: 0; }
.drawn { position: relative; display: flex; flex-direction: column; gap: 0.25rem; }
.drawn .tools { display: flex; justify-content: flex-end; }
.view-source {
  padding: 0.25rem 0.6rem; font: 600 0.75rem var(--type-sans); color: var(--fg); background: var(--panel);
  border: var(--rule) solid var(--line); cursor: pointer;
}
.view-source:hover { border-color: var(--fg); }
.view-source[aria-pressed="true"] { background: var(--fg); color: var(--bg); border-color: var(--fg); }
@media (pointer: coarse) { .view-source { min-height: 44px; min-width: 44px; } }
.drawn .graphic { overflow: auto; }
.drawn .source > .code, .drawn .source > pre { margin: 0; }
.drawn.data .table { overflow: auto; }
.drawn.data table { margin: 0; }
td.num, th.num { text-align: end; font-variant-numeric: tabular-nums; }
.not-drawn { color: var(--muted); font-size: 0.875em; margin-bottom: 0.5rem; }
nav.toc { padding: 0.5rem 1rem; background: var(--panel); border-inline-start: 0.25em solid var(--line); }
nav.toc ul { list-style: none; padding-inline-start: 1rem; margin: 0; }
nav.toc > ul { padding-inline-start: 0; }
nav.toc li + li, nav.toc li > ul { margin-top: 0.25em; }
.swatch {
  display: inline-block; width: 0.8em; height: 0.8em; margin-inline-start: 0.3em; vertical-align: -0.05em;
  border: 1px solid var(--fg); border-radius: 50%;
}
.snippet { border: var(--rule) solid var(--line); }
.snippet figcaption {
  display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; padding: 0.5rem 0.75rem; font-size: 0.875em;
  background: var(--panel); border-bottom: var(--rule) solid var(--line);
}
.snippet figcaption a { font-family: var(--type-mono); font-weight: 600; unicode-bidi: plaintext; }
.snippet figcaption span { color: var(--muted); }
.snippet-code { display: flex; background: var(--term); direction: ltr; }
.snippet-code .gutter {
  padding: 1rem 0.5rem 1rem 0.75rem; font: 85%/1.45 var(--type-mono); color: var(--term-muted);
  white-space: pre; text-align: right; user-select: none;
}
.snippet-code > .code, .snippet-code > pre { flex: 1; min-width: 0; margin: 0; }
math[display="block"] { display: block; display: block math; margin: 0 0 1rem; overflow-x: auto; }
.footnotes { font-size: 0.75rem; color: var(--muted); border-top: var(--rule) solid var(--line); }
.footnotes ol { padding-inline-start: 1rem; }
.footnotes li:target, :target { outline: 2px dashed var(--ask); }
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden;
  clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}
.markdown-alert {
  padding: 0.5rem 1rem; color: inherit; border-inline-start: 0.25em solid var(--alert);
  background: var(--panel);
}
.markdown-alert > :last-child { margin-bottom: 0; }
.markdown-alert-title { display: flex; align-items: center; gap: 0.5rem; font-weight: 600; line-height: 1; color: var(--fg); }
.markdown-alert-title .octicon { color: var(--alert); }
.markdown-alert-note { --alert: var(--ask); }
.markdown-alert-tip { --alert: var(--pass); }
.markdown-alert-important { --alert: var(--grape); }
.markdown-alert-warning { --alert: var(--run); }
.markdown-alert-caution { --alert: var(--fail); }
g-emoji { font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; font-style: normal; }
`;
