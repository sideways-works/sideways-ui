import { Base, h } from "./base";
import { iconSVG } from "./icons";

const css = `
:host { display: block; }
:host([hidden]) { display: none; }
summary {
  display: flex; align-items: center; gap: 0.5rem; min-height: var(--target, 2.75rem);
  padding-inline: 0.25rem; font-weight: 600; cursor: pointer; list-style: none;
  -webkit-user-select: none; user-select: none;
}
summary::-webkit-details-marker { display: none; }
summary::marker { content: ""; }
summary:hover { background: var(--sel); }
.chevron { flex-shrink: 0; color: var(--muted); transition: rotate 150ms ease-out; }
:host(:dir(rtl)) .chevron { scale: -1 1; }
details[open] > summary .chevron { rotate: 90deg; }
:host(:dir(rtl)) details[open] > summary .chevron { rotate: -90deg; }
.body { padding-inline-start: calc(0.25rem + 14px + 0.5rem); padding-block-end: 0.5rem; }
`;

// <piperun-disclosure open><span slot="summary">src</span>…</piperun-disclosure>:
// a native details and summary, so the keyboard, readers and find in page
// work as ever, with a summary row of a touch target's height and the
// house chevron for a marker in every browser, turned while open. open
// follows the state either way, and a toggle event says when it changed.
export class PiperunDisclosure extends Base {
  static observedAttributes = ["open"];
  #details = h("details", { part: "details" });
  #summary = h("summary", { part: "summary" });

  constructor() {
    super(css);
    const chevron = iconSVG("chevron", 14);
    chevron.classList.add("chevron");
    this.#summary.append(chevron, h("slot", { name: "summary" }));
    this.#details.append(this.#summary, h("div", { class: "body", part: "body" }, h("slot")));
    this.root.append(this.#details);
    // details' own toggle neither bubbles nor leaves the shadow root.
    this.#details.addEventListener("toggle", () => {
      const open = this.#details.open;
      if (this.open !== open) this.toggleAttribute("open", open);
      const states = { oldState: open ? "closed" : "open", newState: open ? "open" : "closed" };
      this.dispatchEvent(
        typeof ToggleEvent === "function"
          ? new ToggleEvent("toggle", states)
          : Object.assign(new Event("toggle"), states),
      );
    });
  }

  get open(): boolean {
    return this.hasAttribute("open");
  }
  set open(v: boolean) {
    this.toggleAttribute("open", !!v);
  }

  // summary is the row that opens and closes it.
  get summary(): HTMLElement {
    return this.#summary;
  }

  override focus(options?: FocusOptions): void {
    this.#summary.focus(options);
  }

  protected render(): void {
    if (this.#details.open !== this.open) this.#details.open = this.open;
  }
}
