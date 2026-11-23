import { adopt, Base, upgrade } from "./base";
import type { MarkdownContext } from "./markdown/context";
import { englishLabels, type Labels, scheme, target } from "./markdown/enhance";
import { batched, type ImageSigner } from "./markdown/proxy";
import { markdownCSS } from "./markdown/styles";

export type { Forge, MarkdownContext } from "./markdown/context";
export { forgeOf } from "./markdown/context";
export type { Labels as MarkdownLabels } from "./markdown/enhance";
export { fetchSigner, type ImageSigner } from "./markdown/proxy";

const darkQuery = "(prefers-color-scheme: dark)";

// <piperun-markdown source="# Hi">: markdown as GitHub renders it, sanitized
// with GitHub's allowlist. context places a repository's document, so its
// relative links and images resolve; inline renders a line of words; signer
// links outside images through the gateway's proxy, and without one each
// is a link naming its host. Until the renderer loads, and if it can't,
// the source shows as text.
export class PiperunMarkdown extends Base {
  static observedAttributes = ["source", "inline"];
  #context: MarkdownContext = {};
  #signer?: ImageSigner;
  #proxy?: (url: string) => Promise<string>;
  #labels: Labels = englishLabels;
  #source: string | null = null;
  #run = 0;
  #observer?: MutationObserver;
  #dark = false;
  #arrived = false;

  constructor() {
    super(markdownCSS);
    upgrade(this, ["source", "context", "labels", "signer"]);
    this.root.addEventListener("click", (e) => this.#follow(e));
  }

  get source(): string {
    return this.#source ?? this.getAttribute("source") ?? "";
  }
  set source(v: string) {
    this.#source = v;
    if (this.isConnected) this.render();
  }

  get context(): MarkdownContext {
    return this.#context;
  }
  set context(v: MarkdownContext) {
    if (JSON.stringify(v ?? {}) === JSON.stringify(this.#context)) return;
    this.#context = v ?? {};
    if (this.isConnected) this.render();
  }

  get signer(): ImageSigner | undefined {
    return this.#signer;
  }
  set signer(v: ImageSigner | undefined) {
    if (v === this.#signer) return;
    this.#signer = v;
    this.#proxy = v && batched(v);
    if (this.isConnected) this.render();
  }

  // labels are the words the document's controls and alerts show.
  get labels(): Labels {
    return this.#labels;
  }
  set labels(v: Partial<Labels>) {
    const next = { ...englishLabels, ...v };
    if (JSON.stringify(next) === JSON.stringify(this.#labels)) return;
    this.#labels = next;
    if (this.isConnected) this.render();
  }

  get inline(): boolean {
    return this.hasAttribute("inline");
  }
  set inline(v: boolean) {
    this.toggleAttribute("inline", v);
  }

  override connectedCallback(): void {
    this.#observer ??= new MutationObserver(() => this.#themed());
    this.#observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    matchMedia(darkQuery).addEventListener("change", this.#themed);
    this.#dark = this.#isDark();
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    this.#observer?.disconnect();
    matchMedia(darkQuery).removeEventListener("change", this.#themed);
  }

  #isDark(): boolean {
    const theme = this.closest("[data-theme]")?.getAttribute("data-theme");
    if (theme === "dark" || theme === "light") return theme === "dark";
    return matchMedia(darkQuery).matches;
  }

  // a diagram is drawn in the theme's colors, so a new theme draws it anew
  #themed = () => {
    const dark = this.#isDark();
    if (dark === this.#dark) return;
    this.#dark = dark;
    if (this.root.querySelector(".mermaid")) this.render();
    else scheme(this.root, dark);
  };

  // #follow takes a link within the document to its target, which sits in
  // this shadow root where the browser's own fragment lookup can't reach.
  #follow(e: Event): void {
    const a = (e.target as Element | null)?.closest?.("a[href^='#']");
    if (!a) return;
    const to = target(this.root, a.getAttribute("href") ?? "");
    if (!to) return;
    e.preventDefault();
    to.scrollIntoView();
    history.replaceState(history.state, "", a.getAttribute("href") ?? "");
  }

  protected render(): void {
    const run = ++this.#run;
    const source = this.source;
    const body = document.createElement(this.inline ? "span" : "div");
    body.className = "body";
    if (!this.root.querySelector(".body:not(.pending)")) {
      const pending = body.cloneNode() as HTMLElement;
      pending.classList.add("pending");
      pending.textContent = source;
      this.root.replaceChildren(pending);
    }
    void import("./markdown/lazy")
      .then(async (m) => {
        const tree = await m.render(source, {
          context: this.#context,
          inline: this.inline,
          proxy: this.#proxy,
        });
        if (run !== this.#run) return;
        adopt(this.root, [m.syntaxCSS]);
        body.append(m.toDom(tree, { fragment: true }));
        const font = getComputedStyle(this).fontFamily;
        await m.enhance(body, { labels: this.#labels, dark: this.#dark, font });
        if (run !== this.#run) return;
        this.root.replaceChildren(body);
        // a link to a heading of the document lands on it once it is drawn
        if (!this.#arrived && location.hash) target(this.root, location.hash)?.scrollIntoView();
        this.#arrived = true;
        this.emit("piperun-rendered", undefined);
      })
      .catch(() => {});
  }
}
