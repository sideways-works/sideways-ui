import {
  type AnchorHTMLAttributes,
  type ComponentType,
  createContext,
  type MouseEvent,
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { adopt } from "../base";
import type { DatePickerLabels, PiperunDatePicker } from "../date-picker";
import type { EditorLabels, Mode, Providers, Upload } from "../editor";
import type { PiperunCodeEditor, PiperunEditor } from "../index";
import type { ImageSigner, MarkdownContext, MarkdownLabels } from "../markdown";
import type { PiperunSelect } from "../select";
import { shows } from "../shows";
import type { PiperunSwitch } from "../switch";
import type { PiperunTerminal } from "../terminal";
import type { PiperunElements } from "./elements";

export { type ShowsEvent, shows, showsEvent } from "../shows";
export type * from "./elements";
export {
  AppShell,
  type AppShellLabels,
  type AppShellProps,
  type ShellCreate,
  type ShellEntry,
  type ShellLink,
  type ShellLinkProps,
} from "./shell";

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

// SelectChangeEvent is the input or change a piperun-select sends, from the
// select itself, so target.value is its new value.
export type SelectChangeEvent = Event & { target: PiperunSelect; currentTarget: PiperunSelect };

export type SelectProps = Omit<
  PiperunElements["piperun-select"],
  "value" | "onchange" | "oninput" | "ref"
> & {
  // value makes it controlled: it shows value whatever the reader picks,
  // until onChange changes it.
  value?: string;
  // defaultValue is where an uncontrolled select starts, and what a form
  // reset returns to.
  defaultValue?: string;
  onChange?: (e: SelectChangeEvent) => void;
  onInput?: (e: SelectChangeEvent) => void;
  ref?: Ref<PiperunSelect>;
};

// Select is piperun-select as a React form control, in place of select:
// the same option and optgroup children, value or defaultValue, and
// onChange with the select as the event's target.
export function Select({ value, defaultValue, onChange, onInput, ref, ...rest }: SelectProps) {
  const el = useRef<PiperunSelect | null>(null);
  // The value attribute is the starting value: React would set value as
  // the property, so the attribute goes on once, as the select mounts.
  const start = useRef(defaultValue);
  const attach = useCallback(
    (node: PiperunSelect | null) => {
      el.current = node;
      if (node && start.current !== undefined && !node.hasAttribute("value")) {
        node.setAttribute("value", start.current);
      }
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  // A controlled select shows its value again after every render, and
  // after a change the app didn't take, as React does for select. The value
  // is written to the select even when it shows it already, so the select
  // holds it: an option that goes away later doesn't take the value with it.
  const latest = useRef(value);
  const held = useRef<{ node: PiperunSelect; value: string } | null>(null);
  useLayoutEffect(() => {
    latest.current = value;
    const node = el.current;
    if (!node || value === undefined) return;
    const h = held.current;
    if (node.value !== value || h?.node !== node || h.value !== value) {
      node.value = value;
      held.current = { node, value };
    }
  });
  const changed = useCallback(
    (e: Event) => {
      onChange?.(e as SelectChangeEvent);
      queueMicrotask(() => {
        const node = el.current;
        const v = latest.current;
        if (node && v !== undefined && node.value !== v) node.value = v;
      });
    },
    [onChange],
  );
  return (
    <piperun-select
      ref={attach}
      onchange={changed}
      oninput={onInput as ((e: Event) => void) | undefined}
      {...rest}
    />
  );
}

// SwitchChangeEvent is the input or change a piperun-switch sends, from the
// switch itself, so target.checked is where it is now.
export type SwitchChangeEvent = Event & { target: PiperunSwitch; currentTarget: PiperunSwitch };

export type SwitchProps = Omit<
  PiperunElements["piperun-switch"],
  "checked" | "defaultChecked" | "onchange" | "oninput" | "ref"
> & {
  // checked makes it controlled: it shows checked whatever the reader does,
  // until onChange changes it.
  checked?: boolean;
  // defaultChecked is where an uncontrolled switch starts, and what a form
  // reset returns to.
  defaultChecked?: boolean;
  onChange?: (e: SwitchChangeEvent) => void;
  onInput?: (e: SwitchChangeEvent) => void;
  ref?: Ref<PiperunSwitch>;
};

// Switch is piperun-switch as a React form control: its words as children,
// checked or defaultChecked, and onChange with the switch as the event's
// target.
export function Switch({ checked, defaultChecked, onChange, onInput, ref, ...rest }: SwitchProps) {
  const el = useRef<PiperunSwitch | null>(null);
  const start = useRef(defaultChecked);
  const attach = useCallback(
    (node: PiperunSwitch | null) => {
      el.current = node;
      if (node && start.current && !node.hasAttribute("checked"))
        node.toggleAttribute("checked", true);
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  const latest = useRef(checked);
  useLayoutEffect(() => {
    latest.current = checked;
    const node = el.current;
    if (node && checked !== undefined && node.checked !== checked) node.checked = checked;
  });
  const changed = useCallback(
    (e: Event) => {
      onChange?.(e as SwitchChangeEvent);
      // A change the app didn't take is turned back, as React does for a checkbox.
      queueMicrotask(() => {
        const node = el.current;
        const v = latest.current;
        if (node && v !== undefined && node.checked !== v) node.checked = v;
      });
    },
    [onChange],
  );
  return (
    <piperun-switch
      ref={attach}
      onchange={changed}
      oninput={onInput as ((e: Event) => void) | undefined}
      {...rest}
    />
  );
}

export type TerminalProps = Omit<
  PiperunElements["piperun-terminal"],
  "onpiperun-terminal-data" | "onpiperun-terminal-resize" | "ref"
> & {
  // onData gets what is typed into a live terminal, to send to the other end.
  onData?: (data: string) => void;
  // onResize gets the terminal's size in columns and rows as its box changes.
  onResize?: (size: { cols: number; rows: number }) => void;
  ref?: Ref<PiperunTerminal>;
};

// Terminal is piperun-terminal for React: output goes in through the ref's
// write(), typing comes out through onData, the size through onResize.
export function Terminal({ onData, onResize, ...rest }: TerminalProps) {
  return (
    <piperun-terminal
      onpiperun-terminal-data={onData && ((e) => onData(e.detail.data))}
      onpiperun-terminal-resize={onResize && ((e) => onResize(e.detail))}
      {...rest}
    />
  );
}

// DateChangeEvent is the input or change a piperun-date-picker sends,
// from the picker itself, so target.value is its new value (YYYY-MM-DD, or "").
export type DateChangeEvent = Event & {
  target: PiperunDatePicker;
  currentTarget: PiperunDatePicker;
};

export type DatePickerProps = Omit<
  PiperunElements["piperun-date-picker"],
  "value" | "onchange" | "oninput" | "ref" | "labels"
> & {
  // value (YYYY-MM-DD, or "") makes it controlled: it shows value whatever
  // the reader picks, until onChange changes it.
  value?: string;
  // defaultValue is where an uncontrolled picker starts, and what a form
  // reset returns to.
  defaultValue?: string;
  // labels are the picker's own words in the page's language.
  labels?: Partial<DatePickerLabels>;
  onChange?: (e: DateChangeEvent) => void;
  onInput?: (e: DateChangeEvent) => void;
  ref?: Ref<PiperunDatePicker>;
};

// DatePicker is piperun-date-picker as a React form control, in place of
// input type="date": value or defaultValue as YYYY-MM-DD, min and max,
// and onChange with the picker as the event's target.
export function DatePicker({
  value,
  defaultValue,
  labels,
  onChange,
  onInput,
  ref,
  ...rest
}: DatePickerProps) {
  const el = useRef<PiperunDatePicker | null>(null);
  const start = useRef(defaultValue);
  const attach = useCallback(
    (node: PiperunDatePicker | null) => {
      el.current = node;
      if (node && start.current !== undefined && !node.hasAttribute("value")) {
        node.setAttribute("value", start.current);
      }
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  useLayoutEffect(() => {
    const node = el.current;
    if (node && labels) node.labels = labels;
  }, [labels]);
  // A controlled picker shows its value again after every render, and
  // after a change the app didn't take, as React does for an input.
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
    const node = el.current;
    if (node && value !== undefined && node.value !== value) node.value = value;
  });
  const changed = useCallback(
    (e: Event) => {
      onChange?.(e as DateChangeEvent);
      queueMicrotask(() => {
        const node = el.current;
        const v = latest.current;
        if (node && v !== undefined && node.value !== v) node.value = v;
      });
    },
    [onChange],
  );
  return (
    <piperun-date-picker
      ref={attach}
      onchange={changed}
      oninput={onInput as ((e: Event) => void) | undefined}
      {...rest}
    />
  );
}

export type MarkdownEditorProps = Omit<
  PiperunElements["piperun-editor"],
  "value" | "onchange" | "oninput" | "onmodechange" | "ref" | "onChange"
> & {
  // value makes it controlled: the editor shows it, and an app value that
  // differs changes only the characters that differ.
  value?: string;
  // defaultValue is where an uncontrolled editor starts, and what a form
  // reset returns to.
  defaultValue?: string;
  // onChange gets the markdown after every edit, as React's onChange does for a textarea.
  onChange?: (value: string) => void;
  // onModeChange hears the reader switch between the page and the markdown, to keep the choice.
  onModeChange?: (mode: Mode) => void;
  providers?: Providers;
  upload?: Upload;
  labels?: Partial<EditorLabels>;
  context?: MarkdownContext;
  signer?: ImageSigner;
  markdownLabels?: Partial<MarkdownLabels>;
  ref?: Ref<PiperunEditor>;
};

// MarkdownEditor is piperun-editor as a React form control, in place of a
// textarea for markdown.
export function MarkdownEditor({
  value,
  defaultValue,
  onChange,
  onModeChange,
  providers,
  upload,
  labels,
  context,
  signer,
  markdownLabels,
  ref,
  ...rest
}: MarkdownEditorProps) {
  const el = useRef<PiperunEditor | null>(null);
  const start = useRef(defaultValue ?? value);
  const attach = useCallback(
    (node: PiperunEditor | null) => {
      el.current = node;
      if (node && start.current !== undefined && !node.hasAttribute("value")) {
        node.setAttribute("value", start.current);
      }
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    if (providers && node.providers !== providers) node.providers = providers;
    if (node.upload !== upload) node.upload = upload;
    if (labels && node.labels !== labels) node.labels = labels;
    if (context && node.context !== context) node.context = context;
    if (node.signer !== signer) node.signer = signer;
    if (node.markdownLabels !== markdownLabels) node.markdownLabels = markdownLabels;
  }, [providers, upload, labels, context, signer, markdownLabels]);
  useLayoutEffect(() => {
    const node = el.current;
    if (node && value !== undefined && node.value !== value) node.value = value;
  });
  const input = useCallback(
    (e: Event) => onChange?.((e.currentTarget as PiperunEditor).value),
    [onChange],
  );
  const mode = useCallback(
    (e: CustomEvent<{ mode: Mode }>) => onModeChange?.(e.detail.mode),
    [onModeChange],
  );
  return <piperun-editor ref={attach} oninput={input} onmodechange={mode} {...rest} />;
}

export type CodeEditorProps = Omit<
  PiperunElements["piperun-code-editor"],
  "value" | "onchange" | "oninput" | "ref" | "onChange"
> & {
  // value makes it controlled: the editor shows it, and an app value that
  // differs replaces the text.
  value?: string;
  // defaultValue is where an uncontrolled editor starts, and what a form
  // reset returns to.
  defaultValue?: string;
  // onChange gets the text after every edit, as React's onChange does for a textarea.
  onChange?: (value: string) => void;
  ref?: Ref<PiperunCodeEditor>;
};

// CodeEditor is piperun-code-editor as a React form control, in place of a
// textarea for source code.
export function CodeEditor({ value, defaultValue, onChange, ref, ...rest }: CodeEditorProps) {
  const el = useRef<PiperunCodeEditor | null>(null);
  const start = useRef(defaultValue ?? value);
  const attach = useCallback(
    (node: PiperunCodeEditor | null) => {
      el.current = node;
      if (node && start.current !== undefined && !node.hasAttribute("value")) {
        node.setAttribute("value", start.current);
      }
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  useLayoutEffect(() => {
    const node = el.current;
    if (node && value !== undefined && node.value !== value) node.value = value;
  });
  const input = useCallback(
    (e: Event) => onChange?.((e.currentTarget as PiperunCodeEditor).value),
    [onChange],
  );
  return <piperun-code-editor ref={attach} oninput={input} {...rest} />;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends PiperunElements {}
  }
}
