import { adopt, Base, h } from "./base";

// A table's rows can't cross a shadow boundary, so the table stays the
// caller's and this sheet goes to the root it lives in: on phones each row
// becomes a card, every cell under its column's label.
export const stackCSS = `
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
}
`;

// label gives a table's parts their roles (display:block drops them in
// some browsers) and each body cell its column's header as data-label.
export function label(table: HTMLTableElement): void {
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
  for (const row of table.querySelectorAll("tbody tr")) {
    [...row.children].forEach((cell, i) => {
      const l = heads[i] ?? "";
      if (cell.getAttribute("data-label") !== l) cell.setAttribute("data-label", l);
    });
  }
}

// <piperun-table><table>…</table></piperun-table>: the caller's table,
// read as cards on a phone. It adds no box of its own.
export class PiperunTable extends Base {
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
    this.#watch.observe(this, { childList: true, subtree: true, characterData: true });
  }

  disconnectedCallback(): void {
    this.#watch?.disconnect();
    this.#watch = null;
  }

  protected render(): void {
    const t = this.querySelector(":scope > table");
    if (t instanceof HTMLTableElement) label(t);
  }
}
