// The words the editor shows and says. An app passes its own, in the
// reader's language; these are the defaults. {name} stands for a file's name.
export type EditorLabels = {
  // toolbar names the row of formatting buttons.
  toolbar: string;
  bold: string;
  italic: string;
  strikethrough: string;
  code: string;
  link: string;
  heading: string;
  heading1: string;
  heading2: string;
  heading3: string;
  paragraph: string;
  bulletList: string;
  orderedList: string;
  taskList: string;
  quote: string;
  codeBlock: string;
  table: string;
  math: string;
  diagram: string;
  image: string;
  footnote: string;
  rule: string;
  note: string;
  tip: string;
  important: string;
  warning: string;
  caution: string;
  undo: string;
  redo: string;
  // source names the switch between the written page and its markdown.
  source: string;
  // on and off are said after a format's name when it is turned on or off.
  on: string;
  off: string;
  // checked and unchecked are a task's two states.
  checked: string;
  unchecked: string;
  // uploading is the text that holds an upload's place; uploadFailed says it failed.
  uploading: string;
  uploadFailed: string;
  // addRow, addColumn, deleteRow, deleteColumn change the table the focus is in.
  addRow: string;
  addColumn: string;
  deleteRow: string;
  deleteColumn: string;
  // column and row name a new table's header and cells.
  column: string;
  cell: string;
  // commands names the list a slash opens.
  commands: string;
  // help says how to leave the editor with the keyboard.
  help: string;
};

export const englishLabels: EditorLabels = {
  toolbar: "Formatting",
  bold: "Bold",
  italic: "Italic",
  strikethrough: "Strikethrough",
  code: "Code",
  link: "Link",
  heading: "Heading",
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  paragraph: "Paragraph",
  bulletList: "Bulleted list",
  orderedList: "Numbered list",
  taskList: "Task list",
  quote: "Quote",
  codeBlock: "Code block",
  table: "Table",
  math: "Math",
  diagram: "Diagram",
  image: "Image or file",
  footnote: "Footnote",
  rule: "Divider",
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
  undo: "Undo",
  redo: "Redo",
  source: "Markdown",
  on: "on",
  off: "off",
  checked: "checked",
  unchecked: "not checked",
  uploading: "Uploading {name}",
  uploadFailed: "{name} could not be uploaded. Try again.",
  addRow: "Add a row",
  addColumn: "Add a column",
  deleteRow: "Delete the row",
  deleteColumn: "Delete the column",
  column: "Column",
  cell: "Cell",
  commands: "Insert",
  help: "Press Escape, then Tab, to leave the editor. Alt+F10 moves to the formatting buttons.",
};
