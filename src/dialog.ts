import { Base, h } from "./base";
import { iconSVG } from "./icons";
import { coarse, dragToClose, firstFocusable, narrow, onShadeTap } from "./sheet";

// The screen's safe areas: an iPhone's rounded corners, notch and home
// indicator, where nothing should sit.
const safe = {
  top: "env(safe-area-inset-top, 0px)",
  right: "env(safe-area-inset-right, 0px)",
  bottom: "env(safe-area-inset-bottom, 0px)",
  left: "env(safe-area-inset-left, 0px)",
};

const css = `
:host { display: contents; }
dialog {
  inset: ${safe.top} ${safe.right} ${safe.bottom} ${safe.left};
  margin: auto; width: min(28rem, calc(100vw - 2rem - ${safe.left} - ${safe.right}));
  max-width: calc(100vw - 2rem - ${safe.left} - ${safe.right});
  max-height: calc(100dvh - 2rem - ${safe.top} - ${safe.bottom});
  overflow: auto; overscroll-behavior: contain; background: var(--panel); color: var(--fg); padding: 1.5rem;
  box-shadow: 0 0 0 2px var(--fg), 8px 8px 0 var(--stack1);
}
:host([wide]) dialog { width: min(48rem, calc(100vw - 2rem - ${safe.left} - ${safe.right})); }
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
.body { display: flex; flex-direction: column; gap: 1rem; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
/* The heading keeps clear of the close button beside it. */
:host(:not([no-close])) ::slotted(:is(h1, h2, h3, h4, h5, h6, header):first-child) { padding-inline-end: 2.25rem; }

.close {
  position: absolute; top: 0.5rem; inset-inline-end: 0.5rem;
  display: inline-flex; align-items: center; justify-content: center;
  width: var(--target, 2.75rem); height: var(--target, 2.75rem);
  border: 2px solid transparent; background: transparent; color: var(--fg); cursor: pointer;
}
.close:hover { border-color: var(--fg); }

.handle { display: none; }
dialog.sheet {
  inset: 0; margin: auto 0 0; width: 100%; max-width: 100%; max-height: 85dvh;
  padding-top: 0;
  padding-bottom: calc(1.5rem + ${safe.bottom});
  padding-left: max(1.25rem, ${safe.left});
  padding-right: max(1.25rem, ${safe.right});
  box-shadow: none; border-top: var(--rule, 2px) solid var(--fg);
  translate: 0 var(--sheet-drag, 0px);
  transition: translate 160ms ease-out;
  animation: sheet-in 160ms ease-out;
}
dialog.sheet[data-dragging] { transition: none; }
@keyframes sheet-in { from { translate: 0 1.5rem; opacity: 0; } }
/* The handle and the heading drag the sheet; the handle takes presses
   44 pixels tall, reaching down beside the close button. */
dialog.sheet .handle {
  position: relative; display: flex; justify-content: center; align-items: center; height: 2rem;
  margin-inline: 3.5rem; touch-action: none; cursor: grab;
}
dialog.sheet .handle::after { content: ""; position: absolute; inset: 0 0 -0.75rem; }
:host(:not([no-close])) dialog.sheet ::slotted(:is(h1, h2, h3, h4, h5, h6, header, [role="heading"]):first-child) {
  touch-action: none;
}
:host([no-close]) dialog.sheet .handle { visibility: hidden; }
.handle span { width: 2.5rem; height: 0.3125rem; border-radius: 999px; background: var(--muted); }
/* Beside the heading, below the handle. */
dialog.sheet .close { top: 1.5rem; inset-inline-end: max(0.5rem, ${safe.right}); }
@media (forced-colors: active) {
  .handle span { background: CanvasText; }
}
`;

export type CloseEvent = CustomEvent<{ returnValue: string }>;

// <piperun-dialog label="Rename w1"><h2>…</h2>…<piperun-button slot="actions">…</piperun-dialog>:
// a modal dialog over the page. open (or show()) opens it; Escape, close(),
// a button with data-close, its close button or a tap on the shade around it
// closes it, sending piperun-close with the button's value ("" for the
// others). It opens on its first control, or the one marked autofocus.
//
// The close button is an X at the top end, named by close-label ("Close"
// unless set: give it the page's language); no-close leaves it out, and the
// sheet's handle with it, for a dialog that must be answered with its own
// buttons. no-scrim-close keeps a tap on the shade from closing it, for
// content that can't be shown again. sheet opens it from the bottom of a
// touch screen, or of a screen narrower than breakpoint (768 pixels unless
// set), with a handle that closes it when dragged down; on a touch screen
// it opens on its heading, so the keyboard doesn't cover the sheet before
// the reader asks for it. It keeps clear of the screen's safe areas.
export class PiperunDialog extends Base {
  static observedAttributes = ["open", "label", "close-label", "no-close"];
  #handle = h("div", { class: "handle", part: "handle", "aria-hidden": "true" }, h("span"));
  #close = h("button", { class: "close", part: "close", type: "button" });
  #dialog = h("dialog", { part: "dialog" });
  #actions = h("slot", { name: "actions" });
  #body = h("slot");

  constructor() {
    super(css);
    const actions = h("div", { class: "actions", part: "actions", hidden: true }, this.#actions);
    this.#close.append(iconSVG("x", 20));
    // The close button comes last, so Tab reaches it after the content.
    this.#dialog.append(
      this.#handle,
      h("div", { class: "body", part: "body" }, this.#body),
      actions,
      this.#close,
    );
    this.#actions.addEventListener("slotchange", () => {
      actions.hidden = this.#actions.assignedElements().length === 0;
    });
    this.root.append(this.#dialog);
    this.#dialog.addEventListener("close", () => {
      window.removeEventListener("resize", this.#onResize);
      if (this.hasAttribute("open")) this.removeAttribute("open");
      this.emit("piperun-close", { returnValue: this.#dialog.returnValue });
    });
    this.addEventListener("click", (e) => {
      const b = (e.target as Element | null)?.closest?.("[data-close]");
      if (b && this.contains(b)) this.close(b.getAttribute("value") ?? "");
    });
    this.#close.addEventListener("click", () => this.close());
    onShadeTap(
      this.#dialog,
      () => this.#dialog,
      () => {
        if (!this.hasAttribute("no-scrim-close")) this.close();
      },
    );
    dragToClose({
      box: this.#dialog,
      // the handle, and the heading given first: the sheet's title band
      grips: () => {
        const first = this.firstElementChild;
        const band = first?.matches('h1, h2, h3, h4, h5, h6, header, [role="heading"]');
        return [this.#handle, band ? first : null];
      },
      close: () => this.close(),
      can: () => this.#dialog.classList.contains("sheet") && !this.hasAttribute("no-close"),
    });
  }

  get open(): boolean {
    return this.hasAttribute("open");
  }
  set open(v: boolean) {
    this.toggleAttribute("open", !!v);
  }

  show(): void {
    this.open = true;
  }

  close(returnValue = ""): void {
    if (this.#dialog.open) this.#dialog.close(returnValue);
    else this.open = false;
  }

  disconnectedCallback(): void {
    window.removeEventListener("resize", this.#onResize);
  }

  #onResize = (): void => {
    this.#dialog.classList.toggle("sheet", this.hasAttribute("sheet") && narrow(this));
  };

  // focusFirst puts the focus where the dialog opens, as a browser does but
  // into the caller's content, which not every browser looks into: the
  // heading of a sheet on a touch screen, else what is marked autofocus, else
  // the first control, else the close button.
  #focusFirst(): void {
    const sheet = this.#dialog.classList.contains("sheet");
    if (sheet && coarse()) {
      const heading = this.querySelector<HTMLElement>(
        ':scope > :is(h1, h2, h3, h4, h5, h6, [role="heading"])',
      );
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
        return;
      }
    }
    const content = [...this.#body.assignedElements(), ...this.#actions.assignedElements()];
    const marked = content.flatMap((el) => [
      ...(el.matches("[autofocus]") ? [el] : []),
      ...el.querySelectorAll("[autofocus]"),
    ])[0];
    if (marked instanceof HTMLElement) {
      marked.focus();
      return;
    }
    const at = document.activeElement;
    if (at && at !== this && this.contains(at)) return;
    const to = firstFocusable(content) ?? (this.#close.hidden ? null : this.#close);
    to?.focus();
  }

  protected render(): void {
    const label = this.getAttribute("label");
    if (label) this.#dialog.setAttribute("aria-label", label);
    else this.#dialog.removeAttribute("aria-label");
    this.#close.setAttribute("aria-label", this.getAttribute("close-label") || "Close");
    this.#close.hidden = this.hasAttribute("no-close");
    if (this.open && !this.#dialog.open) {
      this.#dialog.returnValue = "";
      this.#onResize();
      window.addEventListener("resize", this.#onResize);
      if (typeof this.#dialog.showModal === "function") this.#dialog.showModal();
      else this.#dialog.setAttribute("open", "");
      this.#focusFirst();
    } else if (!this.open && this.#dialog.open) {
      this.#dialog.close();
    }
  }
}
