import { Base, reflect } from "./base";
import { type IconName, iconSVG } from "./icons";

const css = `
:host { display: block; flex-shrink: 0; width: fit-content; line-height: 0; color: var(--muted); }
:host([type="dir"]) { color: var(--accent, var(--muted)); }
svg { color: light-dark(var(--light), var(--dark)); }
`;

// What a brand glyph is drawn from; the paths load with the first glyph shown.
type Glyphs = typeof import("./generated/file-glyphs");
let loading: Promise<Glyphs> | null = null;
const glyphs = () => {
  loading ??= import("./generated/file-glyphs");
  return loading;
};

export type FileKind = "file" | "dir" | "symlink" | "submodule";

// FileIcon is what fileIcon picks for an entry: a brand glyph or one of the
// house icons, and the linguist language the file is in, when it has one.
export type FileIcon = { glyph: string; house: boolean; language?: string };

type Pick = readonly [glyph: string, language?: string];

const locks: Pick = ["file-lock"];
const starlark: Pick = ["bazel", "Starlark"];
// Files that pin the versions of the tools a project builds with.
const pins: Pick = ["wrench"];
// A tool's settings with no language of their own.
const settings: Pick = ["file-code"];

// Whole file names, lower case, before any extension is looked at.
const names: Record<string, Pick> = {
  dockerfile: ["docker", "Dockerfile"],
  containerfile: ["docker", "Dockerfile"],
  makefile: ["make", "Makefile"],
  gnumakefile: ["make", "Makefile"],
  "go.mod": ["go", "Go Module"],
  "go.work": ["go", "Go Workspace"],
  "package.json": ["npm", "JSON"],
  ".gitignore": ["git", "Ignore List"],
  ".gitattributes": ["git", "Git Attributes"],
  ".gitmodules": ["git", "Git Config"],
  ".dockerignore": ["docker", "Ignore List"],
  ".npmrc": ["npm", "NPM Config"],
  "build.bazel": starlark,
  "workspace.bazel": starlark,
  "workspace.bzlmod": starlark,
  "module.bazel": starlark,
  ".bazelrc": ["bazel"],
  ".bazelversion": ["bazel"],
  ".bazelignore": ["bazel", "Ignore List"],
  "module.bazel.lock": locks,
  "go.sum": locks,
  "package-lock.json": locks,
  "npm-shrinkwrap.json": locks,
  "pnpm-lock.yaml": locks,
  "yarn.lock": locks,
  "bun.lockb": locks,
  "cargo.lock": locks,
  "gemfile.lock": locks,
  "composer.lock": locks,
  "poetry.lock": locks,
  "flake.lock": locks,
  ".tool-versions": pins,
  "mise.toml": pins,
  ".mise.toml": pins,
  ".nvmrc": pins,
  ".node-version": pins,
  ".python-version": pins,
  ".ruby-version": pins,
  ".go-version": pins,
  ".java-version": pins,
  ".terraform-version": pins,
  "rust-toolchain": pins,
  "rust-toolchain.toml": pins,
  ".editorconfig": settings,
  ".prettierrc": settings,
  ".browserslistrc": settings,
  ".gitkeep": settings,
};

// Whole file names that count only as written: Bazel's BUILD and
// WORKSPACE, where a script called build is no Starlark.
const exact: Record<string, Pick> = { BUILD: starlark, WORKSPACE: starlark };

// File names a project gives its documents, with any extension.
const stems: [RegExp, Pick][] = [
  [/^readme(\..*)?$/, ["file-text"]],
  [/^(licen[cs]e|copying)([.-].*)?$/, ["file-license"]],
  [/^(docker|container)file\..+$|\.dockerfile$/, ["docker", "Dockerfile"]],
];

const extensions: Record<string, Pick> = {};
const add = (pick: Pick, ...exts: string[]) => {
  for (const e of exts) extensions[e] = pick;
};
add(["go", "Go"], "go");
add(["typescript", "TypeScript"], "ts", "mts", "cts");
add(["typescript", "TSX"], "tsx");
add(["javascript", "JavaScript"], "js", "mjs", "cjs", "jsx");
add(["python", "Python"], "py", "pyi");
add(["rust", "Rust"], "rs");
add(["java", "Java"], "java");
add(["kotlin", "Kotlin"], "kt", "kts");
add(["ruby", "Ruby"], "rb");
add(["php", "PHP"], "php");
add(["c", "C"], "c", "h");
add(["cpp", "C++"], "cpp", "cc", "cxx", "hpp", "hh", "hxx");
add(["csharp", "C#"], "cs");
add(["swift", "Swift"], "swift");
add(["shell", "Shell"], "sh", "bash", "zsh");
add(["database", "SQL"], "sql");
add(["html", "HTML"], "html", "htm");
add(["css", "CSS"], "css");
add(["scss", "SCSS"], "scss");
add(["scss", "Sass"], "sass");
add(["markdown", "Markdown"], "md", "markdown");
add(["json", "JSON"], "json");
add(["json", "JSON with Comments"], "jsonc");
add(["yaml", "YAML"], "yaml", "yml");
add(["toml", "TOML"], "toml");
add(["tex", "TeX"], "tex");
add(["jupyter", "Jupyter Notebook"], "ipynb");
add(["file-code", "Protocol Buffer"], "proto");
add(starlark, "bzl", "bazel", "star");
add(["svg", "SVG"], "svg");
add(
  ["file-image"],
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "bmp",
  "ico",
  "tif",
  "tiff",
  "heic",
);
add(["file-pdf"], "pdf");
add(["file-archive"], "zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar", "zst", "jar");
add(locks, "lock");

const house = new Set<string>([
  "file",
  "file-code",
  "file-text",
  "file-image",
  "file-pdf",
  "file-archive",
  "file-lock",
  "file-license",
  "database",
  "wrench",
]);

// fileIcon picks the icon for an entry of a file tree from its name (or
// path): folders, symlinks and submodules by kind, files by their whole
// name first, then by extension, else the plain file icon.
export function fileIcon(name: string, kind: FileKind = "file", open = false): FileIcon {
  if (kind === "dir") return { glyph: open ? "folder-open" : "folder", house: true };
  if (kind === "symlink" || kind === "submodule") return { glyph: kind, house: true };
  const given = name.split(/[/\\]/).pop() ?? "";
  const base = given.toLowerCase();
  const dot = base.lastIndexOf(".");
  const pick =
    exact[given] ??
    names[base] ??
    stems.find(([re]) => re.test(base))?.[1] ??
    (dot > 0 ? extensions[base.slice(dot + 1)] : undefined) ??
    (["file"] as const);
  const [glyph, language] = pick;
  return { glyph, house: house.has(glyph), ...(language ? { language } : {}) };
}

// <piperun-file-icon name="src/main.go" size="16">: the icon of a file
// tree's entry, in its language's colour. type="dir" (with open),
// "symlink" or "submodule" draws those instead of a file. Decorative,
// like piperun-icon: the name beside it carries the meaning.
export class PiperunFileIcon extends Base {
  static observedAttributes = ["name", "type", "open", "size"];
  #drawn = 0;

  constructor() {
    super(css);
  }

  get name(): string {
    return this.getAttribute("name") ?? "";
  }
  set name(v: string) {
    reflect(this, "name", v);
  }

  get type(): FileKind {
    const t = this.getAttribute("type");
    return t === "dir" || t === "symlink" || t === "submodule" ? t : "file";
  }
  set type(v: FileKind) {
    reflect(this, "type", v);
  }

  get open(): boolean {
    return this.hasAttribute("open");
  }
  set open(v: boolean) {
    this.toggleAttribute("open", !!v);
  }

  get size(): number {
    return this.num("size", 16);
  }
  set size(v: number) {
    reflect(this, "size", v);
  }

  // icon is what the element draws.
  get icon(): FileIcon {
    return fileIcon(this.name, this.type, this.open);
  }

  protected render(): void {
    const icon = this.icon;
    const size = this.size;
    const drawn = ++this.#drawn;
    if (icon.house && !icon.language) {
      this.root.replaceChildren(iconSVG(icon.glyph as IconName, size));
      return;
    }
    void glyphs().then(({ glyphs, tones }) => {
      if (drawn !== this.#drawn) return;
      const g = glyphs[icon.glyph];
      const svg = g ? brandSVG(g.box, g.d, size) : iconSVG(icon.glyph as IconName, size);
      const colour = g ? [g.light, g.dark] : icon.language ? tones[icon.language] : undefined;
      if (colour) svg.setAttribute("style", `--light: ${colour[0]}; --dark: ${colour[1]}`);
      this.root.replaceChildren(svg);
    });
  }
}

function brandSVG(box: string, d: string, size: number): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  // A margin as wide as the house icons' strokes leave, so both sit the same size.
  const [x = 0, y = 0, w = 24, h = 24] = box.split(/\s+/).map(Number);
  const m = Math.max(w, h) / 16;
  svg.setAttribute("viewBox", [x - m, y - m, w + 2 * m, h + 2 * m].join(" "));
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", d);
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  return svg;
}
