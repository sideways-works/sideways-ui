import { adopt, Base, upgrade } from "./base";
import type { HostRenderer } from "./markdown/blocks/index";
import { type Theme, themeOf } from "./markdown/blocks/theme";
import type { MarkdownContext } from "./markdown/context";
import { scheme, target } from "./markdown/enhance";
import { type AllLabels, englishLabels, type Labels } from "./markdown/labels";
import { batched, type ImageSigner } from "./markdown/proxy";
import type { SnippetLoader } from "./markdown/snippets";
import { markdownCSS } from "./markdown/styles";

export type { HostRenderer as MarkdownRenderer } from "./markdown/blocks/index";
export type { Theme as MarkdownTheme } from "./markdown/blocks/theme";
export type { Forge, MarkdownContext } from "./markdown/context";
export { forgeOf } from "./markdown/context";
export type { Labels as MarkdownLabels } from "./markdown/labels";
export { fetchSigner, type ImageSigner } from "./markdown/proxy";
export type { Items as MarkdownItems } from "./markdown/refs";
export type { Permalink, Snippet, SnippetLoader } from "./markdown/snippets";

// An entry of the document's outline: a heading, its level and its id.
export type OutlineEntry = { level: number; text: string; id: string };

const darkQuery = "(prefers-color-scheme: dark)";

// <piperun-markdown source="# Hi">: markdown as GitHub renders it, sanitized
// with GitHub's allowlist. context places a repository's document, so its
// relative links and images resolve; inline renders a line of words; signer
// links outside images through the app's image proxy, and without one each
// is a link naming its host. Until the renderer loads, and if it can't,
// the source shows as text. Fenced diagrams, charts, maps, music and 3D
// models are drawn, each kind's engine loaded only when a block of it is
// there; renderers draw kinds the app adds, such as Graphviz.
export class PiperunMarkdown extends Base {
  static observedAttributes = ["source", "inline", "breaks", "tiles"];
  #renderers?: Record<string, HostRenderer>;
  #snippet?: SnippetLoader;
  #context: MarkdownContext = {};
  #signer?: ImageSigner;
  #proxy?: (url: string) => Promise<string>;
  #labels: AllLabels = englishLabels;
  #source: string | null = null;
  #run = 0;
  #observer?: MutationObserver;
  #dark = false;
  #themeRead: Theme | null = null;
  #arrived = false;

  constructor() {
    super(markdownCSS);
    upgrade(this, ["source", "context", "labels", "signer", "renderers", "snippets"]);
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
  get labels(): AllLabels {
    return this.#labels;
  }
  set labels(v: Partial<Labels>) {
    const next = { ...englishLabels, ...v };
    if (JSON.stringify(next) === JSON.stringify(this.#labels)) return;
    this.#labels = next;
    if (this.isConnected) this.render();
  }

  // renderers draw fenced blocks by language, for kinds the package leaves
  // to the app; their SVG is sanitized like the package's own.
  get renderers(): Record<string, HostRenderer> | undefined {
    return this.#renderers;
  }
  set renderers(v: Record<string, HostRenderer> | undefined) {
    if (v === this.#renderers) return;
    this.#renderers = v;
    if (this.isConnected) this.render();
  }

  // snippets reads the lines a permalink to code points at, so the link
  // shows them.
  get snippets(): SnippetLoader | undefined {
    return this.#snippet;
  }
  set snippets(v: SnippetLoader | undefined) {
    if (v === this.#snippet) return;
    this.#snippet = v;
    if (this.isConnected) this.render();
  }

  // outline is the document's headings, once it is drawn.
  get outline(): OutlineEntry[] {
    return [...this.root.querySelectorAll(".markdown-heading")].flatMap((d) => {
      const h = d.querySelector("h1, h2, h3, h4, h5, h6");
      const id = d.querySelector("a.anchor")?.getAttribute("href")?.slice(1);
      return h && id ? [{ level: Number(h.tagName[1]), text: h.textContent ?? "", id }] : [];
    });
  }

  // breaks makes each line break a break, as comments on a forge do.
  get breaks(): boolean {
    return this.hasAttribute("breaks");
  }
  set breaks(v: boolean) {
    this.toggleAttribute("breaks", !!v);
  }

  // tiles is the app's map tile URL with {z}, {x} and {y}; without it maps
  // draw on a plain ground and load nothing.
  get tiles(): string {
    return this.getAttribute("tiles") ?? "";
  }
  set tiles(v: string) {
    if (v) this.setAttribute("tiles", v);
    else this.removeAttribute("tiles");
  }

  get inline(): boolean {
    return this.hasAttribute("inline");
  }
  set inline(v: boolean) {
    this.toggleAttribute("inline", !!v);
  }

  override connectedCallback(): void {
    this.#observer ??= new MutationObserver(() => this.#themed());
    this.#observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    matchMedia(darkQuery).addEventListener("change", this.#themed);
    this.#dark = this.#isDark();
    this.#themeRead = null;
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

  // theme reads the page's tokens once, the first time a block is drawn, and
  // again only after the theme or the element's place changes.
  #theme = (): Theme => {
    this.#themeRead ??= themeOf(this, this.#dark);
    return this.#themeRead;
  };

  // a diagram is drawn in the theme's colors, so a new theme draws it anew
  #themed = () => {
    const dark = this.#isDark();
    if (dark === this.#dark) return;
    this.#dark = dark;
    this.#themeRead = null;
    if (this.root.querySelector(".drawn .graphic")) this.render();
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
          breaks: this.breaks,
          proxy: this.#proxy,
          labels: this.#labels,
          snippet: this.#snippet,
        });
        if (run !== this.#run) return;
        adopt(this.root, [m.syntaxCSS]);
        body.append(m.toFragment(tree));
        await m.enhance(body, {
          labels: this.#labels,
          dark: this.#dark,
          theme: this.#theme,
          renderers: this.#renderers,
          tiles: this.tiles || undefined,
        });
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
