import { Base } from "./base";
import { type IconName, iconSVG, isIcon } from "./icons";

const css = `
:host { display: block; flex-shrink: 0; width: fit-content; line-height: 0; }
`;

// <piperun-icon name="pass" size="14">: a decorative glyph, hidden from
// readers; the word beside it carries the meaning.
export class PiperunIcon extends Base {
  static observedAttributes = ["name", "size"];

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

  protected render(): void {
    const n = this.name;
    this.root.replaceChildren(...(n ? [iconSVG(n, this.size)] : []));
  }
}
