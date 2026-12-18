import { Base, h, upgrade } from "./base";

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
button[aria-busy="true"] { cursor: progress; }
.spinner { flex-shrink: 0; width: 16px; height: 16px; animation: spin 0.8s linear infinite; }
.spinner circle { fill: none; stroke: currentColor; stroke-width: 2; stroke-dasharray: 28.3 37.7; }
@keyframes spin { to { rotate: 1turn; } }
/* Without an icon the spinner goes before the label, and the padding gives
   up what the spinner takes, so the button keeps its width. */
button.lead .spinner { width: 0.75rem; height: 0.75rem; margin-inline-end: -0.25rem; }
button.lead:not(.only) { padding-inline: 0.375rem; }
.live {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap;
}
`;

// spinner draws a three-quarter ring in the house stroke, turning.
function spinner(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({
    class: "spinner",
    part: "spinner",
    viewBox: "0 0 16 16",
    "aria-hidden": "true",
    hidden: "",
  }))
    svg.setAttribute(k, v);
  const ring = document.createElementNS(ns, "circle");
  for (const [k, v] of Object.entries({ cx: "8", cy: "8", r: "6" })) ring.setAttribute(k, v);
  svg.append(ring);
  return svg;
}

export type ButtonVariant = "secondary" | "primary" | "danger" | "confirm" | "quiet";

// <piperun-button variant="primary" type="submit">Save</piperun-button>: a
// native button in the house look; the label is the caller's. type
// submit or reset acts on the form it is in. pressed makes it a toggle.
// icon puts an icon before the label; with no label it is an icon button,
// named by its label attribute. busy shows a spinner and holds every
// click while the caller's work runs, and busy-label is said once as it
// starts.
export class PiperunButton extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "disabled",
    "pressed",
    "type",
    "variant",
    "size",
    "icon",
    "label",
    "busy",
    "busy-label",
  ];
  #slot = h("slot");
  #icon = document.createElement("piperun-icon");
  #spinner = spinner();
  #button = h("button", { type: "button", part: "button" }, this.#icon, this.#spinner, this.#slot);
  // Outside the button, so what it says never joins the button's name.
  #live = h("span", { class: "live", role: "status", part: "live" });
  #internals: ElementInternals | null = null;

  constructor() {
    super(css, { delegatesFocus: true });
    this.#icon.setAttribute("size", "16");
    this.#icon.setAttribute("part", "icon");
    this.root.append(this.#button, this.#live);
    this.#slot.addEventListener("slotchange", () => this.render());
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    // On the host, in the capture phase: a busy button's click reaches
    // nobody, neither the form below nor the page's listeners.
    this.addEventListener(
      "click",
      (e) => {
        if (!this.busy) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      { capture: true },
    );
    const hold = (e: KeyboardEvent) => {
      if (!this.busy || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    this.#button.addEventListener("keydown", hold);
    this.#button.addEventListener("keyup", hold);
    this.#button.addEventListener("click", () => {
      const form = this.#internals?.form ?? this.closest("form");
      if (!form || this.disabled || this.busy) return;
      if (this.type === "submit") form.requestSubmit();
      if (this.type === "reset") form.reset();
    });
    upgrade(this, ["busy", "busyLabel"]);
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }
  set disabled(v: boolean) {
    this.toggleAttribute("disabled", v);
  }

  // busy is the attribute present and not "false": busy="" (as React
  // writes true), busy="true" and a bare busy all count.
  get busy(): boolean {
    const b = this.getAttribute("busy");
    return b !== null && b !== "false";
  }
  set busy(v: boolean | "true" | "false" | null) {
    if (v === null || v === false || v === "false") this.removeAttribute("busy");
    else this.setAttribute("busy", "");
  }

  get busyLabel(): string {
    return this.getAttribute("busy-label") ?? "";
  }
  set busyLabel(v: string) {
    this.setAttribute("busy-label", v);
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
    const busy = this.busy;
    if (icon) this.#icon.setAttribute("name", icon);
    // While busy the spinner takes the icon's place, or goes before the label.
    this.#icon.hidden = !icon || busy;
    this.#spinner.toggleAttribute("hidden", !busy);
    this.#button.classList.toggle("lead", busy && !icon);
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
    // Busy stays focusable, so the focus isn't lost while the work runs.
    this.#button.disabled = this.disabled;
    for (const name of ["aria-busy", "aria-disabled"]) {
      if (busy) this.#button.setAttribute(name, "true");
      else this.#button.removeAttribute(name);
    }
    // Said as busy starts, and again only when it starts again.
    const say = busy ? this.busyLabel : "";
    if (this.#live.textContent !== say) this.#live.textContent = say;
    const p = this.pressed;
    if (p === null) this.#button.removeAttribute("aria-pressed");
    else this.#button.setAttribute("aria-pressed", String(p));
  }
}
