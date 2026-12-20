import { adopt, baseCSS } from "../base";
import { dragToClose, firstFocusable, narrow, onShadeTap } from "../sheet";

const safe = {
  right: "env(safe-area-inset-right, 0px)",
  bottom: "env(safe-area-inset-bottom, 0px)",
  left: "env(safe-area-inset-left, 0px)",
};

const css = `
:host { display: block; color: var(--fg); }
:host(:not([open])) { display: none; }
:host([data-sheet][open]) { display: contents; }
.panel {
  display: flex; flex-direction: column; height: 100%; min-height: 0;
  background: var(--panel); border-inline-start: var(--rule, 2px) solid var(--fg);
}
.head {
  position: relative; display: flex; align-items: center; gap: 0.75rem;
  padding-inline: 1rem 0.25rem; border-bottom: 2px solid var(--line);
}
h2 { flex: 1; min-width: 0; padding-block: 0.625rem; font-size: 1.0625rem; font-weight: 700; overflow-wrap: anywhere; }
.close {
  display: grid; place-items: center; width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  flex: none; cursor: pointer; border: 2px solid transparent;
}
.close:hover { border-color: var(--fg); }
.close svg { width: 1rem; height: 1rem; }
:host([no-close]) .close { display: none; }
.body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.handle { display: none; }

dialog {
  inset: 0; margin: auto 0 0; width: 100%; max-width: 100%; max-height: 85dvh; padding: 0;
  border: 0; border-top: var(--rule, 2px) solid var(--fg); background: var(--panel); color: var(--fg);
  overflow: hidden; translate: 0 var(--sheet-drag, 0px); transition: translate 160ms ease-out;
  animation: sheet-in 160ms ease-out;
}
dialog[open] { display: flex; flex-direction: column; }
dialog[data-dragging] { transition: none; }
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
@keyframes sheet-in { from { translate: 0 1.5rem; opacity: 0; } }
dialog .panel { border: 0; padding-bottom: ${safe.bottom}; padding-left: ${safe.left}; padding-right: ${safe.right}; }
/* The handle and the head drag the sheet; the handle takes presses 44
   pixels tall, reaching down beside the close button. */
dialog .handle {
  position: relative; display: flex; justify-content: center; align-items: center; height: 1.25rem;
  margin-inline: 3rem; touch-action: none; cursor: grab;
}
dialog .handle::after { content: ""; position: absolute; inset: 0 0 -1.5rem; }
dialog .head { touch-action: none; }
.handle span { width: 2.5rem; height: 0.3125rem; border-radius: 999px; background: var(--muted); }
:host([no-close]) dialog .handle { visibility: hidden; }
@media (forced-colors: active) { .handle span { background: CanvasText; } }
`;

const close =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

// <piperun-flow-panel open label="build">…</piperun-flow-panel>: the panel
// beside a flow for what is selected. On a wide screen it is docked where
// the host puts it, a complementary region that leaves the focus alone; on
// a touch screen, or one narrower than breakpoint (768 pixels unless set),
// it rises from the bottom as a modal sheet that takes the focus, closes
// on Escape, its X, a tap on the shade or a drag of its handle, and gives
// the focus back. Closing it removes open and sends piperun-close.
// close-label names the X ("Close" unless set); no-close leaves the X and
// the handle out.
export class PiperunFlowPanel extends HTMLElement {
  static observedAttributes = ["open", "label", "close-label", "breakpoint"];

  readonly #root: ShadowRoot;
  readonly #panel: HTMLElement;
  readonly #dialog: HTMLDialogElement;
  readonly #title: HTMLElement;
  readonly #close: HTMLButtonElement;
  #back: HTMLElement | null = null;
  #media: MediaQueryList | null = null;
  #onMedia = () => this.#place();

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open" });
    adopt(this.#root, [baseCSS, css]);
    this.#root.innerHTML = `
      <section class="panel" part="panel" aria-labelledby="title">
        <div class="handle" part="handle"><span></span></div>
        <div class="head" part="head">
          <h2 id="title" part="title"></h2>
          <button type="button" class="close" part="close">${close}</button>
        </div>
        <div class="body" part="body"><slot></slot></div>
      </section>
      <dialog part="sheet" aria-labelledby="title"></dialog>`;
    this.#panel = this.#root.querySelector(".panel") as HTMLElement;
    this.#dialog = this.#root.querySelector("dialog") as HTMLDialogElement;
    this.#title = this.#root.querySelector("h2") as HTMLElement;
    this.#close = this.#root.querySelector(".close") as HTMLButtonElement;
    this.#close.addEventListener("click", () => this.close());
    this.#dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.close();
    });
    onShadeTap(
      this.#dialog,
      () => this.#panel,
      () => this.close(),
    );
    const handle = this.#root.querySelector(".handle") as HTMLElement;
    const head = this.#root.querySelector(".head");
    dragToClose({
      box: this.#dialog,
      grips: () => [handle, head],
      scroller: this.#root.querySelector(".body") as HTMLElement,
      close: () => this.close(),
      can: () => !this.hasAttribute("no-close"),
    });
  }

  get open(): boolean {
    return this.hasAttribute("open");
  }

  set open(value: boolean) {
    this.toggleAttribute("open", !!value);
  }

  show(): void {
    this.open = true;
  }

  // close closes the panel as the reader would, sending piperun-close.
  close(): void {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(
      new CustomEvent("piperun-close", { bubbles: true, composed: true, detail: {} }),
    );
  }

  connectedCallback(): void {
    if (typeof matchMedia === "function") {
      this.#media = matchMedia(`(max-width: ${this.#breakpoint() - 0.02}px), (pointer: coarse)`);
      this.#media.addEventListener("change", this.#onMedia);
    }
    window.addEventListener("resize", this.#onMedia);
    this.#texts();
    this.#place();
  }

  disconnectedCallback(): void {
    this.#media?.removeEventListener("change", this.#onMedia);
    window.removeEventListener("resize", this.#onMedia);
    if (this.#dialog.open) this.#dialog.close();
  }

  attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    if (!this.isConnected || old === value) return;
    if (name === "breakpoint") {
      this.disconnectedCallback();
      this.connectedCallback();
      return;
    }
    this.#texts();
    if (name === "open") this.#place();
  }

  #breakpoint(): number {
    const v = Number(this.getAttribute("breakpoint") ?? Number.NaN);
    return Number.isFinite(v) && v > 0 ? v : 768;
  }

  #texts(): void {
    this.#title.textContent = this.getAttribute("label") ?? "";
    const name = this.getAttribute("close-label") ?? "Close";
    this.#close.setAttribute("aria-label", name);
    this.#close.title = name;
  }

  // place docks the panel or makes it a sheet, by the screen, and opens or
  // closes the sheet with open.
  #place(): void {
    const sheet = narrow(this);
    this.toggleAttribute("data-sheet", sheet);
    if (sheet && this.open) {
      if (this.#panel.parentElement !== this.#dialog) this.#dialog.append(this.#panel);
      if (!this.#dialog.open) {
        const active = document.activeElement;
        this.#back = active instanceof HTMLElement ? active : null;
        this.#dialog.showModal();
        requestAnimationFrame(() => {
          if (!this.#dialog.open) return;
          const first = firstFocusable([this]) ?? this.#close;
          if (!this.contains(document.activeElement)) first.focus();
        });
      }
      return;
    }
    if (this.#dialog.open) {
      this.#dialog.close();
      const back = this.#back;
      this.#back = null;
      if (back?.isConnected) back.focus({ preventScroll: true });
    }
    if (this.#panel.parentNode !== this.#root) this.#root.prepend(this.#panel);
    if (!sheet && this.open) this.#panel.setAttribute("role", "complementary");
    else this.#panel.removeAttribute("role");
  }
}
