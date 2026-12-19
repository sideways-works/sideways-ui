import type { Drawn } from "../engines/index";
import type { Theme } from "../theme";
import { esc, label, num, wrap } from "./svg";

type Box = { x: number; y: number; w: number; h: number };

const box = (el: Element | null | undefined): Box | undefined => {
  const b = el && [...el.children].find((c) => c.localName === "Bounds");
  if (!b) return undefined;
  const v = (n: string) => Number.parseFloat(b.getAttribute(n) ?? "");
  const out = { x: v("x"), y: v("y"), w: v("width"), h: v("height") };
  return Object.values(out).every(Number.isFinite) ? out : undefined;
};

const kids = (el: Element, name: string) => [...el.children].filter((c) => c.localName === name);

// The marker each event definition draws inside its circle.
function eventMark(def: string, cx: number, cy: number, r: number, t: Theme): string {
  const s = r * 0.55;
  switch (def) {
    case "messageEventDefinition":
      return `<rect x="${num(cx - s)}" y="${num(cy - s * 0.65)}" width="${num(2 * s)}" height="${num(1.3 * s)}" fill="none" stroke="${t.fg}"/><path d="M${num(cx - s)} ${num(cy - s * 0.65)} L${num(cx)} ${num(cy + s * 0.1)} L${num(cx + s)} ${num(cy - s * 0.65)}" fill="none" stroke="${t.fg}"/>`;
    case "timerEventDefinition":
      return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(s)}" fill="none" stroke="${t.fg}"/><path d="M${num(cx)} ${num(cy - s * 0.8)} V${num(cy)} L${num(cx + s * 0.5)} ${num(cy + s * 0.3)}" fill="none" stroke="${t.fg}"/>`;
    case "signalEventDefinition":
      return `<path d="M${num(cx)} ${num(cy - s)} L${num(cx + s)} ${num(cy + s * 0.75)} H${num(cx - s)} Z" fill="none" stroke="${t.fg}"/>`;
    case "terminateEventDefinition":
      return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(s * 0.9)}" fill="${t.fg}"/>`;
    case "errorEventDefinition":
      return `<path d="M${num(cx - s)} ${num(cy + s)} L${num(cx - s * 0.4)} ${num(cy - s)} L${num(cx + s * 0.2)} ${num(cy + s * 0.2)} L${num(cx + s)} ${num(cy - s)}" fill="none" stroke="${t.fg}"/>`;
    case "conditionalEventDefinition":
      return `<rect x="${num(cx - s * 0.7)}" y="${num(cy - s)}" width="${num(1.4 * s)}" height="${num(2 * s)}" fill="none" stroke="${t.fg}"/>${[-0.5, 0, 0.5].map((d) => `<path d="M${num(cx - s * 0.45)} ${num(cy + d * s)} H${num(cx + s * 0.45)}" stroke="${t.fg}"/>`).join("")}`;
    case "escalationEventDefinition":
      return `<path d="M${num(cx - s * 0.7)} ${num(cy + s)} L${num(cx)} ${num(cy - s)} L${num(cx + s * 0.7)} ${num(cy + s)} L${num(cx)} ${num(cy + s * 0.2)} Z" fill="none" stroke="${t.fg}"/>`;
    case "linkEventDefinition":
      return `<path d="M${num(cx - s)} ${num(cy - s * 0.35)} H${num(cx + s * 0.1)} V${num(cy - s * 0.8)} L${num(cx + s)} ${num(cy)} L${num(cx + s * 0.1)} ${num(cy + s * 0.8)} V${num(cy + s * 0.35)} H${num(cx - s)} Z" fill="none" stroke="${t.fg}"/>`;
    default:
      return "";
  }
}

// The marker a gateway draws inside its diamond.
function gatewayMark(type: string, cx: number, cy: number, r: number, t: Theme): string {
  const s = r * 0.4;
  const line = (d: string) => `<path d="${d}" stroke="${t.fg}" stroke-width="3" fill="none"/>`;
  switch (type) {
    case "exclusiveGateway":
      return line(
        `M${num(cx - s)} ${num(cy - s)} L${num(cx + s)} ${num(cy + s)} M${num(cx + s)} ${num(cy - s)} L${num(cx - s)} ${num(cy + s)}`,
      );
    case "parallelGateway":
      return line(
        `M${num(cx)} ${num(cy - s * 1.2)} V${num(cy + s * 1.2)} M${num(cx - s * 1.2)} ${num(cy)} H${num(cx + s * 1.2)}`,
      );
    case "inclusiveGateway":
      return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(s)}" fill="none" stroke="${t.fg}" stroke-width="2.5"/>`;
    case "complexGateway":
      return line(
        `M${num(cx)} ${num(cy - s * 1.2)} V${num(cy + s * 1.2)} M${num(cx - s * 1.2)} ${num(cy)} H${num(cx + s * 1.2)} M${num(cx - s * 0.85)} ${num(cy - s * 0.85)} L${num(cx + s * 0.85)} ${num(cy + s * 0.85)} M${num(cx + s * 0.85)} ${num(cy - s * 0.85)} L${num(cx - s * 0.85)} ${num(cy + s * 0.85)}`,
      );
    case "eventBasedGateway":
      return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(s * 1.2)}" fill="none" stroke="${t.fg}"/><circle cx="${num(cx)}" cy="${num(cy)}" r="${num(s)}" fill="none" stroke="${t.fg}"/>`;
    default:
      return "";
  }
}

const tasks = new Set([
  "task",
  "userTask",
  "serviceTask",
  "scriptTask",
  "sendTask",
  "receiveTask",
  "manualTask",
  "businessRuleTask",
  "callActivity",
  "subProcess",
  "transaction",
  "adHocSubProcess",
]);

// A small mark in a task's corner for its type.
function taskMark(type: string, x: number, y: number, t: Theme): string {
  const a = `fill="none" stroke="${t.fg}"`;
  switch (type) {
    case "userTask":
      return `<circle cx="${x + 8}" cy="${y + 6}" r="3.5" ${a}/><path d="M${x + 1} ${y + 17} Q${x + 8} ${y + 7} ${x + 15} ${y + 17} Z" ${a}/>`;
    case "serviceTask":
      return `<circle cx="${x + 8}" cy="${y + 9}" r="6" ${a} stroke-dasharray="3 1.8" stroke-width="2.5"/><circle cx="${x + 8}" cy="${y + 9}" r="2.2" ${a}/>`;
    case "scriptTask":
      return `<path d="M${x + 3} ${y + 2} H${x + 14} M${x + 3} ${y + 7} H${x + 14} M${x + 3} ${y + 12} H${x + 14}" ${a}/>`;
    case "sendTask":
      return `<rect x="${x + 1}" y="${y + 3}" width="15" height="10" fill="${t.fg}"/><path d="M${x + 1} ${y + 3} L${x + 8.5} ${y + 9} L${x + 16} ${y + 3}" fill="none" stroke="${t.bg}"/>`;
    case "receiveTask":
      return `<rect x="${x + 1}" y="${y + 3}" width="15" height="10" ${a}/><path d="M${x + 1} ${y + 3} L${x + 8.5} ${y + 9} L${x + 16} ${y + 3}" ${a}/>`;
    case "businessRuleTask":
      return `<rect x="${x + 1}" y="${y + 2}" width="15" height="11" ${a}/><path d="M${x + 1} ${y + 6} H${x + 16} M${x + 5} ${y + 6} V${y + 13}" ${a}/>`;
    case "manualTask":
      return `<path d="M${x + 2} ${y + 8} H${x + 14} M${x + 4} ${y + 11} H${x + 14} M${x + 4} ${y + 14} H${x + 12}" ${a}/>`;
    default:
      return "";
  }
}

// draw draws a BPMN 2.0 file from its diagram interchange: every shape's
// bounds and every edge's waypoints are in the file, so nothing is laid
// out here. Names are written as text; nothing in the file is markup.
export async function draw(source: string, t: Theme): Promise<Drawn> {
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("the BPMN file is not well-formed XML");
  const byId = new Map<string, Element>();
  for (const el of doc.getElementsByTagName("*")) {
    const id = el.getAttribute("id");
    if (id && !byId.has(id)) byId.set(id, el);
  }
  const plane = [...doc.getElementsByTagName("*")].find((e) => e.localName === "BPMNPlane");
  if (!plane) throw new Error("the BPMN file has no diagram");
  const size = 12;
  const back: string[] = [];
  const shapes: string[] = [];
  const edges: string[] = [];
  const labels: string[] = [];
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  const stroke = `stroke="${t.fg}"`;
  const nameOf = (el: Element | undefined) => (el?.getAttribute("name") ?? "").trim();

  for (const di of [...plane.getElementsByTagName("*")]) {
    const el = byId.get(di.getAttribute("bpmnElement") ?? "");
    const type = el?.localName ?? "";
    const name = nameOf(el);
    const own = box(kids(di, "BPMNLabel")[0]);
    if (di.localName === "BPMNShape") {
      const b = box(di);
      if (!b) continue;
      grow(b.x, b.y);
      grow(b.x + b.w, b.y + b.h);
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      if (type === "participant" || type === "lane") {
        const across = di.getAttribute("isHorizontal") !== "false";
        back.push(
          `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" fill="none" ${stroke} stroke-width="1.5"/>`,
        );
        if (type === "participant" && across)
          back.push(`<path d="M${num(b.x + 30)} ${num(b.y)} V${num(b.y + b.h)}" ${stroke}/>`);
        if (name) {
          const lx = b.x + (type === "participant" ? 15 : 15);
          labels.push(
            `<g transform="rotate(-90 ${num(lx)} ${num(cy)})">${label(wrap(name, b.h - 10, size), lx, cy, size, t.fg)}</g>`,
          );
        }
      } else if (type === "group") {
        back.push(
          `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" rx="10" fill="none" ${stroke} stroke-dasharray="8 3 1 3"/>`,
        );
        const cat = name || nameOf(byId.get(el?.getAttribute("categoryValueRef") ?? ""));
        if (cat) labels.push(label(wrap(cat, b.w, size), cx, b.y + 12, size, t.fg));
      } else if (tasks.has(type)) {
        const thick = type === "callActivity" ? 4 : 1.5;
        shapes.push(
          `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" rx="10" fill="${t.panel}" ${stroke} stroke-width="${thick}"/>`,
        );
        if (type === "transaction")
          shapes.push(
            `<rect x="${num(b.x + 3)}" y="${num(b.y + 3)}" width="${num(b.w - 6)}" height="${num(b.h - 6)}" rx="8" fill="none" ${stroke}/>`,
          );
        shapes.push(taskMark(type, b.x + 5, b.y + 5, t));
        const collapsed =
          /subProcess|transaction|callActivity/i.test(type) &&
          di.getAttribute("isExpanded") !== "true";
        if (collapsed)
          shapes.push(
            `<rect x="${num(cx - 7)}" y="${num(b.y + b.h - 16)}" width="14" height="14" fill="none" ${stroke}/><path d="M${num(cx - 4)} ${num(b.y + b.h - 9)} H${num(cx + 4)} M${num(cx)} ${num(b.y + b.h - 13)} V${num(b.y + b.h - 5)}" ${stroke}/>`,
          );
        if (name) {
          const top = /subProcess|transaction/i.test(type) && !collapsed;
          labels.push(label(wrap(name, b.w - 10, size), cx, top ? b.y + 14 : cy, size, t.fg));
        }
      } else if (/Event$/.test(type)) {
        const r = Math.min(b.w, b.h) / 2;
        const width = type === "endEvent" ? 4 : type === "startEvent" ? 2 : 1.5;
        const dash =
          el?.getAttribute("cancelActivity") === "false" ||
          el?.getAttribute("isInterrupting") === "false"
            ? ' stroke-dasharray="5 3"'
            : "";
        shapes.push(
          `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="${t.panel}" ${stroke} stroke-width="${width}"${dash}/>`,
        );
        if (/^(intermediate|boundary)/.test(type))
          shapes.push(
            `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r - 3)}" fill="none" ${stroke}${dash}/>`,
          );
        const def = el
          ? [...el.children].find((c) => c.localName.endsWith("EventDefinition"))?.localName
          : undefined;
        if (def) shapes.push(eventMark(def, cx, cy, r, t));
        if (name)
          labels.push(
            own
              ? label(
                  wrap(name, own.w + 20, size),
                  own.x + own.w / 2,
                  own.y + own.h / 2,
                  size,
                  t.fg,
                )
              : label(wrap(name, 100, size), cx, b.y + b.h + 14, size, t.fg),
          );
      } else if (/Gateway$/.test(type)) {
        const r = Math.min(b.w, b.h) / 2;
        shapes.push(
          `<path d="M${num(cx)} ${num(cy - r)} L${num(cx + r)} ${num(cy)} L${num(cx)} ${num(cy + r)} L${num(cx - r)} ${num(cy)} Z" fill="${t.panel}" ${stroke} stroke-width="1.5"/>`,
        );
        shapes.push(gatewayMark(type, cx, cy, r, t));
        if (name)
          labels.push(
            own
              ? label(
                  wrap(name, own.w + 20, size),
                  own.x + own.w / 2,
                  own.y + own.h / 2,
                  size,
                  t.fg,
                )
              : label(wrap(name, 100, size), cx, b.y - 12, size, t.fg),
          );
      } else if (type === "dataObjectReference" || type === "dataObject") {
        const f = Math.min(10, b.w / 3);
        shapes.push(
          `<path d="M${num(b.x)} ${num(b.y)} H${num(b.x + b.w - f)} L${num(b.x + b.w)} ${num(b.y + f)} V${num(b.y + b.h)} H${num(b.x)} Z M${num(b.x + b.w - f)} ${num(b.y)} V${num(b.y + f)} H${num(b.x + b.w)}" fill="${t.panel}" ${stroke}/>`,
        );
        if (name) labels.push(label(wrap(name, 100, size), cx, b.y + b.h + 14, size, t.fg));
      } else if (type === "dataStoreReference") {
        const e = b.h / 8;
        shapes.push(
          `<path d="M${num(b.x)} ${num(b.y + e)} A${num(b.w / 2)} ${num(e)} 0 0 1 ${num(b.x + b.w)} ${num(b.y + e)} V${num(b.y + b.h - e)} A${num(b.w / 2)} ${num(e)} 0 0 1 ${num(b.x)} ${num(b.y + b.h - e)} Z" fill="${t.panel}" ${stroke}/><path d="M${num(b.x)} ${num(b.y + e)} A${num(b.w / 2)} ${num(e)} 0 0 0 ${num(b.x + b.w)} ${num(b.y + e)}" fill="none" ${stroke}/>`,
        );
        if (name) labels.push(label(wrap(name, 100, size), cx, b.y + b.h + 14, size, t.fg));
      } else if (type === "textAnnotation") {
        const text = (el ? kids(el, "text")[0]?.textContent : "")?.trim() ?? "";
        shapes.push(
          `<path d="M${num(b.x + 10)} ${num(b.y)} H${num(b.x)} V${num(b.y + b.h)} H${num(b.x + 10)}" fill="none" ${stroke}/>`,
        );
        if (text) {
          const lines = wrap(text, b.w - 10, size);
          labels.push(
            `<text font-size="${size}" fill="${t.fg}">${lines.map((l, i) => `<tspan x="${num(b.x + 6)}" y="${num(b.y + 16 + i * size * 1.2)}">${esc(l)}</tspan>`).join("")}</text>`,
          );
        }
      } else {
        shapes.push(
          `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" fill="none" ${stroke}/>`,
        );
      }
    } else if (di.localName === "BPMNEdge") {
      const pts = kids(di, "waypoint")
        .map((w) => [
          Number.parseFloat(w.getAttribute("x") ?? ""),
          Number.parseFloat(w.getAttribute("y") ?? ""),
        ])
        .filter((p): p is [number, number] => p.every(Number.isFinite));
      if (pts.length < 2) continue;
      for (const [x, y] of pts) grow(x, y);
      const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${num(x)} ${num(y)}`).join(" ");
      if (type === "messageFlow") {
        const [x0, y0] = pts[0] ?? [0, 0];
        edges.push(
          `<path d="${d}" fill="none" ${stroke} stroke-dasharray="8 5" marker-end="url(#open)"/><circle cx="${num(x0)}" cy="${num(y0)}" r="4" fill="${t.panel}" ${stroke}/>`,
        );
      } else if (type === "association") {
        const arrow =
          el?.getAttribute("associationDirection") === "One" ? ' marker-end="url(#open)"' : "";
        edges.push(`<path d="${d}" fill="none" ${stroke} stroke-dasharray="2 4"${arrow}/>`);
      } else if (/DataInputAssociation|DataOutputAssociation/i.test(type)) {
        edges.push(
          `<path d="${d}" fill="none" ${stroke} stroke-dasharray="2 4" marker-end="url(#open)"/>`,
        );
      } else {
        const def =
          el &&
          byId.get(el.getAttribute("sourceRef") ?? "")?.getAttribute("default") ===
            el.getAttribute("id");
        const [x0, y0] = pts[0] ?? [0, 0];
        const [x1, y1] = pts[1] ?? [0, 0];
        const len = Math.hypot(x1 - x0, y1 - y0) || 1;
        const mark = def
          ? `<path d="M${num(x0 + ((x1 - x0) / len) * 8 - ((y1 - y0) / len) * 5)} ${num(y0 + ((y1 - y0) / len) * 8 + ((x1 - x0) / len) * 5)} l${num(((x1 - x0) / len) * 6 + ((y1 - y0) / len) * 10)} ${num(((y1 - y0) / len) * 6 - ((x1 - x0) / len) * 10)}" ${stroke}/>`
          : "";
        edges.push(
          `<path d="${d}" fill="none" ${stroke} stroke-width="1.5" marker-end="url(#solid)"/>${mark}`,
        );
      }
      if (name) {
        const mid = pts[Math.floor((pts.length - 1) / 2)] ?? [0, 0];
        const next = pts[Math.floor((pts.length - 1) / 2) + 1] ?? mid;
        const at = own
          ? [own.x + own.w / 2, own.y + own.h / 2]
          : [(mid[0] + next[0]) / 2, (mid[1] + next[1]) / 2 - 10];
        labels.push(label(wrap(name, 120, size), at[0] ?? 0, at[1] ?? 0, size, t.fg));
      }
    }
  }
  if (!Number.isFinite(minX)) throw new Error("the BPMN diagram is empty");
  const pad = 20;
  const vx = minX - pad;
  const vy = minY - pad;
  const vw = maxX - minX + 2 * pad;
  const vh = maxY - minY + 2 * pad;
  const defs = `<defs><marker id="solid" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="${t.fg}"/></marker><marker id="open" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 L10 5 L0 10" fill="none" stroke="${t.fg}"/></marker></defs>`;
  const process = [...doc.getElementsByTagName("*")].find(
    (e) => e.localName === "process" && e.getAttribute("name"),
  );
  const title =
    nameOf(process) ||
    nameOf([...doc.getElementsByTagName("*")].find((e) => e.localName === "participant")) ||
    undefined;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(vx)} ${num(vy)} ${num(vw)} ${num(vh)}" width="${num(vw)}" height="${num(vh)}" font-family="${esc(t.font)}">${defs}${back.join("")}${edges.join("")}${shapes.join("")}${labels.join("")}</svg>`;
  return { svg, title };
}
