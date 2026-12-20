// Every element on one page, from the source, in each theme, direction and
// text size: npm run showcase.
import "./fonts";
import "../../src/index";
import { languageColors } from "../../src/generated/languages";
import { iconAliases, iconNames } from "../../src/index";

const switches = document.querySelector<HTMLFormElement>(".switches");
const root = document.documentElement;
switches?.addEventListener("change", () => {
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
  root.style.fontSize = `${view.get("text")}%`;
});

// indeterminate is a property only: no attribute sets it.
for (const box of document.querySelectorAll<HTMLInputElement>("[data-indeterminate]")) {
  box.indeterminate = true;
}

const log = document.querySelector("#search-log");
const form = document.querySelector<HTMLFormElement>("#search-form");
for (const type of ["input", "change"]) {
  form?.addEventListener(type, (e) => {
    const el = e.target as HTMLElement & { name: string; value: string };
    if (log) log.textContent = `${type} ${el.name || "(no name)"} = "${el.value}"`;
  });
}
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (log) log.textContent = `submit ${new URLSearchParams(new FormData(form) as never)}`;
});

// A click makes a button busy for two seconds, as a slow save would.
document.querySelector("#busy")?.addEventListener("click", (e) => {
  const button = (e.target as Element).closest("piperun-button");
  if (!button || button.busy) return;
  button.busy = true;
  setTimeout(() => {
    button.busy = false;
  }, 2000);
});

type Entry = { name: string; kind?: "dir" | "symlink" | "submodule"; children?: Entry[] };
const tree: Entry[] = [
  {
    name: "cmd",
    kind: "dir",
    children: [{ name: "main.go" }, { name: "serve.go" }],
  },
  {
    name: "web",
    kind: "dir",
    children: [
      { name: "src", kind: "dir", children: [{ name: "App.tsx" }, { name: "styles.css" }] },
      { name: "package.json" },
      { name: "package-lock.json" },
    ],
  },
  { name: "vendor/theme", kind: "submodule" },
  { name: "latest", kind: "symlink" },
  { name: "Dockerfile" },
  { name: "go.mod" },
  { name: "README.md" },
  { name: "LICENSE" },
];

// File names keep their own direction inside a right-to-left line.
const bdi = (text: string) => Object.assign(document.createElement("bdi"), { textContent: text });

const icon = (e: Entry, open = false) => {
  const el = document.createElement("piperun-file-icon");
  el.name = e.name;
  if (e.kind) el.type = e.kind;
  el.open = open;
  return el;
};

function draw(e: Entry): HTMLElement {
  if (e.kind !== "dir") {
    const row = document.createElement("div");
    row.className = "entry";
    row.append(icon(e), bdi(e.name));
    return row;
  }
  const d = document.createElement("piperun-disclosure");
  const summary = document.createElement("span");
  summary.slot = "summary";
  const folder = icon(e);
  summary.append(folder, bdi(e.name));
  d.append(summary, ...(e.children ?? []).map(draw));
  d.addEventListener("toggle", (t) => {
    folder.open = d.open;
    const out = document.querySelector("#toggle-log");
    if (out) out.textContent = `${e.name} ${(t as ToggleEvent).newState}`;
  });
  return d;
}
document.querySelector("#tree")?.append(...tree.map(draw));

const files = [
  "Dockerfile",
  "Makefile",
  "go.mod",
  "package.json",
  "README",
  "LICENSE",
  ".gitignore",
  "main.go",
  "app.ts",
  "App.tsx",
  "index.js",
  "tool.py",
  "lib.rs",
  "Main.java",
  "Main.kt",
  "app.rb",
  "index.php",
  "main.c",
  "main.cpp",
  "Program.cs",
  "App.swift",
  "build.sh",
  "schema.sql",
  "index.html",
  "site.css",
  "theme.scss",
  "notes.md",
  "data.json",
  "ci.yaml",
  "Cargo.toml",
  "paper.tex",
  "analysis.ipynb",
  "api.proto",
  "logo.svg",
  "photo.jpg",
  "manual.pdf",
  "release.tar.gz",
  "yarn.lock",
  "BUILD.bazel",
  "defs.bzl",
  ".bazelrc",
  ".dockerignore",
  ".npmrc",
  ".tool-versions",
  "mise.toml",
  ".nvmrc",
  ".python-version",
  "rust-toolchain.toml",
  ".editorconfig",
  ".gitkeep",
  "notes",
];
document.querySelector("#file-icons")?.append(
  ...files.map((name) => {
    const li = document.createElement("li");
    li.append(icon({ name }), bdi(name));
    return li;
  }),
);

const shares: [string, number][] = [
  ["Go", 48],
  ["TypeScript", 31],
  ["CSS", 9],
  ["Shell", 7],
  ["Dockerfile", 5],
];
document.querySelector("#langbar")?.append(
  ...shares.map(([language, share]) => {
    const part = document.createElement("span");
    part.style.flex = String(share);
    part.style.background = languageColors[language] ?? "var(--muted)";
    part.title = `${language} ${share}%`;
    return part;
  }),
);

document.querySelector("#icons")?.append(
  ...iconNames.map((name) => {
    const li = document.createElement("li");
    const el = document.createElement("piperun-icon");
    el.name = name;
    el.size = 20;
    const alias = iconAliases[name];
    li.append(el, alias ? `${name} (${alias})` : name);
    return li;
  }),
);

// The dialogs' buttons open them.
for (const b of document.querySelectorAll<HTMLElement>("[data-open]")) {
  b.addEventListener("click", () => {
    const d = document.getElementById(b.dataset.open ?? "") as { show?: () => void } | null;
    d?.show?.();
  });
}

// The code's value is a property, so it stays out of the markup.
const qr = document.querySelector("#qr-code") as { value: string } | null;
if (qr) qr.value = "otpauth://totp/Example:mara@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example";
