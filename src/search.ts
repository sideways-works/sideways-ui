import { Base, formOf, h, reflect, submit, upgrade } from "./base";
import { iconSVG } from "./icons";

const css = `
:host { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
:host([hidden]) { display: none; }
.label { font-weight: 600; cursor: default; }
:host([label-hidden]) .label {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap;
}
.box { position: relative; display: flex; align-items: center; }
input {
  flex: 1; min-width: 0; min-height: var(--target, 2.75rem);
  border: 2px solid var(--muted); background: var(--bg); color: var(--fg);
  padding-block: 0.5rem; padding-inline: 2.25rem var(--target, 2.75rem);
  font-weight: 400; appearance: none;
}
input::placeholder { color: var(--muted); opacity: 1; }
input::-webkit-search-cancel-button, input::-webkit-search-decoration { appearance: none; display: none; }
input:disabled { opacity: 0.6; cursor: default; }
.glass {
  position: absolute; inset-inline-start: 0.75rem; top: 50%; translate: 0 -50%;
  color: var(--muted); pointer-events: none;
}
.clear {
  position: absolute; inset-block: 0; inset-inline-end: 0;
  width: var(--target, 2.75rem); min-height: var(--target, 2.75rem);
  display: flex; align-items: center; justify-content: center; color: var(--fg); cursor: pointer;
}
.clear:hover { background: var(--sel); }
@media (pointer: coarse) {
  input { font-size: max(16px, 1em); }
}
`;

let next = 0;

// <piperun-search label="Filter files" clear-label="Clear the filter" name="q">:
// a search field with its label (label-hidden keeps it for readers only), a
// magnifier, and a clear button that shows while there is text. It takes
// part in its form under name, sends input and change as an input does,
// submits the form on Enter, and Escape or the button clears it and keeps
// the focus in the field.
export class PiperunSearch extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "label",
    "clear-label",
    "placeholder",
    "value",
    "disabled",
    "autocomplete",
  ];
  #id = `piperun-search-${++next}`;
  #label = h("label", { class: "label", part: "label", for: this.#id });
  #input = h("input", { type: "search", id: this.#id, part: "input", spellcheck: "false" });
  #clear = h("button", { type: "button", class: "clear", part: "clear", hidden: true });
  #internals: ElementInternals | null = null;
  #dirty = false;
  #formDisabled = false;

  constructor() {
    super(css, { delegatesFocus: true });
    const glass = iconSVG("search", 16);
    glass.classList.add("glass");
    this.#clear.append(iconSVG("clear", 14));
    this.root.append(
      this.#label,
      h("div", { class: "box", part: "box" }, glass, this.#input, this.#clear),
    );
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    this.#input.addEventListener("input", () => {
      this.#dirty = true;
      this.#sync();
    });
    // A native change doesn't leave the shadow root: the field sends its own.
    this.#input.addEventListener("change", () => this.#changed());
    this.#input.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.#input.value !== "") {
        e.preventDefault();
        e.stopPropagation();
        this.clear();
      } else if (e.key === "Enter" && !e.isComposing) {
        const form = this.form;
        if (form) {
          e.preventDefault();
          submit(form);
        }
      }
    });
    this.#clear.addEventListener("click", () => this.clear());
    upgrade(this, ["form"]);
  }

  get value(): string {
    return this.#input.value;
  }
  set value(v: string) {
    this.#dirty = true;
    this.#input.value = v;
    this.#sync();
  }

  get name(): string {
    return this.getAttribute("name") ?? "";
  }
  set name(v: string) {
    reflect(this, "name", v);
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }
  set disabled(v: boolean) {
    this.toggleAttribute("disabled", !!v);
  }

  get form(): HTMLFormElement | null {
    return this.#internals?.form ?? formOf(this);
  }
  // form takes the id of a form elsewhere in the page, as the attribute
  // does; React sets the form prop this way.
  set form(id: string | null) {
    reflect(this, "form", id);
  }

  // input is the field's own input, for selection and the like.
  get input(): HTMLInputElement {
    return this.#input;
  }

  // clear empties the field as a person would: input and change go out and
  // the focus stays in the field.
  clear(): void {
    const had = this.#input.value !== "";
    this.value = "";
    this.#input.focus();
    if (!had) return;
    this.#input.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        composed: true,
        inputType: "deleteContentBackward",
      }),
    );
    this.#changed();
  }

  formResetCallback(): void {
    this.#dirty = false;
    this.#input.value = this.getAttribute("value") ?? "";
    this.#sync();
  }

  formDisabledCallback(disabled: boolean): void {
    this.#formDisabled = disabled;
    this.#input.disabled = disabled || this.disabled;
    this.#sync();
  }

  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === "string") this.value = state;
  }

  #changed(): void {
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #sync(): void {
    const v = this.#input.value;
    this.#clear.hidden = v === "" || this.#input.disabled;
    this.#internals?.setFormValue?.(v);
  }

  protected render(): void {
    const label = this.getAttribute("label") ?? "";
    this.#label.textContent = label;
    this.#label.hidden = !label;
    // Without its name the button is for pointers only; Escape clears from the keyboard.
    const clear = this.getAttribute("clear-label");
    if (clear) {
      this.#clear.setAttribute("aria-label", clear);
      this.#clear.removeAttribute("aria-hidden");
      this.#clear.removeAttribute("tabindex");
    } else {
      this.#clear.removeAttribute("aria-label");
      this.#clear.setAttribute("aria-hidden", "true");
      this.#clear.tabIndex = -1;
    }
    for (const a of ["placeholder", "autocomplete"]) {
      const v = this.getAttribute(a);
      if (v === null) this.#input.removeAttribute(a);
      else this.#input.setAttribute(a, v);
    }
    // value sets where the field starts, as on an input, until someone types.
    if (!this.#dirty) this.#input.value = this.getAttribute("value") ?? "";
    this.#input.disabled = this.disabled || this.#formDisabled;
    this.#sync();
  }
}
