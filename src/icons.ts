import { uiIcons } from "./generated/ui-icons";

// The house glyphs, drawn for this set on a 16 unit grid.
type HouseName =
  | "pass"
  | "fail"
  | "run"
  | "wait"
  | "lost"
  | "err"
  | "warn"
  | "ask"
  | "open"
  | "pause"
  | "skip"
  | "more"
  | "lock"
  | "stop"
  | "search"
  | "clear"
  | "chevron"
  | "folder"
  | "folder-open"
  | "file"
  | "file-code"
  | "file-text"
  | "file-image"
  | "file-pdf"
  | "file-archive"
  | "file-lock"
  | "file-license"
  | "symlink"
  | "submodule"
  | "database";

const c = 'stroke="currentColor"';
// A page with its corner folded, the ground of every file glyph.
const page = `<path d="M3 1.5h6l4 4v9H3z" fill="none" ${c} stroke-width="2"/><path d="M9 1.5v4h4" fill="none" ${c} stroke-width="1.6"/>`;
const folder = `<path d="M1.5 3h5L8 5h6.5v8.5h-13z" fill="none" ${c} stroke-width="2"/>`;
const shapes: Record<HouseName, string> = {
  pass: `<path d="M3 8.5l3 3 7-7" fill="none" ${c} stroke-width="2.4"/>`,
  fail: `<path d="M4 4l8 8M12 4l-8 8" ${c} stroke-width="2.4"/>`,
  run: `<circle cx="8" cy="8" r="6" fill="none" ${c} stroke-width="2"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/>`,
  wait: `<circle cx="8" cy="8" r="6" fill="none" ${c} stroke-width="2" stroke-dasharray="3 2.4"/>`,
  lost: `<path d="M9 1L3 9h4l-1 6 6-8H8z" fill="currentColor"/>`,
  err: `<path d="M8 2l7 12H1z" fill="none" ${c} stroke-width="2"/><path d="M8 6.5v3.5" ${c} stroke-width="2"/><circle cx="8" cy="12" r="1" fill="currentColor"/>`,
  // A check with a mark beside it: passed, with something to look at.
  warn: `<path d="M1.5 8.5l3 3 5-5.5" fill="none" ${c} stroke-width="2.4"/><path d="M13.5 2v6.5" ${c} stroke-width="2.2"/><circle cx="13.5" cy="12.6" r="1.3" fill="currentColor"/>`,
  ask: `<path d="M5.5 6a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V11" fill="none" ${c} stroke-width="2"/><circle cx="8" cy="13.5" r="1.2" fill="currentColor"/>`,
  open: `<circle cx="8" cy="8" r="5" fill="none" ${c} stroke-width="2.4"/>`,
  pause: `<path d="M5 3v10M11 3v10" ${c} stroke-width="2.6"/>`,
  skip: `<path d="M12 3 4 13" ${c} stroke-width="2.4"/>`,
  stop: `<rect x="4" y="4" width="8" height="8" fill="currentColor"/>`,
  more: `<circle cx="3" cy="8" r="1.6" fill="currentColor"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/><circle cx="13" cy="8" r="1.6" fill="currentColor"/>`,
  lock: `<rect x="3" y="7" width="10" height="7" fill="none" ${c} stroke-width="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" ${c} stroke-width="2"/>`,
  search: `<circle cx="6.5" cy="6.5" r="4.5" fill="none" ${c} stroke-width="2"/><path d="M10 10l4.5 4.5" ${c} stroke-width="2.4"/>`,
  clear: `<path d="M4 4l8 8M12 4l-8 8" ${c} stroke-width="2"/>`,
  // Points to the inline end of a left-to-right line; mirror it for right to left.
  chevron: `<path d="M6 3l5 5-5 5" fill="none" ${c} stroke-width="2.2"/>`,
  folder,
  "folder-open": `<path d="M1.5 13.5V3h5L8 5h5v2.5" fill="none" ${c} stroke-width="2"/><path d="M1.5 13.5 4 7.5h11l-2.5 6z" fill="none" ${c} stroke-width="2"/>`,
  file: page,
  "file-code": `${page}<path d="M6.5 8 5 10l1.5 2M9.5 8l1.5 2-1.5 2" fill="none" ${c} stroke-width="1.6"/>`,
  "file-text": `${page}<path d="M5.5 8.5h5M5.5 11.5h5" ${c} stroke-width="1.6"/>`,
  "file-image": `${page}<circle cx="6.5" cy="8" r="1.1" fill="currentColor"/><path d="M5 12.5l2-2.5 2 2 1-1 1.5 1.5" fill="none" ${c} stroke-width="1.6"/>`,
  "file-pdf": `${page}<rect x="3" y="9" width="10" height="3.5" fill="currentColor"/>`,
  "file-archive": `${page}<path d="M6 2.5v1.5M6 5.5V7" ${c} stroke-width="1.6"/><rect x="5" y="8.5" width="2" height="3" fill="none" ${c} stroke-width="1.4"/>`,
  "file-lock": `${page}<rect x="5.5" y="9.5" width="5" height="3.5" fill="currentColor"/><path d="M6.5 9.5v-1a1.5 1.5 0 0 1 3 0v1" fill="none" ${c} stroke-width="1.4"/>`,
  "file-license": `${page}<circle cx="8" cy="9" r="1.8" fill="none" ${c} stroke-width="1.6"/><path d="M7 10.8v2.4l1-.7 1 .7v-2.4" fill="none" ${c} stroke-width="1.2"/>`,
  symlink: `${page}<path d="M5.5 13v-2A2.5 2.5 0 0 1 8 8.5h3M9 6.5l2 2-2 2" fill="none" ${c} stroke-width="1.6"/>`,
  submodule: `${folder}<path d="M4 9.5h2.2M9.8 9.5H12" ${c} stroke-width="1.6"/><circle cx="8" cy="9.5" r="1.8" fill="none" ${c} stroke-width="1.6"/>`,
  database: `<ellipse cx="8" cy="4" rx="5" ry="2" fill="none" ${c} stroke-width="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" fill="none" ${c} stroke-width="2"/>`,
};

type UIName = keyof typeof uiIcons;

// Other names for an icon, drawn the same.
const aliases = {
  approval: "ask",
  node: "worker",
  cron: "schedule",
  upgrade: "release",
  store: "bucket",
  timeline: "trace",
  designer: "graph",
  disk: "budget",
  forward: "network",
  success: "pass",
  warning: "warn",
  error: "err",
} as const satisfies Record<string, HouseName | UIName>;

export type IconName = HouseName | UIName | keyof typeof aliases;

export const iconNames = [
  ...Object.keys(shapes),
  ...Object.keys(uiIcons),
  ...Object.keys(aliases),
] as IconName[];

// iconAliases maps each alias to the name it draws as.
export const iconAliases: Readonly<Record<string, IconName>> = aliases;

export const isIcon = (name: string | null): name is IconName =>
  name !== null &&
  (Object.hasOwn(shapes, name) || Object.hasOwn(uiIcons, name) || Object.hasOwn(aliases, name));

// Icons that point along the line, mirrored in right to left text.
const directional = new Set<string>([
  "chevron",
  "sign-in",
  "sign-out",
  "reply",
  "list-bullet",
  "list-task",
  "quote",
  "undo",
  "redo",
  "external-link",
  "rollout",
  "panel-left",
  "move",
]);

const drawn = (name: IconName): HouseName | UIName =>
  Object.hasOwn(aliases, name)
    ? aliases[name as keyof typeof aliases]
    : (name as HouseName | UIName);

// flips says whether an icon mirrors in right to left text.
export const flips = (name: IconName): boolean => directional.has(drawn(name));

// iconSVG draws an icon, decorative: the word beside it carries the meaning.
// The interface icons, drawn on a 24 unit grid, get strokes as heavy as the
// house glyphs' at the same size, with square ends.
export function iconSVG(name: IconName, size: number): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  const n = drawn(name);
  if (Object.hasOwn(shapes, n)) {
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.innerHTML = shapes[n as HouseName];
  } else {
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", STROKE);
    svg.setAttribute("stroke-linecap", CAP);
    svg.setAttribute("stroke-linejoin", JOIN);
    svg.innerHTML = uiIcons[n as UIName];
  }
  return svg;
}
const STROKE = "2.75";
const CAP = "square";
const JOIN = "miter";
