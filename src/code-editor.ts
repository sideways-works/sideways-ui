import { Base, formOf, h, reflect, upgrade } from "./base";
import type { CodeEngine } from "./code-editor/engine";

const css = `
:host { display: block; min-width: 0; color: var(--fg); }
:host([hidden]) { display: none; }
.box { min-width: 0; border: 2px solid var(--muted); background: var(--bg); direction: ltr; }
.box:focus-within { border-color: var(--fg); box-shadow: 0 0 0 2px var(--ring-halo), 0 0 0 4px var(--ring); }
:host(:is([invalid], [aria-invalid="true"])) .box { border-color: var(--fail); }
:host(:is([disabled], :state(disabled))) .box { border-style: dashed; color: var(--muted); }
textarea {
  display: block; width: 100%; min-height: var(--code-editor-min-height, 20rem); resize: vertical;
  padding: 0.5rem 0.75rem; border: 0; outline: none; background: var(--bg); color: var(--fg);
  font: 0.8125rem/1.7 var(--type-mono); white-space: pre; tab-size: 4;
}
:host([wrap]) textarea { white-space: pre-wrap; }
@media (pointer: coarse) { textarea { font-size: max(16px, 1rem); } }
`;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function missingMessage(): string {
  const t = document.createElement("textarea");
  t.required = true;
  return t.validationMessage ?? "";
}

// <piperun-code-editor name="content" path="src/main.go" label="main.go">:
// a source code editor (CodeMirror) with line numbers, the colours of the
// language the path's file name says, undo, bracket matching and Tab to
// indent; Escape, then Tab, leaves it. Code is left to right in any page.
// It takes part in forms like a textarea: name, value (the starting value;
// reset returns to it), required, disabled, readonly. wrap breaks long
// lines. It sends input on every change and change when the focus leaves
// after one. CodeMirror loads with the first editor shown; until then a
// plain textarea holds the text.
export class PiperunCodeEditor extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "value",
    "path",
    "wrap",
    "disabled",
    "readonly",
    "required",
    "label",
    "aria-label",
    "aria-description",
    "aria-invalid",
    "required-message",
  ];

  #internals: ElementInternals | null = null;
  #engine: CodeEngine | null = null;
  #loading = false;
  #value: string | null = null;
  #dirty = false;
  #formDisabled = false;
  #custom = "";
  #focusValue: string | null = null;
  #selection?: { anchor: number; head: number };
  #box = h("div", { class: "box", part: "box", dir: "ltr" });
  #textarea = h("textarea", {
    spellcheck: "false",
    autocapitalize: "off",
    autocomplete: "off",
    wrap: "off",
  });

  constructor() {
    super(css, { delegatesFocus: true });
    upgrade(this, ["value", "path", "wrap", "disabled", "readOnly", "required", "form", "name"]);
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    this.#box.append(this.#textarea);
    this.root.append(this.#box);
    this.root.addEventListener("input", (e) => e.stopPropagation());
    this.#textarea.addEventListener("input", () => this.#changed(this.#textarea.value));
    this.addEventListener("focusin", () => {
      this.#focusValue ??= this.value;
    });
    this.addEventListener("focusout", (e) => {
      const to = e.relatedTarget as Node | null;
      if (to && (this.contains(to) || this.root.contains(to))) return;
      this.#settle();
    });
  }

  // value is the text.
  get value(): string {
    if (this.#engine) return this.#engine.value();
    if (this.#loading || this.#dirty) return this.#textarea.value;
    return this.#value ?? this.getAttribute("value") ?? "";
  }
  set value(v: string) {
    const text = v ?? "";
    this.#dirty = true;
    this.#value = text;
    if (this.#engine) this.#engine.setValue(text);
    else this.#textarea.value = text;
    this.#formValue();
  }

  get defaultValue(): string {
    return this.getAttribute("value") ?? "";
  }
  set defaultValue(v: string) {
    reflect(this, "value", v);
  }

  // path names the file; its name picks the language.
  get path(): string {
    return this.getAttribute("path") ?? "";
  }
  set path(v: string) {
    reflect(this, "path", v);
  }

  get wrap(): boolean {
    return this.hasAttribute("wrap");
  }
  set wrap(v: boolean) {
    this.toggleAttribute("wrap", Boolean(v));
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
    this.toggleAttribute("disabled", Boolean(v));
  }

  get readOnly(): boolean {
    return this.hasAttribute("readonly");
  }
  set readOnly(v: boolean) {
    this.toggleAttribute("readonly", Boolean(v));
  }

  get required(): boolean {
    return this.hasAttribute("required");
  }
  set required(v: boolean) {
    this.toggleAttribute("required", Boolean(v));
  }

  get type(): string {
    return "textarea";
  }

  get form(): HTMLFormElement | null {
    return this.#internals?.form ?? formOf(this);
  }
  // form takes the id of a form elsewhere in the page, as the attribute does.
  set form(id: string | null) {
    reflect(this, "form", id);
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
    return this.#internals?.checkValidity() ?? true;
  }
  reportValidity(): boolean {
    return this.#internals?.reportValidity() ?? true;
  }
  setCustomValidity(message: string): void {
    this.#custom = message;
    this.#validate();
  }

  override focus(options?: FocusOptions): void {
    if (this.#engine) this.#engine.focus(options);
    else this.#textarea.focus(options);
  }

  formResetCallback(): void {
    this.#dirty = false;
    this.#value = null;
    const v = this.defaultValue;
    if (this.#engine) this.#engine.reset(v);
    else this.#textarea.value = v;
    this.#focusValue = null;
    this.#formValue();
  }

  formDisabledCallback(disabled: boolean): void {
    this.#formDisabled = disabled;
    this.#editable();
  }

  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === "string") this.value = state;
  }

  override connectedCallback(): void {
    if (!this.#engine && !this.#loading) {
      this.#textarea.value = this.value;
      this.#load();
    }
    this.#editable();
    this.#name();
    this.#formValue();
    queueMicrotask(() => this.#name());
  }

  disconnectedCallback(): void {
    // a move keeps the editor; a removal lets its listeners go
    queueMicrotask(() => {
      if (this.isConnected || !this.#engine) return;
      const sel = this.#engine.view.state.selection.main;
      this.#selection = { anchor: sel.anchor, head: sel.head };
      this.#value = this.#engine.value();
      this.#engine.destroy();
      this.#engine = null;
      this.#textarea.value = this.#value;
      this.#box.replaceChildren(this.#textarea);
    });
  }

  override attributeChangedCallback(
    name?: string,
    old?: string | null,
    value?: string | null,
  ): void {
    if (old === value || !name) return;
    switch (name) {
      case "value":
        if (!this.#dirty) {
          if (this.#engine) this.#engine.reset(value ?? "");
          else this.#textarea.value = value ?? "";
          this.#formValue();
        }
        return;
      case "path":
        this.#engine?.setPath(value ?? "");
        return;
      case "wrap":
        this.#textarea.wrap = value === null ? "off" : "soft";
        this.#engine?.setWrap(value !== null);
        return;
      case "disabled":
      case "readonly":
        this.#editable();
        return;
      default:
        this.#name();
        this.#validate();
    }
  }

  protected render(): void {}

  #off(): boolean {
    return this.disabled || this.#formDisabled;
  }

  #editable(): void {
    this.#textarea.disabled = this.#off();
    this.#textarea.readOnly = this.readOnly;
    this.#engine?.setEditable(!this.#off() && !this.readOnly);
    this.#engine?.setAttributes(this.#attributes());
    this.#internals?.states?.[this.#off() ? "add" : "delete"]?.("disabled");
  }

  #load(): void {
    this.#loading = true;
    void import("./code-editor/engine")
      .then(({ CodeEngine }) => {
        this.#loading = false;
        if (!this.isConnected || this.#engine) return;
        const text = this.#textarea.value;
        const focused = this.root.activeElement === this.#textarea;
        const selection = focused
          ? { anchor: this.#textarea.selectionStart, head: this.#textarea.selectionEnd }
          : this.#selection;
        this.#textarea.remove();
        this.#engine = new CodeEngine({
          parent: this.#box,
          root: this.root,
          value: text,
          path: this.path,
          wrap: this.wrap,
          editable: !this.#off() && !this.readOnly,
          attributes: this.#attributes(),
          selection,
          onChange: (v) => this.#changed(v),
        });
        if (focused) this.#engine.focus({ preventScroll: true });
        this.#validate();
      })
      .catch(() => {
        // the textarea stays: the text can still be written
        this.#loading = false;
      });
  }

  #changed(v: string): void {
    this.#dirty = true;
    this.#value = v;
    this.#formValue();
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (!this.matches(":focus-within")) this.#settle();
  }

  #settle(): void {
    const before = this.#focusValue;
    this.#focusValue = null;
    if (before !== null && before === this.value) return;
    if (before === null && !this.#dirty) return;
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #formValue(): void {
    this.#internals?.setFormValue?.(this.value);
    this.#validate();
  }

  #validate(): void {
    const set = this.#internals?.setValidity?.bind(this.#internals);
    if (!set) return;
    const anchor = this.#engine?.view.contentDOM ?? this.#textarea;
    if (this.#custom) set({ customError: true }, this.#custom, anchor);
    else if (this.required && this.value === "") {
      const message = this.getAttribute("required-message") || missingMessage() || "\u200b";
      set({ valueMissing: true }, message, anchor);
    } else set({});
  }

  #attributes(): Record<string, string> {
    const name = this.#nameText();
    const out: Record<string, string> = {
      dir: "ltr",
      spellcheck: "false",
      autocorrect: "off",
      autocapitalize: "off",
      translate: "no",
    };
    if (name) out["aria-label"] = name;
    const description = clean(this.getAttribute("aria-description") ?? "");
    if (description) out["aria-description"] = description;
    if (this.required) out["aria-required"] = "true";
    if (this.readOnly) out["aria-readonly"] = "true";
    if (this.getAttribute("aria-invalid") === "true") out["aria-invalid"] = "true";
    return out;
  }

  #nameText(): string {
    let name = clean(this.getAttribute("aria-label") ?? this.getAttribute("label") ?? "");
    const by = this.getAttribute("aria-labelledby");
    const root = this.getRootNode() as Document | ShadowRoot;
    if (!name && by && typeof root.getElementById === "function") {
      name = clean(
        by
          .split(/\s+/)
          .map((id) => root.getElementById(id)?.textContent ?? "")
          .join(" "),
      );
    }
    if (!name)
      name = clean([...(this.#internals?.labels ?? [])].map((l) => l.textContent ?? "").join(" "));
    return name;
  }

  #name(): void {
    const a = this.#attributes();
    for (const k of [
      "aria-label",
      "aria-description",
      "aria-required",
      "aria-readonly",
      "aria-invalid",
    ]) {
      const v = a[k];
      if (v) this.#textarea.setAttribute(k, v);
      else this.#textarea.removeAttribute(k);
    }
    this.#engine?.setAttributes(a);
  }
}
