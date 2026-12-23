// What the terminal's own keys send, and the links it opens: kept apart from
// xterm.js, so the element can use them before the terminal has loaded.

// TerminalKey is a key on the row a phone's keyboard lacks.
export type TerminalKey = "escape" | "tab" | "control" | "up" | "down" | "left" | "right";

// TerminalLabels are the terminal's own words, in the page's language: the
// keys' names on the row a phone's keyboard lacks, and the row's name.
export type TerminalLabels = Record<TerminalKey, string> & { keys: string };

export const terminalLabels: TerminalLabels = {
  keys: "Keys",
  escape: "Esc",
  tab: "Tab",
  control: "Ctrl",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
};

const arrows = { up: "A", down: "B", right: "C", left: "D" } as const;

// keyData is what a key sends: the arrows as a program asked for them
// (application mode sends ESC O, the usual mode ESC [).
export function keyData(key: Exclude<TerminalKey, "control">, applicationCursor = false): string {
  if (key === "escape") return "\x1b";
  if (key === "tab") return "\t";
  return `\x1b${applicationCursor ? "O" : "["}${arrows[key]}`;
}

// withControl is a typed key with Control held: a letter or one of @ [ \ ] ^ _
// becomes its control code (Ctrl and c is 0x03), a space NUL, ? DEL; other
// text goes as it is.
export function withControl(data: string): string {
  if (data.length !== 1) return data;
  if (data === " ") return "\x00";
  if (data === "?") return "\x7f";
  const code = data.toUpperCase().charCodeAt(0);
  return code >= 0x40 && code <= 0x5f ? String.fromCharCode(code & 0x1f) : data;
}

// linkOf is a link the output holds as a URL to open, if it is http or https.
export function linkOf(uri: string): URL | null {
  try {
    const url = new URL(uri);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

// openLink opens an http or https link in a new tab, without a way back to this page.
export function openLink(uri: string): void {
  const url = linkOf(uri);
  if (url) window.open(url.href, "_blank", "noopener,noreferrer");
}
