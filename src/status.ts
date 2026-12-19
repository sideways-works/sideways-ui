import statusRaw from "../status.css?raw";
import { Base, h, reflect } from "./base";
import { iconSVG } from "./icons";
import { look } from "./looks";

// The host looks alone: the page's control looks don't belong in the chip.
const statusCSS = statusRaw.replace('@import "./controls.css";', "");

// A page's resets win over :host for padding, so the chip's room is inside.
const css = `
:host {
  display: inline-flex; height: 26px; align-items: center;
  border-radius: var(--round-pill, 9999px);
  font-size: 13px; font-weight: 600; white-space: nowrap;
}
.chip { display: inline-flex; height: 100%; align-items: center; gap: 0.375rem; padding-inline: 0.625rem; }
:host([shape="box"]) {
  display: grid; place-items: center; height: auto;
  border-radius: 0; font-size: inherit; font-weight: inherit; white-space: normal;
}
:host([shape="box"]) .chip { display: contents; }
svg { flex-shrink: 0; }
${statusCSS}
`;

// <piperun-status status="passed">Passed</piperun-status>: a state as
// colour, glyph and the caller's word. shape="box" is a square swatch
// for strips and grids, named by its label attribute.
export class PiperunStatus extends Base {
  static observedAttributes = ["status", "shape", "label"];

  constructor() {
    super(css);
  }

  get status(): string {
    return this.getAttribute("status") ?? "";
  }
  set status(v: string) {
    reflect(this, "status", v);
  }

  get shape(): "chip" | "box" {
    return this.getAttribute("shape") === "box" ? "box" : "chip";
  }
  set shape(v: "chip" | "box") {
    reflect(this, "shape", v);
  }

  protected render(): void {
    const l = look(this.status);
    const name = l.cls.slice(3);
    if (this.getAttribute("look") !== name) this.setAttribute("look", name);
    if (this.shape === "box") {
      const label = this.getAttribute("label");
      if (!this.hasAttribute("role")) this.setAttribute("role", "img");
      if (label !== null && this.getAttribute("aria-label") !== label) {
        this.setAttribute("aria-label", label);
      }
      this.root.replaceChildren(iconSVG(l.icon, 14));
      return;
    }
    this.root.replaceChildren(
      h("span", { class: "chip", part: "chip" }, iconSVG(l.icon, 14), h("slot")),
    );
  }
}
