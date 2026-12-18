import { Base } from "./base";
import { flips, type IconName, iconSVG, isIcon } from "./icons";

const css = `
:host { display: block; flex-shrink: 0; width: fit-content; line-height: 0; }
svg { width: var(--size); height: var(--size); }
:host(:dir(rtl)) svg.flip { scale: -1 1; }
`;

// <piperun-icon name="branch" size="20">: an icon. Decorative unless it
// has a label, which makes it an image with that name; the word beside
// a decorative one carries the meaning. size (16, 20 or 24 for the
// interface icons) wins over --icon-size, which wins over 14. Icons that
// point along the line mirror in right to left text.
export class PiperunIcon extends Base {
  static observedAttributes = ["name", "size", "label"];

  constructor() {
    super(css);
  }

  get name(): IconName | null {
    const n = this.getAttribute("name");
    return isIcon(n) ? n : null;
  }
  set name(v: IconName | null) {
    if (v === null) this.removeAttribute("name");
    else this.setAttribute("name", v);
  }

  get size(): number {
    return this.num("size", 14);
  }
  set size(v: number) {
    this.setAttribute("size", String(v));
  }

  get label(): string {
    return this.getAttribute("label") ?? "";
  }
  set label(v: string) {
    this.setAttribute("label", v);
  }

  protected render(): void {
    const n = this.name;
    const label = this.label;
    if (label && n) {
      this.setAttribute("role", "img");
      this.setAttribute("aria-label", label);
    } else {
      this.removeAttribute("role");
      this.removeAttribute("aria-label");
    }
    if (!n) {
      this.root.replaceChildren();
      return;
    }
    const svg = iconSVG(n, this.size);
    const size = this.hasAttribute("size") ? `${this.size}px` : "var(--icon-size, 14px)";
    svg.style.setProperty("--size", size);
    if (flips(n)) svg.classList.add("flip");
    this.root.replaceChildren(svg);
  }
}
