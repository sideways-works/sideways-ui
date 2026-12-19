// What every element's shadow root shares: the page's resets, the focus
// ring and selection, and reduced motion, none of which cross a shadow
// boundary on their own.
export const baseCSS = `
:host { box-sizing: border-box; }
*, ::before, ::after { box-sizing: border-box; border: 0 solid; margin: 0; padding: 0; }
button, input, select, textarea {
  font: inherit; font-feature-settings: inherit; font-variation-settings: inherit;
  letter-spacing: inherit; color: inherit; opacity: 1; background-color: transparent; border-radius: 0;
}
svg, canvas { display: block; vertical-align: middle; }
[hidden]:where(:not([hidden="until-found"])) { display: none !important; }
:focus-visible {
  outline: 3px solid var(--ring, #6a48d7);
  outline-offset: 2px;
  box-shadow: 0 0 0 6px var(--ring-halo, #fff4e2);
}
::selection { background: var(--run); color: var(--on-status); }
.mono {
  font-family: var(--type-mono);
  font-variant-numeric: tabular-nums;
  font-variant-ligatures: none;
  unicode-bidi: plaintext;
}
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { animation: none !important; transition: none !important; }
}
`;

const sheets = new Map<string, CSSStyleSheet>();
const added = new WeakMap<ShadowRoot | Document, Set<string>>();

function constructable(): boolean {
  try {
    return (
      "adoptedStyleSheets" in Document.prototype &&
      typeof CSSStyleSheet.prototype.replaceSync === "function"
    );
  } catch {
    return false;
  }
}

// adopt gives a root the styles, shared between every root that adopts the
// same text, or as style elements where constructed sheets aren't there.
export function adopt(root: ShadowRoot | Document, css: string[]): void {
  if (constructable()) {
    const list = css.map((text) => {
      let s = sheets.get(text);
      if (!s) {
        s = new CSSStyleSheet();
        s.replaceSync(text);
        sheets.set(text, s);
      }
      return s;
    });
    root.adoptedStyleSheets = [
      ...root.adoptedStyleSheets.filter((s) => !list.includes(s)),
      ...list,
    ];
    return;
  }
  const into = root instanceof Document ? root.head : root;
  let had = added.get(root);
  if (!had) {
    had = new Set();
    added.set(root, had);
  }
  for (const text of css) {
    if (had.has(text)) continue;
    had.add(text);
    const style = document.createElement("style");
    style.textContent = text;
    into.append(style);
  }
}

// define registers an element once, so a page and an extension that both
// load the package don't collide.
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}

// Base is a piperun-* element: an open shadow root with the shared styles
// and the element's own, rendered again whenever an observed attribute changes.
export abstract class Base extends HTMLElement {
  protected readonly root: ShadowRoot;

  constructor(css: string, init: Partial<ShadowRootInit> = {}) {
    super();
    this.root = this.attachShadow({ mode: "open", ...init });
    adopt(this.root, [baseCSS, css]);
  }

  connectedCallback(): void {
    this.render();
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.render();
  }

  protected abstract render(): void;

  // emit sends a piperun-* event that crosses shadow roots; false when a listener cancelled it.
  protected emit<T>(type: string, detail: T, cancelable = false): boolean {
    return this.dispatchEvent(
      new CustomEvent<T>(type, { detail, bubbles: true, composed: true, cancelable }),
    );
  }

  protected num(name: string, fallback: number): number {
    const v = Number(this.getAttribute(name) ?? Number.NaN);
    return Number.isFinite(v) ? v : fallback;
  }
}

// upgrade takes over properties set on an element before it was defined,
// which would otherwise hide its accessors.
export function upgrade(el: HTMLElement, names: readonly string[]): void {
  const own = el as unknown as Record<string, unknown>;
  for (const n of names) {
    if (!Object.hasOwn(el, n)) continue;
    const v = own[n];
    delete own[n];
    own[n] = v;
  }
}

// reflect writes a property's value to its attribute, or takes the
// attribute away for null or undefined.
export function reflect(el: Element, name: string, v: unknown): void {
  if (v === null || v === undefined) el.removeAttribute(name);
  else el.setAttribute(name, String(v));
}

// formOf is a control's form: the one its form attribute names in its
// tree, else the one around it.
export function formOf(el: Element): HTMLFormElement | null {
  const id = el.getAttribute("form");
  if (id === null) return el.closest("form");
  const root = el.getRootNode();
  // a control outside any document or shadow root has no form by id
  if (!("getElementById" in root)) return null;
  const named = (root as Document | ShadowRoot).getElementById(id);
  return named?.localName === "form" ? (named as HTMLFormElement) : null;
}

// h makes an element with attributes and children.
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | undefined> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children);
  return el;
}

// submit submits a form as requestSubmit does. A frame sandboxed without
// allow-forms, as a plugin's frame is, drops the submission in Chromium and
// Firefox before the submit event, so the page's own submit handlers never
// run. When the browser neither sent the event nor found a field invalid,
// the form is checked here and the event sent by hand; its submitter is
// null, as requestSubmit's is for a custom element.
export function submit(form: HTMLFormElement): void {
  if (!form.isConnected) return;
  const root = form.getRootNode();
  let handled = false;
  const seen = () => {
    handled = true;
  };
  for (const type of ["submit", "invalid"]) root.addEventListener(type, seen, { capture: true });
  try {
    form.requestSubmit();
  } finally {
    for (const type of ["submit", "invalid"])
      root.removeEventListener(type, seen, { capture: true });
  }
  if (handled || (!form.noValidate && !form.reportValidity())) return;
  form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
}
