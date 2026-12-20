// Writes src/generated/ui-icons.ts: the interface icons piperun-icon draws
// beside the house glyphs, from Lucide, under the names the elements use.
// Run it again to move to a newer Lucide:
//   node tools/ui-icons.ts && npx biome format --write src/generated
import { writeFileSync } from "node:fs";

const lucide = "1.94.0";

// Each name and the Lucide icon it is drawn from. A name stays when its
// drawing changes; filled ones are drawn solid.
const icons: Record<string, string | { from: string; filled: true }> = {
  // places
  home: "house",
  repo: "book-marked",
  "repo-plus": "book-plus",
  code: "code",
  "pull-request": "git-pull-request",
  "pull-request-draft": "git-pull-request-draft",
  "pull-request-merged": "git-merge",
  "pull-request-closed": "git-pull-request-closed",
  "issue-open": "circle-dot",
  "issue-closed": "circle-check",
  project: "folder-kanban",
  board: "square-kanban",
  roadmap: "map",
  cycle: "iteration-ccw",
  milestone: "milestone",
  inbox: "inbox",
  bell: "bell",
  discover: "compass",
  gist: "file-code-corner",
  workspace: "app-window",
  agent: "bot",
  // git
  branch: "git-branch",
  tag: "tag",
  commit: "git-commit-horizontal",
  compare: "git-compare",
  history: "history",
  blame: "file-user",
  merge: "git-merge",
  fork: "git-fork",
  clone: "folder-down",
  // people and access
  people: "users",
  team: "users-round",
  user: "user",
  org: "building-2",
  tenant: "building",
  key: "key-round",
  token: "key-square",
  secret: "lock-keyhole",
  shield: "shield",
  unlock: "lock-open",
  "sign-in": "log-in",
  "sign-out": "log-out",
  settings: "settings",
  sliders: "sliders-horizontal",
  // actions
  star: "star",
  "star-filled": { from: "star", filled: true },
  heart: "heart",
  "heart-filled": { from: "heart", filled: true },
  eye: "eye",
  plus: "plus",
  edit: "pencil",
  trash: "trash-2",
  copy: "copy",
  download: "download",
  upload: "upload",
  "external-link": "external-link",
  link: "link",
  refresh: "refresh-cw",
  filter: "funnel",
  sort: "arrow-up-down",
  menu: "menu",
  "panel-left": "panel-left",
  "more-vertical": "ellipsis-vertical",
  check: "check",
  x: "x",
  comment: "message-square",
  review: "scan-eye",
  approve: "badge-check",
  "request-changes": "file-diff",
  reply: "reply",
  resolve: "check-check",
  pin: "pin",
  archive: "archive",
  "folder-plus": "folder-plus",
  move: "folder-input",
  wrap: "wrap-text",
  // work
  play: "play",
  worker: "server-cog",
  pipeline: "workflow",
  build: "hammer",
  wrench: "wrench",
  job: "briefcase",
  step: "footprints",
  trigger: "zap",
  schedule: "calendar-clock",
  queue: "list-ordered",
  plan: "clipboard-list",
  retry: "rotate-ccw",
  rerun: "repeat",
  cancel: "ban",
  drain: "arrow-down-to-line",
  release: "circle-arrow-up",
  rollout: "chevrons-right",
  rocket: "rocket",
  webhook: "webhook",
  // isolation and data
  sandbox: "box",
  cache: "database-zap",
  bucket: "cylinder",
  artifact: "package-2",
  package: "package",
  service: "container",
  plugin: "plug",
  extension: "puzzle",
  // operations and observation
  terminal: "square-terminal",
  server: "server",
  cpu: "cpu",
  chart: "chart-line",
  metrics: "activity",
  logs: "logs",
  trace: "chart-gantt",
  "test-report": "list-checks",
  flaky: "dices",
  budget: "gauge",
  graph: "waypoints",
  network: "network",
  busy: "hourglass",
  // reference and preferences
  book: "book-open",
  calendar: "calendar",
  clock: "clock",
  globe: "globe",
  languages: "languages",
  sun: "sun",
  moon: "moon",
  monitor: "monitor",
  help: "circle-help",
  info: "info",
  scale: "scale",
  // writing
  bold: "bold",
  italic: "italic",
  strikethrough: "strikethrough",
  heading: "heading",
  "list-bullet": "list",
  "list-ordered": "list-ordered",
  "list-task": "list-todo",
  quote: "text-quote",
  "code-block": "square-code",
  image: "image",
  table: "table",
  math: "sigma",
  undo: "undo-2",
  redo: "redo-2",
  source: "file-code",
};

const attrs: Record<string, string[]> = {
  path: ["d"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
  polyline: ["points"],
  polygon: ["points"],
};
const value = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/;

// shapes keeps an icon's drawing alone: its shapes and their geometry,
// nothing else from the file.
function shapes(svg: string, url: string, filled: boolean): string {
  const out: string[] = [];
  for (const m of svg.matchAll(/<(\w+)\b([^>]*?)\/?>/g)) {
    const [, tag = "", rest = ""] = m;
    if (tag === "svg") continue;
    const keep = attrs[tag];
    if (!keep) throw new Error(`${url}: unexpected <${tag}>`);
    const kept = keep.flatMap((a) => {
      const v = new RegExp(`\\s${a}="([^"]*)"`).exec(rest)?.[1];
      if (v === undefined) return [];
      if (!value.test(v)) throw new Error(`${url}: odd ${a}="${v}"`);
      return [`${a}="${v}"`];
    });
    if (filled) kept.push('fill="currentColor"');
    out.push(`<${tag} ${kept.join(" ")}/>`);
  }
  if (out.length === 0) throw new Error(`${url}: nothing drawn`);
  return out.join("");
}

const lines: string[] = [];
for (const [name, spec] of Object.entries(icons)) {
  const from = typeof spec === "string" ? spec : spec.from;
  const url = `https://cdn.jsdelivr.net/npm/lucide-static@${lucide}/icons/${from}.svg`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const svg = (await r.text()).replace(/<!--[\s\S]*?-->/g, "");
  lines.push(
    `  ${JSON.stringify(name)}: ${JSON.stringify(shapes(svg, url, typeof spec !== "string"))},`,
  );
}

writeFileSync(
  new URL("../src/generated/ui-icons.ts", import.meta.url),
  `// Generated by tools/ui-icons.ts from Lucide ${lucide} (ISC; some icons MIT, from Feather). Don't edit by hand.

// The shapes of each interface icon, drawn on a 24 unit grid.
export const uiIcons = {
${lines.join("\n")}
} as const;
`,
);
console.log(`${lines.length} icons`);
