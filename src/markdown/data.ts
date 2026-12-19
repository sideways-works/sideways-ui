import type { Element, ElementContent, Root } from "hast";
import { toString as text } from "hast-util-to-string";
import { visit } from "unist-util-visit";

// The largest CSV or TSV block shown as a table, and the most rows.
const maxBytes = 1024 * 1024;
const maxRows = 5000;

// parseCSV reads RFC 4180 CSV: quoted fields may hold commas, quotes
// (doubled) and line breaks.
export function parseCSV(s: string, sep = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === sep) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f !== ""));
}

// parseTSV reads tab-separated values: one row a line, no quoting.
export const parseTSV = (s: string): string[][] =>
  s
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "")
    .map((l) => l.split("\t"));

const number = /^[-+]?(?:\d{1,3}(?:[,\s]\d{3})*|\d+)(?:\.\d+)?%?$/;

const el = (
  tagName: string,
  properties: Element["properties"],
  children: ElementContent[],
): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});

// table is the rows as a table with the first as its head; a column of
// numbers lines up at its end.
function table(rows: string[][]): Element {
  const width = Math.max(...rows.map((r) => r.length));
  const [head = [], ...body] = rows.slice(0, maxRows + 1);
  const numeric = Array.from(
    { length: width },
    (_, i) =>
      body.length > 0 && body.every((r) => (r[i] ?? "") === "" || number.test((r[i] ?? "").trim())),
  );
  const cell = (tag: string, v: string, i: number) =>
    el(tag, numeric[i] ? { className: ["num"] } : {}, [{ type: "text", value: v }]);
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
  return el("table", {}, [
    el("thead", {}, [
      el(
        "tr",
        {},
        pad(head).map((v, i) => cell("th", v, i)),
      ),
    ]),
    el(
      "tbody",
      {},
      body.map((r) =>
        el(
          "tr",
          {},
          pad(r).map((v, i) => cell("td", v, i)),
        ),
      ),
    ),
  ]);
}

// rehypeDataTables shows each csv and tsv block as a table, with its source
// kept behind it for the Source switch.
export const rehypeDataTables = () => (tree: Root) => {
  visit(tree, "element", (pre, index, parent) => {
    if (pre.tagName !== "pre" || index === undefined || !parent) return;
    const code = pre.children.find(
      (k): k is Element => k.type === "element" && k.tagName === "code",
    );
    const classes = Array.isArray(code?.properties.className)
      ? code.properties.className.map(String)
      : [];
    const lang = classes.find((k) => k === "language-csv" || k === "language-tsv");
    if (!code || !lang) return;
    const source = text(code);
    if (source.length > maxBytes) return;
    const rows = lang === "language-csv" ? parseCSV(source) : parseTSV(source);
    if (rows.length < 1) return;
    parent.children[index] = el(
      "figure",
      { className: ["drawn", "data"], dataKind: lang.slice(9).toUpperCase() },
      [
        el("div", { className: ["table"] }, [table(rows)]),
        el("div", { className: ["source"], hidden: true }, [pre]),
      ],
    );
  });
};
