// The words a document's controls, alerts and drawings show. {kind},
// {count}, {n}, {start}, {end} and {ref} stand for what each names. The
// words for drawings, contents, footnotes and snippets are optional: one
// an app doesn't give is said in English.
export type Labels = {
  copy: string;
  copied: string;
  // copyTitle and copyHint head the sheet that shows a block's code when
  // the browser can't copy it (an iPhone over plain http); close closes it.
  copyTitle?: string;
  copyHint?: string;
  close?: string;
  note: string;
  tip: string;
  important: string;
  warning: string;
  caution: string;
  // source names the switch that shows a drawing's source instead.
  source?: string;
  // diagram, chart, map, model and music name a drawing by what it is.
  diagram?: string;
  chart?: string;
  map?: string;
  model?: string;
  music?: string;
  // notDrawn says a block stays as its code.
  notDrawn?: string;
  triangles?: string;
  // turn tells how to turn a 3D model.
  turn?: string;
  // contents names a table of contents.
  contents?: string;
  footnotes?: string;
  // backToReference is a footnote's link back to where it is cited.
  backToReference?: string;
  // lines and line head a snippet of code a permalink points at.
  lines?: string;
  line?: string;
};

// AllLabels are the words with every one given, as the renderer uses them.
export type AllLabels = Required<Labels>;

export const englishLabels: AllLabels = {
  copy: "Copy",
  copied: "Copied",
  copyTitle: "Copy the code",
  copyHint:
    "This browser can't copy from the page here. The code is selected: copy it from the box.",
  close: "Close",
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
  source: "Source",
  diagram: "{kind} diagram",
  chart: "{kind} chart",
  map: "Map",
  model: "3D model",
  music: "Sheet music",
  notDrawn: "This {kind} block couldn't be drawn, so it shows as its source.",
  triangles: "{count} triangles",
  turn: "Drag, or use the arrow keys, to turn it; plus and minus zoom.",
  contents: "Contents",
  footnotes: "Footnotes",
  backToReference: "Back to reference {n}",
  lines: "Lines {start} to {end} in {ref}",
  line: "Line {start} in {ref}",
};
