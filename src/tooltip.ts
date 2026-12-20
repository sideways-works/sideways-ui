import { Base, h, reflect, upgrade } from "./base";

const css = `
:host { display: contents; }
::slotted(*) { -webkit-touch-callout: none; }
.tip {
  position: fixed; inset: auto; margin: 0; padding: 0.25rem 0.5rem; border: 0; overflow: visible;
  width: max-content; max-width: min(20rem, calc(100vw - 1rem)); z-index: 1000;
  background: var(--fg); color: var(--bg); font: 600 0.8125rem/1.35 var(--type-sans);
  overflow-wrap: anywhere; text-align: start;
}
.tip:not(.open) { display: none; }
@media (forced-colors: active) { .tip { border: 1px solid CanvasText; } }
`;

// How far the tip sits from its control and from the window's edges, in pixels.
const gap = 6;
const edge = 8;
// How long a finger presses before the tip shows, and how long it stays after.
const press = 500;
const after = 1500;
// How far a finger may move during the press before it counts as a scroll.
const slop = 10;

const supportsPopover = typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;

// <piperun-tooltip text="New group"><a href="/new/group" aria-label="New group">…</a></piperun-tooltip>
// shows its text beside the control it holds: when a mouse rests on it for
// delay milliseconds (400 by default) where the screen can hover, at once
// on keyboard focus, and after a finger presses it for half a second, which
// then doesn't count as a tap. Escape, leaving, or the control scrolling
// out of the window hides it. The tip
// is drawn above everything, so no box clips it. A control with no name of
// its own takes the text as its name; one whose name says something else
// takes it as its description.
export class PiperunTooltip extends Base {
  static observedAttributes = ["text", "delay"];
  #tip = h("div", { class: "tip", part: "tip", "aria-hidden": "true" });
  #timer: ReturnType<typeof setTimeout> | undefined;
  #shown = false;
  #pressed: { x: number; y: number } | null = null;
  #swallow = false;
  #pointedAt = Number.NEGATIVE_INFINITY;
  // a tip whose size changes once shown, as when its face arrives, is placed again
  #resized =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          if (this.#shown) this.#place();
        })
      : null;
  #named: { el: Element; attr: "aria-label" | "aria-description"; value: string } | null = null;
  // watch follows the control's words and names, which a parser may still be adding.
  #watch = typeof MutationObserver === "function" ? new MutationObserver(() => this.#name()) : null;
  #watched: Element | null = null;

  constructor() {
    super(css);
    if (supportsPopover) this.#tip.setAttribute("popover", "manual");
    this.root.append(h("slot"), this.#tip);
    upgrade(this, ["text", "delay"]);
    this.addEventListener("pointerenter", this.#enter);
    this.addEventListener("pointerleave", this.#leave);
    this.#tip.addEventListener("pointerenter", () => this.#cancel());
    this.#tip.addEventListener("pointerleave", this.#leave);
    this.addEventListener("focusin", this.#focus);
    this.addEventListener("focusout", () => this.hide());
    this.addEventListener("pointerdown", this.#down);
    this.addEventListener("pointermove", this.#move);
    this.addEventListener("pointerup", this.#up);
    this.addEventListener("pointercancel", this.#up);
    this.addEventListener("contextmenu", (e) => {
      if (this.#pressed || this.#swallow) e.preventDefault();
    });
    this.addEventListener("click", this.#click, true);
    this.root.querySelector("slot")?.addEventListener("slotchange", () => this.#name());
  }

  get text(): string {
    return this.getAttribute("text") ?? "";
  }
  set text(v: string) {
    reflect(this, "text", v);
  }

  get delay(): number {
    return Math.max(0, this.num("delay", 400));
  }
  set delay(v: number) {
    reflect(this, "delay", v);
  }

  // shown says whether the tip is showing.
  get shown(): boolean {
    return this.#shown;
  }

  // trigger is the control the tip belongs to: the first element inside.
  get trigger(): HTMLElement | null {
    return this.firstElementChild as HTMLElement | null;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.#name();
  }

  disconnectedCallback(): void {
    this.hide();
    this.#unname();
    this.#watch?.disconnect();
    this.#watched = null;
  }

  protected render(): void {
    this.#tip.textContent = this.text;
    this.#name();
    if (this.#shown) {
      if (this.text) this.#place();
      else this.hide();
    }
  }

  // show shows the tip now.
  show(): void {
    this.#cancel();
    const trigger = this.trigger;
    if (!this.text || !trigger || !this.isConnected) return;
    if (!this.#shown) {
      this.#shown = true;
      this.#tip.classList.add("open");
      if (supportsPopover) this.#tip.showPopover?.();
      document.addEventListener("keydown", this.#key, true);
      window.addEventListener("scroll", this.#away, { capture: true, passive: true });
      window.addEventListener("resize", this.#away);
      this.#resized?.observe(this.#tip);
    }
    this.#place();
  }

  // hide hides the tip.
  hide(): void {
    this.#cancel();
    if (!this.#shown) return;
    this.#shown = false;
    this.#tip.classList.remove("open");
    try {
      if (supportsPopover && this.#tip.matches(":popover-open")) this.#tip.hidePopover?.();
    } catch {
      // a browser that knows popover but not its selector has nothing open
    }
    document.removeEventListener("keydown", this.#key, true);
    window.removeEventListener("scroll", this.#away, true);
    window.removeEventListener("resize", this.#away);
    this.#resized?.disconnect();
  }

  #cancel(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #later(ms: number, then: () => void): void {
    this.#cancel();
    this.#timer = setTimeout(then, ms);
  }

  #enter = (e: PointerEvent): void => {
    if (e.pointerType === "touch" || !matchMedia("(hover: hover)").matches) return;
    if (this.#shown) this.#cancel();
    else this.#later(this.delay, () => this.show());
  };

  // leave gives the pointer a moment to cross onto the tip, so its words can be selected.
  #leave = (e: PointerEvent): void => {
    if (e.pointerType === "touch") return;
    if (this.#shown) this.#later(100, () => this.hide());
    else this.#cancel();
  };

  // focus shows the tip when the focus didn't come from a press: a control's
  // own :focus-visible can sit in a shadow root, out of reach.
  #focus = (): void => {
    if (performance.now() - this.#pointedAt > 1000) this.show();
  };

  #down = (e: PointerEvent): void => {
    this.#pointedAt = performance.now();
    if (e.pointerType !== "touch") return;
    this.#swallow = false;
    this.#pressed = { x: e.clientX, y: e.clientY };
    this.#later(press, () => {
      this.#pressed = null;
      this.#swallow = true;
      this.show();
    });
  };

  #move = (e: PointerEvent): void => {
    const p = this.#pressed;
    if (!p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > slop) {
      this.#pressed = null;
      this.#cancel();
    }
  };

  #up = (e: PointerEvent): void => {
    if (e.pointerType !== "touch") return;
    if (this.#pressed) {
      this.#pressed = null;
      this.#cancel();
    }
    if (this.#shown && this.#swallow) {
      this.#later(after, () => this.hide());
      // the tap a long press ends in, if the browser sends one, is not a click
      setTimeout(() => {
        this.#swallow = false;
      }, 400);
    }
  };

  #click = (e: MouseEvent): void => {
    if (!this.#swallow) return;
    this.#swallow = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  #key = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || !this.#shown) return;
    // the tip goes first; a dialog around it stays open
    e.preventDefault();
    e.stopPropagation();
    this.hide();
  };

  // away keeps the tip with its control as the page scrolls or resizes, and
  // hides it once the control has left the window.
  #away = (): void => {
    const r = this.trigger?.getBoundingClientRect();
    if (
      !r ||
      r.bottom < 0 ||
      r.top > window.innerHeight ||
      r.right < 0 ||
      r.left > window.innerWidth
    )
      this.hide();
    else this.#place();
  };

  // name gives the control the text as its name when it has none, or as
  // its description when its name says something else.
  #name(): void {
    const el = this.trigger;
    if (el !== this.#watched) {
      this.#watch?.disconnect();
      this.#watched = el;
      if (el && this.isConnected)
        this.#watch?.observe(el, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["aria-label", "aria-labelledby", "aria-description"],
        });
    }
    const want = el && this.isConnected ? this.#wanted(el) : null;
    const had = this.#named;
    if (
      had &&
      want &&
      had.el === el &&
      had.attr === want.attr &&
      had.value === want.value &&
      el.getAttribute(want.attr) === want.value
    )
      return;
    this.#unname();
    if (!el || !want) return;
    el.setAttribute(want.attr, want.value);
    this.#named = { el, ...want };
  }

  // wanted is what the control should carry, leaving out what this element set itself.
  #wanted(el: Element): { attr: "aria-label" | "aria-description"; value: string } | null {
    const text = this.text.trim();
    if (!text) return null;
    const mine = this.#named?.el === el ? this.#named : null;
    const own = (attr: string) =>
      mine?.attr === attr && el.getAttribute(attr) === mine.value ? null : el.getAttribute(attr);
    const labelled = el.getAttribute("aria-labelledby");
    const name = (
      own("aria-label") ??
      // the package's own controls take their name from a label attribute
      (el.localName.startsWith("piperun-") ? el.getAttribute("label") : null) ??
      (labelled
        ? labelled
            .split(/\s+/)
            .map((id) => el.ownerDocument.getElementById(id)?.textContent ?? "")
            .join(" ")
        : (el.textContent ?? ""))
    )
      .replace(/\s+/g, " ")
      .trim();
    if (!name) return { attr: "aria-label", value: text };
    if (name !== text && own("aria-description") === null)
      return { attr: "aria-description", value: text };
    return null;
  }

  #unname(): void {
    const n = this.#named;
    if (!n) return;
    if (n.el.getAttribute(n.attr) === n.value) n.el.removeAttribute(n.attr);
    this.#named = null;
  }

  // place puts the tip under the control, or over it where there is more
  // room there, its start edge on the control's, inside the window.
  #place(): void {
    const trigger = this.trigger;
    if (!trigger) return;
    const tip = this.#tip;
    const r = trigger.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    // measured at the window's corner, where it has the whole width to wrap in
    tip.style.left = "0px";
    tip.style.top = "0px";
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const below = vh - r.bottom - gap - edge;
    const above = r.top - gap - edge;
    const down = height <= below || below >= above;
    const rtl = getComputedStyle(this).direction === "rtl";
    const start = rtl ? r.right - width : r.left;
    const left = Math.min(Math.max(start, edge), Math.max(edge, vw - edge - width));
    tip.style.left = `${left}px`;
    tip.style.top = `${down ? r.bottom + gap : r.top - gap - height}px`;
    tip.classList.toggle("up", !down);
  }
}
