import controlsCSS from "../controls.css?raw";
import { Base, formOf, h, reflect, upgrade } from "./base";
import type { Format } from "./editor/commands";
import type { Providers } from "./editor/complete";
import type { Command, Engine, Mode, Upload } from "./editor/engine";
import { type EditorLabels, englishLabels } from "./editor/labels";
import { type IconName, iconSVG } from "./icons";
import type { ImageSigner, MarkdownContext, MarkdownLabels } from "./markdown";

export type { Format } from "./editor/commands";
export type { Provider, Providers, RepositoryProvider, Suggestion } from "./editor/complete";
export type { Command, Mode, Upload } from "./editor/engine";
export type { EditorLabels } from "./editor/labels";
export { englishLabels as editorLabels } from "./editor/labels";

const css = `
:host { display: block; position: relative; color: var(--fg); }
:host([hidden]) { display: none; }
.box { display: flex; flex-direction: column; border: 2px solid var(--muted); background: var(--bg); }
.box:focus-within { border-color: var(--fg); }
:host(:is([invalid], [aria-invalid="true"])) .box { border-color: var(--fail); }
.bar {
  display: flex; align-items: center; gap: 0.125rem; padding: 0; padding-inline-end: 0.25rem;
  min-width: 0; border-bottom: 1px solid var(--line); background: var(--bg);
  position: sticky; top: var(--editor-sticky-top, 0); z-index: 1; order: -1;
}
/* The formatting buttons scroll sideways on their own, fading out at an end
   with more past it, and never widen the editor: the switch to the source
   stays in view at the end. */
.tools {
  display: flex; align-items: center; gap: 0.125rem; flex: 1 1 0; min-width: 0;
  padding: 0.25rem; contain: inline-size; overflow-x: auto; overflow-y: hidden;
  overscroll-behavior-x: contain; scrollbar-width: none;
}
.tools::-webkit-scrollbar { display: none; }
.tools[data-fade] {
  --fade-mask: linear-gradient(to right, transparent, #000 var(--fade-left, 0px),
    #000 calc(100% - var(--fade-right, 0px)), transparent);
  -webkit-mask-image: var(--fade-mask); mask-image: var(--fade-mask);
}
.bar-space { order: -1; flex: none; }
.bar button {
  flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem;
  min-width: 2.25rem; height: 2.25rem; padding: 0 0.5rem; color: var(--fg); cursor: pointer;
  font-size: 0.8125rem; font-weight: 600;
}
.bar button:hover { background: var(--sel); }
.bar button[aria-pressed="true"] { background: var(--sel); box-shadow: inset 0 -3px 0 var(--accent); }
.bar button:disabled { opacity: 0.5; cursor: default; }
.bar .sep { flex: 0 0 1px; align-self: stretch; margin: 0.25rem 0.25rem; background: var(--line); }
.bar .cells { display: contents; }
.bar .cells[hidden] { display: none; }
.bar [data-flip] svg { transform: scaleX(-1); }
:host(:dir(ltr)) .bar [data-flip] svg { transform: none; }
.area { position: relative; min-width: 0; }
textarea {
  display: block; width: 100%; min-height: var(--editor-min-height, 8rem); resize: vertical;
  padding: 0.75rem 0.875rem; border: 0; outline: none; background: var(--bg); color: var(--fg);
  font: 1rem/1.6 var(--type-sans); unicode-bidi: plaintext;
}
.cm-editor { max-height: var(--editor-max-height, none); }
.live {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
}
@media (pointer: coarse) {
  .bar button { min-width: var(--target, 2.75rem); height: var(--target, 2.75rem); }
  textarea { font-size: max(16px, 1rem); }
  /* In the top layer where it can, so a sheet's translate or a scrolling
     box around the editor neither moves nor clips it; every property a
     popover's own style sets is set again here. */
  .bar.floating {
    position: fixed; inset: auto 0; z-index: 20; width: auto; height: auto; margin: 0;
    border: 0; border-top: 1px solid var(--line); overflow: visible; color: var(--fg); background: var(--bg);
    padding-block: 0; padding-inline: max(0.25rem, env(safe-area-inset-left)) max(0.25rem, env(safe-area-inset-right));
  }
  .bar.floating::backdrop { display: none; }
}
`;

// Whether this browser has popovers, which draw in the top layer.
const popovers = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;

// How wide the fade is at an end of the toolbar with more buttons past it, in pixels.
const fade = 24;

type Button = {
  cmd: Command;
  icon: IconName;
  label: keyof EditorLabels;
  keys?: string;
  toggle?: boolean;
};

const buttons: (Button | "|")[] = [
  { cmd: "bold", icon: "bold", label: "bold", keys: "B", toggle: true },
  { cmd: "italic", icon: "italic", label: "italic", keys: "I", toggle: true },
  {
    cmd: "strikethrough",
    icon: "strikethrough",
    label: "strikethrough",
    keys: "Shift+X",
    toggle: true,
  },
  { cmd: "code", icon: "code", label: "code", keys: "E", toggle: true },
  { cmd: "link", icon: "link", label: "link", keys: "K", toggle: true },
  "|",
  { cmd: "heading", icon: "heading", label: "heading", keys: "Alt+2", toggle: true },
  { cmd: "bulletList", icon: "list-bullet", label: "bulletList", keys: "Shift+8", toggle: true },
  { cmd: "orderedList", icon: "list-ordered", label: "orderedList", keys: "Shift+7", toggle: true },
  { cmd: "taskList", icon: "list-task", label: "taskList", keys: "Shift+9", toggle: true },
  { cmd: "quote", icon: "quote", label: "quote", keys: "Shift+.", toggle: true },
  "|",
  { cmd: "codeBlock", icon: "code-block", label: "codeBlock", keys: "Alt+C", toggle: true },
  { cmd: "table", icon: "table", label: "table", toggle: true },
  { cmd: "math", icon: "math", label: "math" },
  { cmd: "image", icon: "image", label: "image" },
  "|",
  { cmd: "undo", icon: "undo", label: "undo", keys: "Z" },
  { cmd: "redo", icon: "redo", label: "redo", keys: "Shift+Z" },
];

const cellButtons: { cmd: Command; icon: IconName; label: keyof EditorLabels }[] = [
  { cmd: "addRow", icon: "plus", label: "addRow" },
  { cmd: "addColumn", icon: "plus", label: "addColumn" },
  { cmd: "deleteRow", icon: "trash", label: "deleteRow" },
  { cmd: "deleteColumn", icon: "trash", label: "deleteColumn" },
];

const mac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function missingMessage(): string {
  const t = document.createElement("textarea");
  t.required = true;
  return t.validationMessage ?? "";
}

// <piperun-editor name="body" label="Comment" value="…">: a markdown
// editor that shows the written page as it is typed, with the markup back
// wherever the cursor is, and the markdown itself one switch away. The
// value is the markdown exactly as loaded until something is edited, and
// an edit changes only the characters it needs. It takes part in forms
// like a textarea: name, value (the starting value; reset returns to it),
// required, disabled, readonly, placeholder. It sends input on every
// change and change when the focus leaves after one. mode is rich or
// source; without it the last choice made with mode-key (the app's key for
// the reader, such as their id) is used, and every switch sends
// modechange so the app can keep it. Math, diagrams and images are drawn
// by piperun-markdown with the context, signer and markdownLabels given.
export class PiperunEditor extends Base {
  static formAssociated = true;
  static observedAttributes = [
    "value",
    "placeholder",
    "disabled",
    "readonly",
    "required",
    "mode",
    "label",
    "aria-label",
    "aria-description",
    "aria-invalid",
    "required-message",
  ];

  #internals: ElementInternals | null = null;
  #engine: Engine | null = null;
  #loading = false;
  #value: string | null = null;
  #raw = "";
  #dirty = false;
  #formDisabled = false;
  #mode: Mode | null = null;
  #labels: EditorLabels = englishLabels;
  #providers: Providers = {};
  #upload?: Upload;
  #context: MarkdownContext = {};
  #signer?: ImageSigner;
  #markdownLabels?: Partial<MarkdownLabels>;
  #custom = "";
  #focusValue: string | null = null;
  #selection?: { anchor: number; head: number };

  #box = h("div", { class: "box", part: "box" });
  #bar = h("div", { class: "bar", part: "toolbar", role: "toolbar" });
  #tools = h("div", { class: "tools" });
  #cells = h("span", { class: "cells", hidden: true });
  #resized = typeof ResizeObserver === "function" ? new ResizeObserver(() => this.#fade()) : null;
  // barSpace holds the toolbar's place while it floats, so nothing below
  // the editor moves when it floats or comes back.
  #barSpace = h("div", { class: "bar-space", "aria-hidden": "true", hidden: true });
  #modeButton = h("button", { type: "button", class: "mode", "aria-pressed": "false" });
  #area = h("div", { class: "area", part: "editor" });
  #textarea = h("textarea", { spellcheck: "true" });
  #live = h("span", { class: "live", role: "status" });
  #pressed = new Map<Command, HTMLButtonElement>();

  constructor() {
    super(`${controlsCSS}\n${css}`, { delegatesFocus: true });
    upgrade(this, [
      "value",
      "mode",
      "labels",
      "providers",
      "upload",
      "context",
      "signer",
      "markdownLabels",
      "form",
    ]);
    try {
      this.#internals = this.attachInternals();
    } catch {
      this.#internals = null;
    }
    this.#buildBar();
    this.#area.append(this.#textarea);
    // the text comes first, so Tab and a label's click land in it; the toolbar is drawn above
    this.#box.append(this.#area, this.#barSpace, this.#bar);
    this.root.append(this.#box, this.#live);
    // the editor's own input events stay inside; the element sends its own
    this.root.addEventListener("input", (e) => {
      if (e.target !== this.#textarea) e.stopPropagation();
    });
    this.#textarea.addEventListener("input", (e) => {
      e.stopPropagation();
      this.#changed(this.#typed());
    });
    this.addEventListener("focusin", () => {
      this.#focusValue ??= this.value;
      this.#float(true);
      // the page's direction may have changed since the last measure
      this.#fade();
    });
    this.addEventListener("focusout", (e) => {
      const to = e.relatedTarget as Node | null;
      if (to && (this.contains(to) || this.root.contains(to))) return;
      this.#float(false);
      this.#settle();
    });
    this.#bar.addEventListener("keydown", (e) => this.#barKeys(e));
    this.#tools.addEventListener("scroll", () => this.#fade(), { passive: true });
    this.#tools.addEventListener("focusin", (e) => this.#reveal(e.target as HTMLElement));
  }

  // value is the markdown.
  get value(): string {
    if (this.#engine) return this.#engine.value();
    if (this.#textarea.isConnected && this.#loading) return this.#typed();
    return this.#value ?? this.getAttribute("value") ?? "";
  }
  set value(v: string) {
    const text = v ?? "";
    this.#dirty = true;
    this.#value = text;
    if (this.#engine) this.#engine.setValue(text);
    else this.#fill(text);
    this.#formValue();
  }

  get defaultValue(): string {
    return this.getAttribute("value") ?? "";
  }
  set defaultValue(v: string) {
    reflect(this, "value", v);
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

  // mode is rich (the written page) or source (the markdown).
  get mode(): Mode {
    const attr = this.getAttribute("mode");
    if (attr === "rich" || attr === "source") return this.#mode ?? attr;
    return this.#mode ?? this.#stored() ?? "rich";
  }
  set mode(v: Mode) {
    const mode: Mode = v === "source" ? "source" : "rich";
    if (mode === this.mode && this.#mode) return;
    this.#mode = mode;
    this.#engine?.setMode(mode);
    this.#modeButton.setAttribute("aria-pressed", String(mode === "source"));
  }

  // toggleMode switches between the page and the markdown, keeps the choice and says so.
  toggleMode(): void {
    this.mode = this.mode === "rich" ? "source" : "rich";
    try {
      localStorage.setItem(this.#storageKey(), this.mode);
    } catch {
      // storage can be off; the app still hears of the switch
    }
    this.#announce(
      `${this.#labels.source} ${this.mode === "source" ? this.#labels.on : this.#labels.off}`,
    );
    this.dispatchEvent(
      new CustomEvent("modechange", { detail: { mode: this.mode }, bubbles: true }),
    );
  }

  #storageKey(): string {
    const key = this.getAttribute("mode-key");
    return `sideways-ui:editor-mode${key ? `:${key}` : ""}`;
  }

  #stored(): Mode | null {
    try {
      const v = localStorage.getItem(this.#storageKey());
      return v === "rich" || v === "source" ? v : null;
    } catch {
      return null;
    }
  }

  get labels(): EditorLabels {
    return this.#labels;
  }
  set labels(v: Partial<EditorLabels>) {
    const next = { ...englishLabels, ...v };
    if (JSON.stringify(next) === JSON.stringify(this.#labels)) return;
    this.#labels = next;
    this.#buildBar();
    this.#engine?.configure(this.#labels, this.#providers);
    this.#name();
  }

  // providers are the app's lookups for @, # and KEY-12 completion.
  get providers(): Providers {
    return this.#providers;
  }
  set providers(v: Providers) {
    this.#providers = v ?? {};
    this.#engine?.configure(this.#labels, this.#providers);
  }

  // upload takes a pasted, dropped or picked file and answers with its address.
  get upload(): Upload | undefined {
    return this.#upload;
  }
  set upload(v: Upload | undefined) {
    this.#upload = v;
    this.#engine?.setUpload(v);
    this.#buildBar();
  }

  get context(): MarkdownContext {
    return this.#context;
  }
  set context(v: MarkdownContext) {
    this.#context = v ?? {};
  }

  get signer(): ImageSigner | undefined {
    return this.#signer;
  }
  set signer(v: ImageSigner | undefined) {
    this.#signer = v;
  }

  get markdownLabels(): Partial<MarkdownLabels> | undefined {
    return this.#markdownLabels;
  }
  set markdownLabels(v: Partial<MarkdownLabels> | undefined) {
    this.#markdownLabels = v;
  }

  // run carries out a formatting command, as its toolbar button does.
  run(command: Command): boolean {
    return this.#engine?.run(command) ?? false;
  }

  get form(): HTMLFormElement | null {
    return this.#internals?.form ?? formOf(this);
  }
  // form takes the id of a form elsewhere in the page, as the attribute
  // does; React sets the form prop this way.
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
    if (this.#engine) this.#engine.view.contentDOM.focus(options);
    else this.#textarea.focus(options);
  }

  formResetCallback(): void {
    this.#dirty = false;
    this.#value = null;
    const v = this.defaultValue;
    if (this.#engine) this.#engine.reset(v);
    else this.#fill(v);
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
      this.#fill(this.value);
      this.#load();
    }
    this.#editable();
    this.#name();
    this.#formValue();
    this.#modeButton.setAttribute("aria-pressed", String(this.mode === "source"));
    queueMicrotask(() => this.#name());
    this.#resized?.observe(this.#tools);
  }

  disconnectedCallback(): void {
    this.#float(false);
    this.#resized?.disconnect();
    // a move keeps the editor; a removal lets its listeners go
    queueMicrotask(() => {
      if (this.isConnected || !this.#engine) return;
      const sel = this.#engine.view.state.selection.main;
      this.#selection = { anchor: sel.anchor, head: sel.head };
      this.#value = this.#engine.value();
      this.#engine.destroy();
      this.#engine = null;
      this.#area.replaceChildren(this.#textarea);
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
          else this.#fill(value ?? "");
          this.#formValue();
        }
        return;
      case "placeholder":
        this.#textarea.placeholder = value ?? "";
        this.#engine?.setPlaceholder(value ?? "");
        return;
      case "disabled":
      case "readonly":
        this.#editable();
        return;
      case "mode":
        if (value === "rich" || value === "source") {
          this.#mode = null;
          this.#engine?.setMode(value);
          this.#modeButton.setAttribute("aria-pressed", String(value === "source"));
        }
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
    const editable = !this.#off() && !this.readOnly;
    this.#textarea.disabled = this.#off();
    this.#textarea.readOnly = this.readOnly;
    this.#engine?.setEditable(editable);
    for (const b of this.#bar.querySelectorAll("button")) b.disabled = !editable;
    this.#internals?.states?.[this.#off() ? "add" : "delete"]?.("disabled");
  }

  #load(): void {
    this.#loading = true;
    void import("./editor/engine")
      .then(({ Engine }) => {
        this.#loading = false;
        if (!this.isConnected || this.#engine) return;
        const text = this.#typed();
        const focused = this.root.activeElement === this.#textarea;
        const selection = focused
          ? { anchor: this.#textarea.selectionStart, head: this.#textarea.selectionEnd }
          : this.#selection;
        this.#textarea.remove();
        this.#engine = new Engine({
          parent: this.#area,
          root: this.root,
          value: text,
          mode: this.mode,
          labels: this.#labels,
          providers: this.#providers,
          editable: !this.#off() && !this.readOnly,
          placeholder: this.getAttribute("placeholder") ?? "",
          attributes: this.#attributes(),
          preview: (el) => this.#preview(el),
          upload: this.#upload,
          selection,
          onChange: (v) => this.#changed(v),
          onFormats: (f) => this.#formats(f),
          announce: (t) => this.#announce(t),
          onToolbar: () => this.#focusBar(),
          onMode: () => this.toggleMode(),
          margins: () =>
            this.#bar.classList.contains("floating")
              ? { bottom: this.#bar.offsetHeight + 8 }
              : null,
        });
        if (focused) this.#engine.focus();
        this.#validate();
      })
      .catch(() => {
        // the textarea stays: the markdown can still be written
        this.#loading = false;
      });
  }

  // fill puts text in the stand-in textarea, which turns every line break
  // into \n; typed gives it back as given while the reader hasn't changed it.
  #fill(text: string): void {
    this.#raw = text;
    this.#textarea.value = text;
  }

  #typed(): string {
    const t = this.#textarea.value;
    return t === this.#raw.replace(/\r\n?/g, "\n") ? this.#raw : t;
  }

  #preview(el: HTMLElement): void {
    const md = el as HTMLElement & {
      context: MarkdownContext;
      signer?: ImageSigner;
      labels: Partial<MarkdownLabels>;
    };
    md.context = this.#context;
    if (this.#signer) md.signer = this.#signer;
    if (this.#markdownLabels) md.labels = this.#markdownLabels;
  }

  #changed(v: string): void {
    this.#dirty = true;
    this.#value = v;
    this.#formValue();
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    // a change made without the focus (a ticked task, a finished upload) is done at once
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
      "aria-description": this.#description(),
      spellcheck: "true",
      autocorrect: "on",
      autocapitalize: "sentences",
    };
    if (name) out["aria-label"] = name;
    if (this.required) out["aria-required"] = "true";
    if (this.readOnly) out["aria-readonly"] = "true";
    if (this.getAttribute("aria-invalid") === "true") out["aria-invalid"] = "true";
    return out;
  }

  // description is what a field around the editor says of it (its hint or
  // error, written on the host), then how to use the editor.
  #description(): string {
    return [clean(this.getAttribute("aria-description") ?? ""), this.#labels.help]
      .filter(Boolean)
      .join(". ");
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
    const name = this.#nameText();
    if (name) this.#textarea.setAttribute("aria-label", name);
    else this.#textarea.removeAttribute("aria-label");
    this.#textarea.setAttribute("aria-description", this.#description());
    if (this.getAttribute("aria-invalid") === "true")
      this.#textarea.setAttribute("aria-invalid", "true");
    else this.#textarea.removeAttribute("aria-invalid");
    this.#bar.setAttribute("aria-label", this.#labels.toolbar);
    this.#engine?.setAttributes(this.#attributes());
  }

  #buildBar(): void {
    const l = this.#labels;
    const mod = mac() ? "⌘" : "Ctrl+";
    const aria = mac() ? "Meta+" : "Control+";
    this.#pressed.clear();
    const make = (cmd: Command, icon: IconName, label: string, keys?: string, toggle?: boolean) => {
      const b = h("button", {
        type: "button",
        "aria-label": label,
        title: keys ? `${label} (${mod}${keys})` : label,
        tabindex: "-1",
      });
      if (keys) b.setAttribute("aria-keyshortcuts", `${aria}${keys.replace(".", "Period")}`);
      if (toggle) {
        b.setAttribute("aria-pressed", "false");
        this.#pressed.set(cmd, b);
      }
      const svg = iconSVG(icon, 18);
      svg.setAttribute("aria-hidden", "true");
      b.append(svg);
      if (["list-bullet", "list-task", "quote", "undo", "redo"].includes(icon)) b.dataset.flip = "";
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => {
        this.#engine?.run(cmd);
      });
      return b;
    };
    const items: HTMLElement[] = [];
    for (const b of buttons) {
      if (b === "|") items.push(h("span", { class: "sep", "aria-hidden": "true" }));
      else if (b.cmd !== "image" || this.#upload)
        items.push(make(b.cmd, b.icon, l[b.label], b.keys, b.toggle));
    }
    this.#cells.replaceChildren(
      h("span", { class: "sep", "aria-hidden": "true" }),
      ...cellButtons.map((b) => make(b.cmd, b.icon, l[b.label])),
    );
    const glyph = iconSVG("source", 18);
    glyph.setAttribute("aria-hidden", "true");
    this.#modeButton.replaceChildren(glyph);
    this.#modeButton.setAttribute("aria-label", l.source);
    this.#modeButton.tabIndex = -1;
    this.#modeButton.title = `${l.source} (${mod}/)`;
    this.#modeButton.setAttribute("aria-keyshortcuts", `${aria}Slash`);
    this.#modeButton.onmousedown = (e) => e.preventDefault();
    this.#modeButton.onclick = () => this.toggleMode();
    this.#tools.replaceChildren(...items, this.#cells);
    this.#bar.replaceChildren(
      this.#tools,
      h("span", { class: "sep", "aria-hidden": "true" }),
      this.#modeButton,
    );
    this.#fade();
    const first = this.#bar.querySelector("button");
    if (first) first.tabIndex = 0;
  }

  #formats(f: Set<Format>): void {
    for (const [cmd, b] of this.#pressed)
      b.setAttribute("aria-pressed", String(f.has(cmd as Format)));
    const active = this.root.activeElement as HTMLElement | null;
    const hide = !active?.closest?.("[data-cell]");
    if (this.#cells.hidden !== hide) {
      this.#cells.hidden = hide;
      this.#fade();
    }
  }

  #announce(text: string): void {
    this.#live.textContent = "";
    requestAnimationFrame(() => {
      this.#live.textContent = text;
    });
  }

  // fade fades out each end of the formatting buttons that has more past it.
  #fade(): void {
    const tools = this.#tools;
    const rtl = getComputedStyle(tools).direction === "rtl";
    // scrollLeft counts from the start edge: down from 0 in right to left.
    const fromStart = Math.abs(tools.scrollLeft);
    const start = fromStart > 1;
    const end = fromStart + tools.clientWidth < tools.scrollWidth - 1;
    const left = rtl ? end : start;
    const right = rtl ? start : end;
    tools.toggleAttribute("data-fade", left || right);
    tools.style.setProperty("--fade-left", left ? `${fade}px` : "0px");
    tools.style.setProperty("--fade-right", right ? `${fade}px` : "0px");
  }

  // reveal scrolls the formatting buttons, and only them, so the focused one
  // sits clear of the fades.
  #reveal(button: HTMLElement): void {
    const tools = this.#tools;
    const box = tools.getBoundingClientRect();
    const at = button.getBoundingClientRect();
    if (at.left < box.left + fade) tools.scrollLeft -= box.left + fade - at.left;
    else if (at.right > box.right - fade) tools.scrollLeft += at.right - (box.right - fade);
    // WebKit sends the scroll event a frame later; the fades follow at once
    this.#fade();
  }

  #focusBar(): void {
    const b = this.#bar.querySelector<HTMLButtonElement>("button[tabindex='0']:not([hidden])");
    b?.focus();
  }

  // The toolbar is one stop in the tab order; arrows move along it and
  // Escape goes back to the text.
  #barKeys(e: KeyboardEvent): void {
    const all = [...this.#bar.querySelectorAll<HTMLButtonElement>("button")].filter(
      (b) => b.offsetParent !== null || b === this.#modeButton,
    );
    const at = all.indexOf(this.root.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const rtl = getComputedStyle(this).direction === "rtl";
    let to = -1;
    if (e.key === "ArrowRight") to = rtl ? at - 1 : at + 1;
    else if (e.key === "ArrowLeft") to = rtl ? at + 1 : at - 1;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = all.length - 1;
    else if (e.key === "Escape") {
      e.preventDefault();
      this.focus();
      return;
    } else return;
    e.preventDefault();
    to = (to + all.length) % all.length;
    for (const b of all) b.tabIndex = -1;
    const target = all[to];
    if (!target) return;
    target.tabIndex = 0;
    // focusin scrolls the buttons; the page stays where it is
    target.focus({ preventScroll: true });
  }

  // float keeps the toolbar just above a phone's keyboard while the editor has the focus.
  #float(on: boolean): void {
    const vv = window.visualViewport;
    const coarse = matchMedia("(pointer: coarse)").matches;
    const bar = this.#bar;
    if (!on || !vv || !coarse) {
      if (bar.hasAttribute("popover")) {
        if (bar.matches(":popover-open")) bar.hidePopover();
        bar.removeAttribute("popover");
      }
      bar.classList.remove("floating");
      bar.style.top = "";
      this.#barSpace.hidden = true;
      vv?.removeEventListener("resize", this.#place);
      vv?.removeEventListener("scroll", this.#place);
      return;
    }
    if (!this.#bar.classList.contains("floating")) {
      this.#barSpace.style.height = `${this.#bar.offsetHeight}px`;
      this.#barSpace.hidden = false;
    }
    bar.classList.add("floating");
    // A fixed box is placed against the nearest ancestor with a transform
    // (a sheet moving under the finger, say), not the window; the top layer
    // is always placed against the window.
    if (popovers && bar.isConnected && !bar.matches(":popover-open")) {
      bar.setAttribute("popover", "manual");
      bar.showPopover();
    }
    vv.addEventListener("resize", this.#place);
    vv.addEventListener("scroll", this.#place);
    this.#place();
  }

  #place = (): void => {
    const vv = window.visualViewport;
    if (!vv || !this.#bar.classList.contains("floating")) return;
    const height = this.#bar.offsetHeight;
    this.#bar.style.top = `${vv.offsetTop + vv.height - height}px`;
  };
}
