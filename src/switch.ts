import { Base, formOf, h, reflect, upgrade } from "./base";

const css = `
/* As wide as its words, so a press beside them is not a press on it. */
:host { display: block; width: fit-content; max-width: 100%; font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
:host([hidden]) { display: none; }
button {
  display: inline-flex; vertical-align: top; align-items: center; gap: 0.75rem; min-width: 0; max-width: 100%;
  min-height: var(--target, 2.75rem); padding: 0; text-align: start; cursor: pointer;
}
button:disabled { cursor: default; }
.anchor { position: absolute; inset: 0; pointer-events: none; }
.track {
  position: relative; flex: none; display: block; width: 2.75rem; height: 1.5rem;
  border: 2px solid var(--fg); background: var(--bg);
}
/* The knob is a square of ink at the start while off, and of the ground at
   the end, on a filled track, while on: on and off differ by place and
   fill, not by shade alone. */
.knob {
  position: absolute; inset-block: 2px; inset-inline-start: 2px; width: 1rem;
  background: var(--fg); transition: translate 120ms ease-out;
}
button[aria-checked="true"] .track { background: var(--fg); }
button[aria-checked="true"] .knob { background: var(--bg); translate: 1.25rem 0; }
:host(:dir(rtl)) button[aria-checked="true"] .knob { translate: -1.25rem 0; }
button:disabled .track { border-color: var(--muted); background: var(--sel); }
button:disabled .knob { background: var(--muted); }
button:disabled[aria-checked="true"] .track { background: var(--muted); }
button:disabled[aria-checked="true"] .knob { background: var(--sel); }
button:disabled .label { color: var(--muted); }
.label { min-width: 0; overflow-wrap: anywhere; }
/* The hint sits under the words, past the track. */
.hint { display: block; padding-inline-start: 3.5rem; margin-top: -0.375rem; font-size: 0.8125rem; color: var(--muted); overflow-wrap: anywhere; }
.hint:empty { display: none; }
button:focus-visible { outline: none; box-shadow: none; }
button:focus-visible .track {
  outline: 3px solid var(--ring, #6a48d7); outline-offset: 2px;
  box-shadow: 0 0 0 6px var(--ring-halo, #fff4e2);
}
@media (forced-colors: active) {
  .track, .knob { forced-color-adjust: none; }
  .track { border-color: CanvasText; background: Canvas; }
  .knob { background: CanvasText; }
  button[aria-checked="true"] .track { border-color: Highlight; background: Highlight; }
  button[aria-checked="true"] .knob { background: HighlightText; }
  button:disabled .track { border-color: GrayText; background: Canvas; }
  button:disabled .knob, button:disabled[aria-checked="true"] .knob { background: GrayText; }
  button:disabled[aria-checked="true"] .track { background: Canvas; }
}
`;

let next = 0;

// <piperun-switch name="native" checked>Run natively</piperun-switch>: a
// switch that is on or off at once, for a setting that takes effect as it
// changes (a checkbox is for a choice sent with a form). The words inside
// name it; hint adds a line under them. It takes part in its form as a
// checkbox does, sending value ("on" unless set) under name while on, with
// required, validity and reset; checked sets where it starts, the checked
// property where it is. A press, Space or Enter turns it and sends input
// then change; code sets send nothing. The track sits at the start and its
// knob moves to the end when on, mirrored in right to left.
export class PiperunSwitch extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "checked",
    "disabled",
    "required",
    "value",
    "hint",
    "aria-label",
    "aria-description",
    "aria-invalid",
    "aria-required",
  ];
  #id = `piperun-switch-${++next}`;
  #knob = h("span", { class: "knob", part: "knob" });
  // anchor is where the browser points its message for a required switch
  // left off. Safari draws that message in the anchor's own tree, hiding
  // whatever the anchor holds, so it is an empty box over the track.
  #anchor = h("span", { class: "anchor" });
  #track = h(
    "span",
    { class: "track", part: "track", "aria-hidden": "true" },
    this.#knob,
    this.#anchor,
  );
  #hint = h("span", { class: "hint", part: "hint", id: `${this.#id}-hint` });
  #button = h(
    "button",
    { type: "button", role: "switch", part: "switch", "aria-checked": "false" },
    this.#track,
    h("span", { class: "label", part: "label" }, h("slot")),
  );
  #internals: ElementInternals | null = null;
  #on = false;
  #dirty = false;
  #formDisabled = false;

  constructor() {
    super(css, { delegatesFocus: true });
    this.root.append(this.#button, this.#hint);
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    this.#button.addEventListener("click", () => this.#turn());
    upgrade(this, ["checked", "disabled", "required", "name", "value", "form"]);
  }

  get checked(): boolean {
    return this.#dirty ? this.#on : this.hasAttribute("checked");
  }
  set checked(v: boolean) {
    this.#dirty = true;
    this.#on = !!v;
    this.#sync();
  }

  // defaultChecked is where the switch starts and what a reset returns to: the checked attribute.
  get defaultChecked(): boolean {
    return this.hasAttribute("checked");
  }
  set defaultChecked(v: boolean) {
    this.toggleAttribute("checked", !!v);
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }
  set disabled(v: boolean) {
    this.toggleAttribute("disabled", !!v);
  }

  get required(): boolean {
    return this.hasAttribute("required");
  }
  set required(v: boolean) {
    this.toggleAttribute("required", !!v);
  }

  get name(): string {
    return this.getAttribute("name") ?? "";
  }
  set name(v: string) {
    reflect(this, "name", v);
  }

  get value(): string {
    return this.getAttribute("value") ?? "on";
  }
  set value(v: string) {
    reflect(this, "value", v);
  }

  get form(): HTMLFormElement | null {
    return this.#internals?.form ?? formOf(this);
  }
  set form(id: string | null) {
    reflect(this, "form", id);
  }

  get type(): string {
    return "checkbox";
  }

  get validity(): ValidityState | undefined {
    return this.#internals?.validity;
  }
  get validationMessage(): string {
    return this.#internals?.validationMessage ?? "";
  }
  get willValidate(): boolean {
    return this.#internals?.willValidate ?? false;
  }
  checkValidity(): boolean {
    return this.#internals?.checkValidity?.() ?? true;
  }
  reportValidity(): boolean {
    return this.#internals?.reportValidity?.() ?? true;
  }

  // toggle turns the switch from code, sending no events.
  toggle(force?: boolean): boolean {
    this.checked = force ?? !this.checked;
    return this.checked;
  }

  formResetCallback(): void {
    this.#dirty = false;
    this.#sync();
  }

  formDisabledCallback(disabled: boolean): void {
    this.#formDisabled = disabled;
    this.#sync();
  }

  formStateRestoreCallback(state: string | File | FormData | null): void {
    this.checked = state !== null;
  }

  // turn is a person's press: the switch moves, then input and change go out.
  #turn(): void {
    if (this.#off()) return;
    this.checked = !this.checked;
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #off(): boolean {
    return this.disabled || this.#formDisabled;
  }

  #sync(): void {
    const on = this.checked;
    this.#button.setAttribute("aria-checked", String(on));
    this.#button.disabled = this.#off();
    const internals = this.#internals;
    if (!internals) return;
    internals.setFormValue?.(on ? this.value : null, on ? "on" : null);
    if (this.required && !on) {
      // The browser's words for a required checkbox left off, in the reader's language.
      const box = document.createElement("input");
      box.type = "checkbox";
      box.required = true;
      internals.setValidity?.(
        { valueMissing: true },
        box.validationMessage || "\u200b",
        this.#anchor,
      );
    } else internals.setValidity?.({});
  }

  protected render(): void {
    this.#hint.textContent = this.getAttribute("hint") ?? "";
    if (this.#hint.textContent) this.#button.setAttribute("aria-describedby", this.#hint.id);
    else this.#button.removeAttribute("aria-describedby");
    for (const a of ["aria-label", "aria-description", "aria-invalid"]) {
      const v = this.getAttribute(a);
      if (v === null) this.#button.removeAttribute(a);
      else this.#button.setAttribute(a, v);
    }
    if (this.required || this.getAttribute("aria-required") === "true")
      this.#button.setAttribute("aria-required", "true");
    else this.#button.removeAttribute("aria-required");
    this.#sync();
  }
}
