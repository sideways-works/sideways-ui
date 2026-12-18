import {
  type AnchorHTMLAttributes,
  type ComponentType,
  createContext,
  type MouseEvent,
  useContext,
  useEffect,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { adopt } from "../base";
import { shows } from "../shows";
import type { PiperunElements } from "./elements";

export { type ShowsEvent, shows, showsEvent } from "../shows";
export type * from "./elements";

// useShows tells the host whether the element has anything to show, for a
// mount with asks: undefined while it doesn't know yet, which shows
// nothing, then each answer as it changes.
export function useShows(element: HTMLElement, has: boolean | undefined): void {
  useEffect(() => {
    if (has !== undefined) shows(element, has);
  }, [element, has]);
}

// Host is what the app hands a trusted element as its piperun property:
// the API with the viewer's session, the page's navigation, its language
// and its clock. A sandboxed element gets none of it.
export type Host = {
  fetch?: (path: string, init?: RequestInit) => Promise<Response>;
  navigate?: (path: string) => void;
  lang?: string;
  day?: (iso: string) => string;
};

const HostContext = createContext<Host>({});

// usePiperun is the host the element was handed, empty when sandboxed.
export function usePiperun(): Host {
  return useContext(HostContext);
}

// useLang is the page's language: the host's, else the document's.
export function useLang(): string {
  const host = usePiperun();
  return (host.lang || document.documentElement.lang || "en").slice(0, 2);
}

// ElementProps are what a component defined as an element renders from:
// the element's observed attributes and the element itself.
export type ElementProps = {
  attrs: Readonly<Record<string, string>>;
  element: HTMLElement;
};

export type ElementOptions = {
  // attributes the element observes; a change renders it again.
  attributes?: readonly string[];
  // css goes into the element's shadow root.
  css?: string | readonly string[];
  // shadow false renders into the element itself instead of a shadow root.
  shadow?: boolean;
};

// defineReactElement defines name as a custom element that renders
// Component into itself, in a shadow root unless asked not to, with the
// host as context. Assigning piperun or an observed attribute renders it
// again; leaving the page unmounts it. A name already defined is kept.
export function defineReactElement(
  name: string,
  Component: ComponentType<ElementProps>,
  options: ElementOptions = {},
): CustomElementConstructor {
  const had = customElements.get(name);
  if (had) return had;
  const css = typeof options.css === "string" ? [options.css] : [...(options.css ?? [])];

  class ReactElement extends HTMLElement {
    static observedAttributes = [...(options.attributes ?? [])];
    #host: Host = {};
    #root: Root | null = null;
    #into: ShadowRoot | HTMLElement;

    constructor() {
      super();
      if (options.shadow === false) {
        this.#into = this;
      } else {
        this.#into = this.attachShadow({ mode: "open" });
        if (css.length > 0) adopt(this.#into, css);
      }
    }

    get piperun(): Host {
      return this.#host;
    }

    set piperun(host: Host | null | undefined) {
      this.#host = host ?? {};
      this.#render();
    }

    connectedCallback(): void {
      // A host set before the element was defined hides the accessor.
      if (Object.hasOwn(this, "piperun")) {
        const host = (this as unknown as { piperun: Host }).piperun;
        delete (this as unknown as { piperun?: Host }).piperun;
        this.piperun = host;
      }
      if (options.shadow === false && css.length > 0) {
        const root = this.getRootNode();
        if (root instanceof Document || root instanceof ShadowRoot) adopt(root, css);
      }
      this.#root ??= createRoot(this.#into);
      this.#render();
    }

    disconnectedCallback(): void {
      // A move is a disconnect and a connect in one task: keep the tree.
      queueMicrotask(() => {
        if (this.isConnected || !this.#root) return;
        this.#root.unmount();
        this.#root = null;
      });
    }

    attributeChangedCallback(): void {
      this.#render();
    }

    #render(): void {
      if (!this.#root) return;
      const attrs: Record<string, string> = {};
      for (const a of ReactElement.observedAttributes) {
        const v = this.getAttribute(a);
        if (v !== null) attrs[a] = v;
      }
      this.#root.render(
        <HostContext value={this.#host}>
          <Component attrs={attrs} element={this} />
        </HostContext>,
      );
    }
  }

  customElements.define(name, ReactElement);
  return ReactElement;
}

// HostLink is a link to one of the app's paths that moves the page with
// the host's navigate on a plain click, and loads it otherwise.
export function HostLink({
  to,
  onClick,
  ...rest
}: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const { navigate } = usePiperun();
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || !navigate) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a {...rest} href={to} onClick={click} />;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends PiperunElements {}
  }
}
