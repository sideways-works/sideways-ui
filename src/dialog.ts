import { Base, h } from "./base";

const css = `
:host { display: contents; }
dialog {
  margin: auto; width: min(28rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem);
  overflow: auto; background: var(--panel); color: var(--fg); padding: 1.5rem;
  box-shadow: 0 0 0 2px var(--fg), 8px 8px 0 var(--stack1);
}
:host([wide]) dialog { width: min(48rem, calc(100vw - 2rem)); }
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
.body { display: flex; flex-direction: column; gap: 1rem; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
`;

export type CloseEvent = CustomEvent<{ returnValue: string }>;

// <piperun-dialog label="Rename w1"><h2>…</h2>…<piperun-button slot="actions">…</piperun-dialog>:
// a modal dialog over the page. open (or show()) opens it; Escape, close()
// or a button with data-close closes it, sending piperun-close with the
// button's value.
export class PiperunDialog extends Base {
  static observedAttributes = ["open", "label"];
  #dialog = h("dialog", { part: "dialog" });
  #actions = h("slot", { name: "actions" });

  constructor() {
    super(css);
    const actions = h("div", { class: "actions", part: "actions", hidden: true }, this.#actions);
    this.#dialog.append(h("div", { class: "body", part: "body" }, h("slot")), actions);
    this.#actions.addEventListener("slotchange", () => {
      actions.hidden = this.#actions.assignedElements().length === 0;
    });
    this.root.append(this.#dialog);
    this.#dialog.addEventListener("close", () => {
      if (this.hasAttribute("open")) this.removeAttribute("open");
      this.emit("piperun-close", { returnValue: this.#dialog.returnValue });
    });
    this.addEventListener("click", (e) => {
      const b = (e.target as Element | null)?.closest?.("[data-close]");
      if (b && this.contains(b)) this.close(b.getAttribute("value") ?? "");
    });
  }

  get open(): boolean {
    return this.hasAttribute("open");
  }
  set open(v: boolean) {
    this.toggleAttribute("open", v);
  }

  show(): void {
    this.open = true;
  }

  close(returnValue = ""): void {
    if (this.#dialog.open) this.#dialog.close(returnValue);
    else this.open = false;
  }

  protected render(): void {
    const label = this.getAttribute("label");
    if (label) this.#dialog.setAttribute("aria-label", label);
    else this.#dialog.removeAttribute("aria-label");
    if (this.open && !this.#dialog.open) {
      this.#dialog.returnValue = "";
      if (typeof this.#dialog.showModal === "function") this.#dialog.showModal();
      else this.#dialog.setAttribute("open", "");
    } else if (!this.open && this.#dialog.open) {
      this.#dialog.close();
    }
  }
}
