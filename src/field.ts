import { Base, h } from "./base";
import type { PiperunEditor } from "./editor";
import type { PiperunSelect } from "./select";

const chevron =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M2 4l4 4 4-4' fill='none' stroke='%23887c70' stroke-width='2.2'/%3E%3C/svg%3E\")";

const css = `
:host { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
.label { font-weight: 600; cursor: default; }
.hint { font-size: 12.5px; color: var(--muted); }
.error { font-weight: 600; color: var(--fg); border-inline-start: 4px solid var(--fail); padding-inline-start: 0.5rem; }
::slotted(input), ::slotted(select), ::slotted(textarea) {
  min-height: var(--target, 2.75rem); border: 2px solid var(--muted); background: var(--bg); color: var(--fg);
  padding: 0.5rem 0.625rem; font: inherit; font-weight: 400; border-radius: 0;
}
::slotted(select) {
  appearance: none; padding-inline-end: 2.25rem; cursor: pointer;
  background-image: ${chevron}; background-repeat: no-repeat; background-position: right 0.75rem center;
}
:host(:dir(rtl)) ::slotted(select) { background-position: left 0.75rem center; }
::slotted([aria-invalid="true"]) { border-color: var(--fail); }
@media (pointer: coarse) {
  ::slotted(input), ::slotted(select), ::slotted(textarea) { font-size: max(16px, 1em); }
}
`;

const controls =
  "input, select, textarea, piperun-select, piperun-date-picker, piperun-editor, piperun-code-editor";

// <piperun-field label="Name" hint="Shown on the nodes page"><input></piperun-field>:
// a labelled input, select, piperun-select, piperun-editor or textarea. The control stays the caller's (so
// forms and events work as ever); the field names it, describes it with
// hint or error, and marks it invalid while error is set.
export class PiperunField extends Base {
  static observedAttributes = ["label", "hint", "error"];
  #label = h("span", { class: "label", part: "label", "aria-hidden": "true" });
  #hint = h("span", { class: "hint", part: "hint" });
  #error = h("span", { class: "error", part: "error", role: "alert" });
  #slot = h("slot");

  constructor() {
    super(css);
    this.root.append(this.#label, this.#slot, this.#hint, this.#error);
    this.#slot.addEventListener("slotchange", () => this.render());
    this.#label.addEventListener("click", () => this.control?.focus());
  }

  // control is the input, select, piperun-select, piperun-editor or
  // textarea the field labels.
  get control():
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLTextAreaElement
    | PiperunSelect
    | PiperunEditor
    | null {
    for (const n of this.#slot.assignedElements({ flatten: true })) {
      if (n.matches(controls)) return n as HTMLInputElement;
      const inner = n.querySelector<HTMLInputElement>(controls);
      if (inner) return inner;
    }
    return null;
  }

  protected render(): void {
    const label = this.getAttribute("label") ?? "";
    const hint = this.getAttribute("hint") ?? "";
    const error = this.getAttribute("error") ?? "";
    this.#label.textContent = label;
    this.#label.hidden = !label;
    this.#hint.textContent = hint;
    this.#hint.hidden = !hint;
    this.#error.textContent = error;
    this.#error.hidden = !error;
    const c = this.control;
    if (!c) return;
    // The shadow root's text can't be referenced by id from the control, so
    // the words go onto it.
    const own =
      c.hasAttribute("aria-labelledby") ||
      (c.hasAttribute("aria-label") && c.dataset.piperunLabel !== "on");
    if (label && !own) {
      c.setAttribute("aria-label", label);
      c.dataset.piperunLabel = "on";
    }
    const description = [error, hint].filter(Boolean).join(". ");
    if (description) c.setAttribute("aria-description", description);
    else c.removeAttribute("aria-description");
    if (error) c.setAttribute("aria-invalid", "true");
    else c.removeAttribute("aria-invalid");
  }
}
