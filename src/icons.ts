export type IconName =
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
  | "stop";

const c = 'stroke="currentColor"';
const shapes: Record<IconName, string> = {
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
};

export const iconNames = Object.keys(shapes) as IconName[];

export const isIcon = (name: string | null): name is IconName =>
  name !== null && Object.hasOwn(shapes, name);

// iconSVG draws an icon, decorative: the word beside it carries the meaning.
export function iconSVG(name: IconName, size: number): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = shapes[name];
  return svg;
}
