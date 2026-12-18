import { Base, h } from "./base";

const css = `
:host { display: inline-flex; vertical-align: middle; }
:host([hidden]) { display: none; }
button {
  flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
  min-height: 2.75rem; padding-inline: 0.875rem; border: 2px solid currentColor;
  font-weight: 600; cursor: pointer; text-align: center;
}
:host([size="small"]) button { min-height: var(--target, 2.75rem); font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
:host([variant="primary"]) button { border-color: var(--fg); background: var(--fg); color: var(--bg); }
:host([variant="danger"]) button { border-color: var(--fail); background: var(--fail); color: var(--on-status); }
:host([variant="confirm"]) button { border-color: var(--pass); background: var(--pass); color: var(--on-status); }
:host([variant="quiet"]) button { border-color: transparent; }
:host([variant="quiet"]) button:hover { background: var(--sel); }
button[aria-pressed="true"] { border-color: var(--fg); background: var(--fg); color: var(--bg); }
button:disabled { opacity: 0.6; cursor: default; }
button.only { padding-inline: 0; min-width: 2.75rem; }
:host([size="small"]) button.only { min-width: var(--target, 2.75rem); }
`;

export type ButtonVariant = "secondary" | "primary" | "danger" | "confirm" | "quiet";

// <piperun-button variant="primary" type="submit">Save</piperun-button>: a
// native button in piperun's look; the label is the caller's. type
// submit or reset acts on the form it is in. pressed makes it a toggle.
// icon puts an icon before the label; with no label it is an icon button,
// named by its label attribute.
export class PiperunButton extends Base {
  static formAssociated = true;
  static observedAttributes = ["disabled", "pressed", "type", "variant", "size", "icon", "label"];
  #slot = h("slot");
  #icon = document.createElement("piperun-icon");
  #button = h("button", { type: "button", part: "button" }, this.#icon, this.#slot);
  #internals: ElementInternals | null = null;

  constructor() {
    super(css, { delegatesFocus: true });
    this.#icon.setAttribute("size", "16");
    this.#icon.setAttribute("part", "icon");
    this.root.append(this.#button);
    this.#slot.addEventListener("slotchange", () => this.render());
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    this.#button.addEventListener("click", () => {
      const form = this.#internals?.form ?? this.closest("form");
      if (!form || this.disabled) return;
      if (this.type === "submit") form.requestSubmit();
      if (this.type === "reset") form.reset();
    });
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }
  set disabled(v: boolean) {
    this.toggleAttribute("disabled", v);
  }

  get pressed(): boolean | null {
    const p = this.getAttribute("pressed");
    return p === null ? null : p !== "false";
  }
  set pressed(v: boolean | null) {
    if (v === null) this.removeAttribute("pressed");
    else this.setAttribute("pressed", String(v));
  }

  get type(): "button" | "submit" | "reset" {
    const t = this.getAttribute("type");
    return t === "submit" || t === "reset" ? t : "button";
  }
  set type(v: "button" | "submit" | "reset") {
    this.setAttribute("type", v);
  }

  get variant(): ButtonVariant {
    const v = this.getAttribute("variant");
    return v === "primary" || v === "danger" || v === "confirm" || v === "quiet" ? v : "secondary";
  }
  set variant(v: ButtonVariant) {
    this.setAttribute("variant", v);
  }

  override focus(options?: FocusOptions): void {
    this.#button.focus(options);
  }

  protected render(): void {
    const icon = this.getAttribute("icon");
    if (icon) this.#icon.setAttribute("name", icon);
    this.#icon.hidden = !icon;
    // An icon and nothing else: the button is square and named by label.
    const only =
      !!icon &&
      !this.#slot
        .assignedNodes({ flatten: true })
        .some((n) => n.nodeType === Node.ELEMENT_NODE || n.textContent?.trim());
    this.#button.classList.toggle("only", only);
    const label = this.getAttribute("label");
    if (only && label) this.#button.setAttribute("aria-label", label);
    else this.#button.removeAttribute("aria-label");
    this.#button.disabled = this.disabled;
    const p = this.pressed;
    if (p === null) this.#button.removeAttribute("aria-pressed");
    else this.#button.setAttribute("aria-pressed", String(p));
  }
}
