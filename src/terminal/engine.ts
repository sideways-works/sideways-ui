// The terminal's xterm.js, loaded with the first terminal shown: the screen,
// its scrollback, fitting its columns and rows to the box, and links the
// output holds opening in a new tab.
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { type ITheme, Terminal } from "@xterm/xterm";
import xtermCSS from "@xterm/xterm/css/xterm.css?raw";
import { adopt } from "../base";
import { openLink } from "./keys";

// Within the element's shadow root: the screen fills the box, and xterm's
// own text field, which the keyboard types into, is set large enough that a
// phone doesn't zoom in when it takes the focus.
const ownCSS = `
.xterm { height: 100%; }
.xterm .xterm-viewport { background-color: transparent !important; }
@media (pointer: coarse) { .xterm .xterm-helper-textarea { font-size: 16px !important; } }
`;

export type EngineOptions = {
  parent: HTMLElement;
  root: ShadowRoot;
  live: boolean;
  label: string;
  scrollback: number;
  fontFamily: string;
  fontSize: number;
  theme: ITheme;
  screenReader: boolean;
  onData: (data: string) => void;
  onResize: (cols: number, rows: number) => void;
  // onKey sees each key first; false keeps it from the terminal.
  onKey: (e: KeyboardEvent) => boolean;
};

export class TerminalEngine {
  #term: Terminal;
  #fit = new FitAddon();
  #size = { cols: 0, rows: 0 };
  #onResize: EngineOptions["onResize"];

  constructor(o: EngineOptions) {
    adopt(o.root, [xtermCSS, ownCSS]);
    this.#onResize = o.onResize;
    this.#term = new Terminal({
      disableStdin: !o.live,
      cursorBlink: o.live,
      cursorInactiveStyle: o.live ? "outline" : "none",
      scrollback: o.scrollback,
      fontFamily: o.fontFamily,
      fontSize: o.fontSize,
      theme: o.theme,
      // ANSI colours a program picks still read on the terminal's ground.
      minimumContrastRatio: 4.5,
      screenReaderMode: o.screenReader,
      linkHandler: { activate: (_, uri) => openLink(uri) },
    });
    this.#term.loadAddon(this.#fit);
    this.#term.loadAddon(new WebLinksAddon((_, uri) => openLink(uri)));
    this.#term.attachCustomKeyEventHandler(o.onKey);
    this.#term.open(o.parent);
    this.setLabel(o.label);
    this.#term.onData(o.onData);
    this.fit();
  }

  get cols(): number {
    return this.#term.cols;
  }
  get rows(): number {
    return this.#term.rows;
  }
  // applicationCursor is whether the program asked for the arrows' other codes.
  get applicationCursor(): boolean {
    return this.#term.modes.applicationCursorKeysMode;
  }
  // textarea is xterm's own text field, which has the focus while it is typed into.
  get textarea(): HTMLTextAreaElement | undefined {
    return this.#term.textarea;
  }

  write(data: string | Uint8Array): void {
    this.#term.write(data);
  }

  clear(): void {
    this.#term.clear();
  }

  reset(): void {
    this.#term.reset();
  }

  focus(): void {
    this.#term.focus();
  }

  scroll(how: "line-up" | "line-down" | "page-up" | "page-down" | "top" | "bottom"): void {
    const t = this.#term;
    if (how === "line-up") t.scrollLines(-1);
    else if (how === "line-down") t.scrollLines(1);
    else if (how === "page-up") t.scrollPages(-1);
    else if (how === "page-down") t.scrollPages(1);
    else if (how === "top") t.scrollToTop();
    else t.scrollToBottom();
  }

  // fit sets the columns and rows to the box, once the box has a size.
  fit(): void {
    const box = this.#term.element?.parentElement;
    if (!box || box.clientWidth === 0 || box.clientHeight === 0) return;
    try {
      this.#fit.fit();
    } catch {
      return;
    }
    const { cols, rows } = this.#term;
    if (cols !== this.#size.cols || rows !== this.#size.rows) {
      this.#size = { cols, rows };
      this.#onResize(cols, rows);
    }
  }

  setLive(live: boolean): void {
    this.#term.options.disableStdin = !live;
    this.#term.options.cursorBlink = live;
    this.#term.options.cursorInactiveStyle = live ? "outline" : "none";
  }

  setTheme(theme: ITheme): void {
    this.#term.options.theme = theme;
  }

  setFont(family: string, size: number): void {
    this.#term.options.fontFamily = family;
    this.#term.options.fontSize = size;
    this.fit();
  }

  setLabel(label: string): void {
    const field = this.#term.textarea;
    if (!field) return;
    if (label) field.setAttribute("aria-label", label);
    else field.removeAttribute("aria-label");
  }

  dispose(): void {
    this.#term.dispose();
  }
}
