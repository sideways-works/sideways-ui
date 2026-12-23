import { Base, h } from "./base";

const css = `
:host { display: block; container-type: inline-size; }
:host([hidden]) { display: none; }
fieldset {
  min-width: 0; margin: 0; border: 2px solid var(--fg);
  padding: 0.5rem 1rem 1.25rem;
}
legend {
  padding-inline: 0.375rem; max-width: 100%;
  font-family: var(--type-sans); font-size: 1.125rem; line-height: 1.75rem; font-weight: 600;
  overflow-wrap: anywhere;
}
legend:empty { display: none; }
.hint { margin-bottom: 0.75rem; font-size: 0.8125rem; color: var(--muted); max-width: 34rem; }
.hint:empty { display: none; }
.body { display: flex; flex-direction: column; gap: 1.25rem; min-width: 0; }
@container (min-width: 40rem) {
  fieldset { padding-inline: 1.25rem; }
  :host([columns="2"]) .body {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem 1rem; max-width: 34rem;
  }
}
`;

let next = 0;

// <piperun-fieldset legend="Where it runs" hint="…"><piperun-field …>…</piperun-fieldset>:
// a group of fields under its name, in the house look: an ink rule around
// them and the name set in the rule. Readers hear it as a group named by
// legend, described by hint. columns="2" sets the fields two across where
// the group is wide enough. Its fields stay the caller's, in the caller's
// form; the group doesn't disable them: for that, put the fields in a
// fieldset of the caller's own (display: contents) inside it.
export class PiperunFieldset extends Base {
  static observedAttributes = ["legend", "hint"];
  #id = `piperun-fieldset-${++next}`;
  #legend = h("legend", { part: "legend" });
  #hint = h("p", { class: "hint", part: "hint", id: `${this.#id}-hint` });
  #set = h(
    "fieldset",
    { part: "fieldset" },
    this.#legend,
    this.#hint,
    h("div", { class: "body", part: "body" }, h("slot")),
  );

  constructor() {
    super(css);
    this.root.append(this.#set);
  }

  protected render(): void {
    this.#legend.textContent = this.getAttribute("legend") ?? "";
    this.#hint.textContent = this.getAttribute("hint") ?? "";
    if (this.#hint.textContent) this.#set.setAttribute("aria-describedby", this.#hint.id);
    else this.#set.removeAttribute("aria-describedby");
  }
}
