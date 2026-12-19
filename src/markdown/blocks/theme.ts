// The colours and faces a drawn block takes from the page's tokens, read
// where the document is shown, so a diagram matches its theme.
export type Theme = {
  dark: boolean;
  fg: string;
  bg: string;
  panel: string;
  line: string;
  muted: string;
  sel: string;
  accent: string;
  // palette is the series colours, in order, for charts and maps.
  palette: string[];
  font: string;
  mono: string;
};

const light: Theme = {
  dark: false,
  fg: "#15110d",
  bg: "#fff4e2",
  panel: "#fffaf1",
  line: "#e6d8c2",
  muted: "#5c5248",
  sel: "#f3e6cf",
  accent: "#6a48d7",
  palette: ["#6a48d7", "#5bb8f0", "#8fd400", "#ff5fa2", "#ffb000", "#ff7a1a", "#a98bf5"],
  font: "sans-serif",
  mono: "monospace",
};

// themeOf reads the tokens at el; a token the page doesn't set keeps the
// light theme's value.
export function themeOf(el: Element, dark: boolean): Theme {
  const s = getComputedStyle(el);
  const v = (name: string, or: string) => s.getPropertyValue(name).trim() || or;
  return {
    dark,
    fg: v("--fg", light.fg),
    bg: v("--bg", light.bg),
    panel: v("--panel", light.panel),
    line: v("--line", light.line),
    muted: v("--muted", light.muted),
    sel: v("--sel", light.sel),
    accent: v("--accent", light.accent),
    palette: ["--accent", "--ask", "--pass", "--fail", "--warn", "--err", "--grape"].map((n, i) =>
      v(n, light.palette[i] ?? light.fg),
    ),
    font: s.fontFamily || v("--type-sans", light.font),
    mono: v("--type-mono", light.mono),
  };
}

export const defaultTheme = light;
