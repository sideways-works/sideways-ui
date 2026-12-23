import { Base, h } from "./base";
import { iconSVG } from "./icons";
import type { TerminalEngine } from "./terminal/engine";
import {
  keyData,
  type TerminalKey,
  type TerminalLabels,
  terminalLabels,
  withControl,
} from "./terminal/keys";

const css = `
:host { display: block; min-width: 0; color: var(--term-fg); }
:host([hidden]) { display: none; }
.box {
  position: relative; min-width: 0; contain: inline-size;
  height: var(--terminal-height, min(70vh, 30rem));
  border: 2px solid var(--fg); background: var(--term); padding: 0.375rem;
  direction: ltr; text-align: left; overflow: hidden;
}
.box:focus-within { box-shadow: 0 0 0 2px var(--ring-halo), 0 0 0 5px var(--ring); }
.screen { width: 100%; height: 100%; }
/* The keys a phone's keyboard lacks, under the screen while it can be typed into. */
.keys {
  display: none; gap: 0.25rem; padding: 0.25rem; overflow-x: auto; overflow-y: hidden;
  overscroll-behavior-x: contain; scrollbar-width: none;
  border: 2px solid var(--fg); border-top: 0; background: var(--term); direction: ltr;
}
.keys::-webkit-scrollbar { display: none; }
@media (pointer: coarse) { :host([live]) .keys { display: flex; } }
/* The keys share the row's width, so all seven fit a phone held upright. */
.keys button {
  flex: 1 0 auto; display: inline-flex; align-items: center; justify-content: center;
  min-width: 2.25rem; min-height: var(--target, 2.75rem); padding-inline: 0.25rem;
  border: 2px solid var(--term-muted); color: var(--term-fg);
  font: 600 0.75rem var(--type-mono); cursor: pointer; touch-action: manipulation;
}
.keys button[aria-pressed="true"] { background: var(--term-fg); color: var(--term); border-color: var(--term-fg); }
.keys button:focus-visible { outline-color: var(--term-fg); }
@media (forced-colors: active) {
  .box, .keys { border-color: CanvasText; }
  .keys button[aria-pressed="true"] { background: Highlight; color: HighlightText; }
}
`;

// The tokens a terminal is drawn in, by xterm.js's names for them.
const themeTokens: Record<string, string> = {
  background: "--term",
  foreground: "--term-fg",
  cursor: "--term-cursor",
  cursorAccent: "--term",
  selectionBackground: "--term-selection",
  black: "--term-black",
  red: "--term-red",
  green: "--term-green",
  yellow: "--term-yellow",
  blue: "--term-blue",
  magenta: "--term-magenta",
  cyan: "--term-cyan",
  white: "--term-white",
  brightBlack: "--term-bright-black",
  brightRed: "--term-bright-red",
  brightGreen: "--term-bright-green",
  brightYellow: "--term-bright-yellow",
  brightBlue: "--term-bright-blue",
  brightMagenta: "--term-bright-magenta",
  brightCyan: "--term-bright-cyan",
  brightWhite: "--term-bright-white",
};

const darkQuery = "(prefers-color-scheme: dark)";

// The keys a read-only terminal scrolls with.
const scrolls: Record<string, Parameters<TerminalEngine["scroll"]>[0]> = {
  ArrowUp: "line-up",
  ArrowDown: "line-down",
  PageUp: "page-up",
  PageDown: "page-down",
  Home: "top",
  End: "bottom",
};

const rowKeys: TerminalKey[] = ["escape", "tab", "control", "left", "up", "down", "right"];
const keyIcons: Partial<Record<TerminalKey, "chevron">> = {
  left: "chevron",
  up: "chevron",
  down: "chevron",
  right: "chevron",
};
const turns: Partial<Record<TerminalKey, string>> = {
  left: "180deg",
  up: "-90deg",
  down: "90deg",
  right: "0deg",
};

export type TerminalDataEvent = CustomEvent<{ data: string }>;
export type TerminalResizeEvent = CustomEvent<{ cols: number; rows: number }>;

// <piperun-terminal label="Build log">: a terminal screen (xterm.js), dark in
// both themes, in the tokens' colours. By itself it is a log: write() puts a
// program's output on it, colours and cursor moves included, it takes the
// focus and scrolls with the arrows, the page keys, Home and End, and Tab
// moves on. live makes it a console: what is typed goes out as
// piperun-terminal-data ({ data }) for the app to send to the other end;
// Escape, then Tab, leaves it. On a touch screen a live terminal has a row
// of the keys a phone's keyboard lacks (Esc, Tab, Ctrl, the arrows), named
// by labels. Its size in columns and rows goes out as
// piperun-terminal-resize ({ cols, rows }) as its box changes; the box is
// --terminal-height tall. Text stays left to right in any page. Links in
// the output (http and https only) open in a new tab. xterm.js loads with
// the first terminal shown; what is written before then waits for it.
export class PiperunTerminal extends Base {
  static observedAttributes = ["label", "live", "scrollback", "font-size", "screen-reader"];
  #screen = h("div", { class: "screen", part: "screen" });
  #box = h("div", { class: "box", part: "box", dir: "ltr" }, this.#screen);
  #keys = h("div", { class: "keys", part: "keys", role: "toolbar", dir: "ltr" });
  #engine: TerminalEngine | null = null;
  #loading = false;
  #pending: (string | Uint8Array)[] = [];
  #labels: TerminalLabels = terminalLabels;
  #control = false;
  #leaving = false;
  #sizes: ResizeObserver | null = null;
  #themes: MutationObserver | null = null;
  #themed = () => this.#engine?.setTheme(this.#theme());
  #viewport = () => {
    if (this.matches(":focus-within")) this.scrollIntoView({ block: "nearest" });
  };

  constructor() {
    super(css, { delegatesFocus: true });
    this.root.append(this.#box, this.#keys);
    // A press on a key keeps the focus, and the phone's keyboard, where
    // they are. Safari sends no click after a touch whose pointerdown was
    // held back, so a touch presses the key as it lifts; a click that may
    // follow it is not a second press.
    const keyOf = (e: Event) =>
      (e.target as Element).closest<HTMLButtonElement>("button[data-key]")?.dataset.key as
        | TerminalKey
        | undefined;
    let down: TerminalKey | undefined;
    let touched = Number.NEGATIVE_INFINITY;
    this.#keys.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      down = keyOf(e);
    });
    this.#keys.addEventListener("pointerup", (e) => {
      const key = keyOf(e);
      if (e.pointerType === "mouse" || !key || key !== down) return;
      touched = e.timeStamp;
      this.#press(key);
    });
    this.#keys.addEventListener("click", (e) => {
      const key = keyOf(e);
      if (!key || e.timeStamp - touched < 800) return;
      this.#press(key);
    });
  }

  // labels are the terminal's own words, in the page's language.
  get labels(): TerminalLabels {
    return this.#labels;
  }
  set labels(v: Partial<TerminalLabels> | null | undefined) {
    this.#labels = { ...terminalLabels, ...(v ?? {}) };
    this.#drawKeys();
  }

  get live(): boolean {
    return this.hasAttribute("live");
  }
  set live(v: boolean) {
    this.toggleAttribute("live", !!v);
  }

  // cols and rows are the terminal's size, once it has been laid out; 0 before.
  get cols(): number {
    return this.#engine?.cols ?? 0;
  }
  get rows(): number {
    return this.#engine?.rows ?? 0;
  }

  // write puts output on the screen: text with its escape sequences, or bytes.
  write(data: string | Uint8Array): void {
    if (this.#engine) this.#engine.write(data);
    else this.#pending.push(data);
  }

  writeln(text: string): void {
    this.write(`${text}\r\n`);
  }

  // clear leaves only the cursor's line; reset starts the screen afresh.
  clear(): void {
    if (this.#engine) this.#engine.clear();
    else this.#pending = [];
  }

  reset(): void {
    if (this.#engine) this.#engine.reset();
    else this.#pending = [];
  }

  // fit sets the columns and rows to the box again, as after a change the box didn't see.
  fit(): void {
    this.#engine?.fit();
  }

  override focus(options?: FocusOptions): void {
    if (this.#engine) this.#engine.focus();
    else super.focus(options);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The screen loads once the box has a size: not while it is hidden.
    this.#sizes ??= new ResizeObserver(() => {
      if (this.#box.clientWidth === 0 || this.#box.clientHeight === 0) return;
      if (!this.#engine && !this.#loading) this.#load();
      else this.#engine?.fit();
    });
    this.#sizes.observe(this.#box);
    this.#themes ??= new MutationObserver(this.#themed);
    this.#themes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    matchMedia(darkQuery).addEventListener("change", this.#themed);
    window.visualViewport?.addEventListener("resize", this.#viewport);
  }

  disconnectedCallback(): void {
    this.#sizes?.disconnect();
    this.#themes?.disconnect();
    matchMedia(darkQuery).removeEventListener("change", this.#themed);
    window.visualViewport?.removeEventListener("resize", this.#viewport);
  }

  #font(): { family: string; size: number } {
    const family =
      getComputedStyle(this).getPropertyValue("--type-mono").trim() || "ui-monospace, monospace";
    return { family, size: this.num("font-size", 13) };
  }

  // theme is the terminal's colours as the tokens give them here, now.
  #theme(): Record<string, string> {
    const style = getComputedStyle(this);
    const theme: Record<string, string> = {};
    for (const [key, token] of Object.entries(themeTokens)) {
      const v = style.getPropertyValue(token).trim();
      if (v) theme[key] = v;
    }
    return theme;
  }

  #load(): void {
    this.#loading = true;
    const font = this.#font();
    // The screen measures its cells from the face it has when it opens: it
    // waits for the monospace face, or letters overlap and lines are cut.
    const faces = document.fonts
      ? Promise.all([
          document.fonts.load(`${font.size}px ${font.family}`),
          document.fonts.load(`bold ${font.size}px ${font.family}`),
        ]).catch(() => undefined)
      : Promise.resolve();
    void faces
      .then(() => import("./terminal/engine"))
      .then(({ TerminalEngine }) => {
        this.#loading = false;
        if (!this.isConnected || this.#engine) return;
        this.#engine = new TerminalEngine({
          parent: this.#screen,
          root: this.root,
          live: this.live,
          label: this.getAttribute("label") ?? "",
          scrollback: this.num("scrollback", 5000),
          fontFamily: font.family,
          fontSize: font.size,
          theme: this.#theme(),
          screenReader: this.hasAttribute("screen-reader"),
          onData: (d) => this.#typed(d),
          onResize: (cols, rows) => this.emit("piperun-terminal-resize", { cols, rows }),
          onKey: (e) => this.#key(e),
        });
        for (const d of this.#pending) this.#engine.write(d);
        this.#pending = [];
      })
      .catch(() => {
        this.#loading = false;
      });
  }

  // key decides about a key before the terminal sees it: a log scrolls and
  // lets Tab move on; a console lets Tab move on only after Escape.
  #key(e: KeyboardEvent): boolean {
    if (e.type !== "keydown") return true;
    if (!this.live) {
      if (e.key === "Tab") return false;
      const how = scrolls[e.key];
      if (!how || e.altKey || e.ctrlKey || e.metaKey) return true;
      e.preventDefault();
      this.#engine?.scroll(how);
      return false;
    }
    const leaving = this.#leaving;
    this.#leaving = e.key === "Escape" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
    if (leaving && e.key === "Tab") return false;
    return true;
  }

  #typed(data: string): void {
    if (!this.live) return;
    let d = data;
    if (this.#control) {
      d = withControl(d);
      this.#setControl(false);
    }
    this.emit("piperun-terminal-data", { data: d });
  }

  #press(key: TerminalKey): void {
    if (key === "control") {
      this.#setControl(!this.#control);
      return;
    }
    this.#setControl(false);
    this.emit("piperun-terminal-data", { data: keyData(key, this.#engine?.applicationCursor) });
    this.#engine?.focus();
  }

  #setControl(on: boolean): void {
    this.#control = on;
    this.#keys.querySelector('[data-key="control"]')?.setAttribute("aria-pressed", String(on));
  }

  // drawKeys puts the row's keys in, with their words, only for a live terminal.
  #drawKeys(): void {
    if (!this.live) {
      this.#keys.replaceChildren();
      this.#keys.removeAttribute("aria-label");
      this.#setControl(false);
      return;
    }
    const l = this.#labels;
    this.#keys.setAttribute("aria-label", l.keys);
    this.#keys.replaceChildren(
      ...rowKeys.map((key) => {
        const b = h("button", { type: "button", "data-key": key, part: `key key-${key}` });
        const icon = keyIcons[key];
        if (icon) {
          const svg = iconSVG(icon, 16);
          svg.style.rotate = turns[key] ?? "0deg";
          b.append(svg);
          b.setAttribute("aria-label", l[key]);
        } else b.textContent = l[key];
        if (key === "control") b.setAttribute("aria-pressed", String(this.#control));
        return b;
      }),
    );
  }

  protected render(): void {
    this.#drawKeys();
    const e = this.#engine;
    if (!e) return;
    e.setLive(this.live);
    e.setLabel(this.getAttribute("label") ?? "");
    const font = this.#font();
    e.setFont(font.family, font.size);
  }
}
