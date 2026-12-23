import { adopt, Base, h } from "./base";

// A table's rows can't cross a shadow boundary, so the table stays the
// caller's and this sheet goes to the root it lives in: on phones each row
// becomes a card, its key cells under their columns' labels and the rest
// folded behind the card's More.
export const stackCSS = `
piperun-table > table tbody > tr > [data-fold] { display: none; }
@media (max-width: 639px) {
  piperun-table > table thead {
    position: absolute; width: 1px; height: 1px; overflow: hidden;
    clip-path: inset(50%); white-space: nowrap;
  }
  piperun-table > table,
  piperun-table > table tbody,
  piperun-table > table tr,
  piperun-table > table tbody > tr > * {
    display: block; width: 100%;
  }
  piperun-table > table tbody > tr {
    border-bottom: 2px solid var(--line);
    padding-block: 0.5rem;
  }
  piperun-table > table tbody > tr > * {
    padding: 0.25rem 0.75rem; text-align: start; word-break: normal; overflow-wrap: anywhere;
  }
  piperun-table > table tbody > tr > *:empty { display: none; }
  piperun-table > table tbody > tr > [data-label]:not([data-label=""])::before {
    content: attr(data-label); display: block; font-size: 0.75rem; font-weight: 600;
    letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted);
  }
  piperun-table > table tbody > tr > th[scope="row"] { font-size: 1rem; }
  piperun-table > table tbody > tr:not([data-open]) > [data-more] { display: none; }
  piperun-table > table tbody > tr > [data-fold] { display: block; }
  piperun-table[card-columns="2"] > table tbody > tr {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 0.25rem;
  }
  piperun-table[card-columns="2"] > table tbody > tr > * { width: auto; min-width: 0; }
  piperun-table[card-columns="2"] > table tbody > tr > :first-child,
  piperun-table[card-columns="2"] > table tbody > tr > [data-wide],
  piperun-table[card-columns="2"] > table tbody > tr > [data-label=""],
  piperun-table[card-columns="2"] > table tbody > tr > [data-fold] {
    grid-column: 1 / -1;
  }
  piperun-table > table tbody > tr > [data-fold] > button {
    display: inline-flex; align-items: center; gap: 0.375rem; min-height: var(--target, 2.75rem);
    padding-inline: 0.75rem; border: 2px solid currentColor; background: transparent;
    color: inherit; font: inherit; font-weight: 600; cursor: pointer;
  }
  piperun-table > table tbody > tr > [data-fold] > button::after {
    content: ""; width: 0.45em; height: 0.45em; border: solid currentColor;
    border-width: 0 2px 2px 0; transform: translateY(-0.15em) rotate(45deg);
  }
  piperun-table > table tbody > tr[data-open] > [data-fold] > button::after {
    transform: translateY(0.1em) rotate(-135deg);
  }
}
`;

// Fold is how a table folds on a phone: the 1-based columns that stay on
// every card ("all" for every one), and the toggle's words.
export type Fold = { keys: number[] | "all"; more: string; less: string };

const defaultKeys = [1, 2, 3];

// keysOf reads "1 2 5" as columns and "all" as every column. A table that
// names none in the attribute takes the header cells marked key, else its
// first three.
export function keysOf(attr: string | null, table?: HTMLTableElement | null): number[] | "all" {
  if (attr?.trim() === "all") return "all";
  const keys = (attr ?? "")
    .split(/[\s,]+/)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  if (keys.length > 0) return keys;
  const heads = [...(table?.querySelectorAll("thead tr:last-child > *") ?? [])];
  const marked = heads.flatMap((th, i) => (th.hasAttribute("key") ? [i + 1] : []));
  return marked.length > 0 ? marked : defaultKeys;
}

// label gives a table's parts their roles (display:block drops them in
// some browsers) and each body cell its column's header as data-label.
export function label(
  table: HTMLTableElement,
  fold: Fold = { keys: defaultKeys, more: "More", less: "Less" },
): void {
  const role = (el: Element, r: string) => {
    if (el.getAttribute("role") !== r) el.setAttribute("role", r);
  };
  role(table, "table");
  for (const g of table.querySelectorAll(":scope > thead, :scope > tbody")) role(g, "rowgroup");
  for (const r of table.querySelectorAll("tr")) role(r, "row");
  for (const c of table.querySelectorAll("thead th")) role(c, "columnheader");
  for (const c of table.querySelectorAll("tbody th")) role(c, "rowheader");
  for (const c of table.querySelectorAll("tbody td")) role(c, "cell");
  // A header only screen readers hear (sr-only) labels nothing on screen.
  const seen = (head: Element) => {
    if (head.classList.contains("sr-only")) return "";
    const c = head.cloneNode(true) as Element;
    for (const hidden of c.querySelectorAll(".sr-only")) hidden.remove();
    return c.textContent?.trim() ?? "";
  };
  const heads = [...table.querySelectorAll("thead tr:last-child > *")].map(seen);
  // A column without a visible header holds actions; it stays on the card.
  const kept = (i: number) => fold.keys === "all" || fold.keys.includes(i + 1) || !heads[i];
  for (const row of table.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
    const cells = [...row.children].filter((c) => !c.hasAttribute("data-fold"));
    let folded = false;
    cells.forEach((cell, i) => {
      const l = heads[i] ?? "";
      if (cell.getAttribute("data-label") !== l) cell.setAttribute("data-label", l);
      const more = !kept(i);
      if (cell.hasAttribute("data-more") !== more) cell.toggleAttribute("data-more", more);
      if (more && cell.textContent?.trim()) folded = true;
    });
    toggle(row, folded, cells[0]?.textContent?.trim().slice(0, 60) ?? "", fold);
  }
}

// toggle keeps the row's More at its end while something is folded.
function toggle(row: HTMLTableRowElement, folded: boolean, name: string, fold: Fold) {
  let cell = row.querySelector<HTMLElement>(":scope > [data-fold]");
  if (!folded) {
    cell?.remove();
    row.removeAttribute("data-open");
    return;
  }
  if (!cell) {
    const button = h("button", { type: "button", "aria-expanded": "false" });
    button.addEventListener("click", () => {
      row.toggleAttribute("data-open");
      say(row, button, name, fold);
    });
    // Not a td: the table's own cells stay as the caller wrote them.
    cell = h("div", { "data-fold": "", role: "cell" }, button);
  }
  if (row.lastElementChild !== cell) row.append(cell);
  const button = cell.firstElementChild as HTMLButtonElement;
  say(row, button, name, fold);
}

function say(row: HTMLTableRowElement, button: HTMLButtonElement, name: string, fold: Fold) {
  const open = row.hasAttribute("data-open");
  const word = open ? fold.less : fold.more;
  const label = name ? `${word}: ${name}` : word;
  if (button.textContent !== word) button.textContent = word;
  if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
  if (button.getAttribute("aria-expanded") !== String(open))
    button.setAttribute("aria-expanded", String(open));
}

// <piperun-table keys="1 2 5" more="More" less="Less"><table>…</table></piperun-table>:
// the caller's table, read as cards on a phone. keys names the columns
// every card shows, or "all"; without it, the header cells marked key, else
// the first three. The rest fold behind each card's More. card-columns="2"
// sets a card's cells two across under their labels, so a card shows more
// columns in the same height; its first cell, a cell marked data-wide, a
// cell without a label (actions) and More take the whole width. It adds no
// box of its own.
export class PiperunTable extends Base {
  static observedAttributes = ["keys", "more", "less", "card-columns"];
  #watch: MutationObserver | null = null;

  constructor() {
    super(":host { display: contents; }");
    this.root.append(h("slot"));
  }

  override connectedCallback(): void {
    const root = this.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) adopt(root, [stackCSS]);
    this.render();
    this.#watch?.disconnect();
    this.#watch = new MutationObserver(() => this.render());
    this.#watch.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["key"],
    });
  }

  disconnectedCallback(): void {
    this.#watch?.disconnect();
    this.#watch = null;
  }

  protected render(): void {
    const t = this.querySelector(":scope > table");
    if (t instanceof HTMLTableElement)
      label(t, {
        keys: keysOf(this.getAttribute("keys"), t),
        more: this.getAttribute("more") ?? "More",
        less: this.getAttribute("less") ?? "Less",
      });
  }
}
