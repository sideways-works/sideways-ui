// <piperun-plugin-frame src="https://ui.plugin.example/editor" label="Editor">
// mounts a plugin's own UI, which the host doesn't trust, in a sandboxed
// frame and answers it over prx's bridge. The frame runs scripts on an
// opaque origin and never on the host's: it reaches the host only through
// the handlers connect is given. It sizes itself to the height the UI
// tells, hides itself while the UI has nothing to show, and closes the
// bridge when it leaves the page.
import {
  type Context,
  type Emits,
  type Handlers,
  type Served,
  serve,
} from "@sideways-works/prx/bridge";
import { Base, h } from "./base";

const css = `
:host { display: block; }
:host([hidden]) { display: none; }
iframe { display: block; width: 100%; border: none; background: transparent; }
`;

// The events the element sends as the UI tells its host something; the
// detail is the value it told.
export type PluginFrameEvents = {
  "prx-height": CustomEvent<number>;
  "prx-shows": CustomEvent<boolean>;
  "prx-dirty": CustomEvent<boolean>;
  "prx-title": CustomEvent<string>;
};

export class PiperunPluginFrame extends Base {
  static observedAttributes = ["src", "label", "min-height"];
  readonly #frame = h("iframe", { sandbox: "allow-scripts", part: "frame" });
  #served: Served | undefined;
  #loaded: string | undefined;
  #height = 0;

  constructor() {
    super(css);
    this.root.append(this.#frame);
  }

  // src is the address of the plugin's UI, http or https.
  get src(): string {
    return this.getAttribute("src") ?? "";
  }
  set src(v: string) {
    this.setAttribute("src", v);
  }

  // label names the frame for assistive technology.
  get label(): string {
    return this.getAttribute("label") ?? "";
  }
  set label(v: string) {
    this.setAttribute("label", v);
  }

  // minHeight is the least height in CSS pixels, held from the start, so
  // the page doesn't move when the UI first tells its height.
  get minHeight(): number {
    return Math.max(0, this.num("min-height", 0));
  }
  set minHeight(v: number) {
    this.setAttribute("min-height", String(v));
  }

  // frame is the iframe the UI runs in.
  get frame(): HTMLIFrameElement {
    return this.#frame;
  }

  // connect answers the UI with handlers and tells it context, then loads
  // it: the host listens before the frame can say hello. A second connect
  // closes the first.
  connect(handlers: Handlers, context: Context): Served {
    const address = this.#address();
    if (!address) throw new Error("piperun-plugin-frame: src is not an http(s) address");
    this.close();
    const emit = <K extends keyof Emits>(name: K, value: Emits[K]) => {
      this.#told(name, value);
      handlers.emit?.(name, value);
    };
    const served = serve({ ...handlers, emit }, context, { frame: this.#frame, origin: "null" });
    this.#served = served;
    this.#load(address);
    return served;
  }

  // update tells the UI a new context, such as another theme or language.
  update(next: Partial<Context>): void {
    this.#served?.update(next);
  }

  // close ends the bridge and unloads the UI.
  close(): void {
    this.#served?.close();
    this.#served = undefined;
    this.#loaded = undefined;
    this.#frame.removeAttribute("src");
  }

  disconnectedCallback(): void {
    this.close();
  }

  protected render(): void {
    if (this.label) this.#frame.title = this.label;
    else this.#frame.removeAttribute("title");
    this.#frame.style.minHeight = `${this.minHeight}px`;
    this.#frame.style.height = `${Math.max(this.minHeight, this.#height)}px`;
    // a new address while connected loads the UI there; the bridge
    // answers the new load's hello
    if (this.#served) {
      const address = this.#address();
      if (!address) {
        this.#loaded = undefined;
        this.#frame.removeAttribute("src");
      } else if (address !== this.#loaded) this.#load(address);
    }
  }

  #load(address: string): void {
    this.#loaded = address;
    this.#frame.src = address;
  }

  // address is src with the host's origin in its fragment, where the
  // bridge in the frame finds whom to say hello to.
  #address(): string | undefined {
    const raw = this.getAttribute("src");
    if (!raw) return undefined;
    let url: URL;
    try {
      url = new URL(raw, document.baseURI);
    } catch {
      return undefined;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    url.hash = `prx-host=${encodeURIComponent(location.origin)}`;
    return url.href;
  }

  #told<K extends keyof Emits>(name: K, value: Emits[K]): void {
    if (name === "height") {
      // whole pixels, so a fraction's change doesn't move the page
      const height = Math.ceil(value as number);
      if (height !== this.#height) {
        this.#height = height;
        this.#frame.style.height = `${Math.max(this.minHeight, height)}px`;
      }
    } else if (name === "shows") this.hidden = !value;
    this.dispatchEvent(
      new CustomEvent(`prx-${name}`, { detail: value, bubbles: true, composed: true }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "piperun-plugin-frame": PiperunPluginFrame;
  }
  interface HTMLElementEventMap extends PluginFrameEvents {}
}
