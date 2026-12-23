import type { DetailedHTMLProps, HTMLAttributes } from "react";
import type { ButtonVariant } from "../button";
import type { Line, ZoomEvent } from "../chart";
import type { DatePickerLabels } from "../date-picker";
import type { CloseEvent } from "../dialog";
import type { Mode } from "../editor";
import type { FileKind } from "../file-icon";
import type {
  FlowChangeEvent,
  FlowConnectEvent,
  FlowDeleteEvent,
  FlowDirection,
  FlowEdge,
  FlowLabels,
  FlowLayoutEvent,
  FlowMoveEvent,
  FlowOpenEvent,
  FlowSelectEvent,
  FlowSelection,
  FlowViewportEvent,
  PiperunFlow,
  PiperunFlowHandle,
  PiperunFlowList,
  PiperunFlowPanel,
} from "../flow/index";
import type { IconName } from "../icons";
import type {
  CollapseEvent,
  PiperunAppShell,
  PiperunButton,
  PiperunChart,
  PiperunCodeEditor,
  PiperunDatePicker,
  PiperunDialog,
  PiperunDisclosure,
  PiperunEditor,
  PiperunEmpty,
  PiperunField,
  PiperunFieldset,
  PiperunFileIcon,
  PiperunIcon,
  PiperunMarkdown,
  PiperunMenuSheet,
  PiperunMenuToggle,
  PiperunNavTabs,
  PiperunPager,
  PiperunQr,
  PiperunSearch,
  PiperunSelect,
  PiperunSkeleton,
  PiperunSpark,
  PiperunStatus,
  PiperunSwitch,
  PiperunTable,
  PiperunTabs,
  PiperunTerminal,
  PiperunTooltip,
  SkeletonShape,
} from "../index";
import type {
  ImageSigner,
  MarkdownContext,
  MarkdownLabels,
  MarkdownRenderer,
  SnippetLoader,
} from "../markdown";
import type { PageEvent } from "../pager";
import type { QrLevel } from "../qr";
import type { SelectLook, SelectTone } from "../select";
import type { SelectEvent } from "../tabs";
import type { TerminalDataEvent, TerminalResizeEvent } from "../terminal";
import type { TerminalLabels } from "../terminal/keys";

// Props of a piperun-* element in JSX: the element's own attributes and
// properties, React's usual ones, and its events as on<event-name>, which
// React 19 adds as listeners.
export type PiperunProps<E extends HTMLElement, Own = object> = Own &
  Omit<DetailedHTMLProps<HTMLAttributes<E>, E>, keyof Own>;

export type PiperunElements = {
  "piperun-button": PiperunProps<
    PiperunButton,
    {
      variant?: ButtonVariant;
      size?: "small";
      type?: "button" | "submit" | "reset";
      form?: string;
      disabled?: boolean;
      pressed?: boolean | null;
      icon?: IconName;
      label?: string;
      busy?: boolean;
      "busy-label"?: string;
    }
  >;
  "piperun-chart": PiperunProps<
    PiperunChart,
    {
      label?: string;
      capacity?: number | string;
      sync?: string;
      floor?: number;
      ceiling?: number;
      x?: number[];
      lines?: Line[];
      range?: [number, number];
      format?: (v: number) => string;
      at?: (seconds: number) => string;
      tick?: (seconds: number) => string;
      "onpiperun-zoom"?: (e: ZoomEvent) => void;
      "onpiperun-reset"?: (e: CustomEvent) => void;
    }
  >;
  "piperun-dialog": PiperunProps<
    PiperunDialog,
    {
      open?: boolean;
      label?: string;
      wide?: boolean;
      "close-label"?: string;
      "no-close"?: boolean;
      "no-scrim-close"?: boolean;
      sheet?: boolean;
      breakpoint?: number;
      "onpiperun-close"?: (e: CloseEvent) => void;
    }
  >;
  "piperun-disclosure": PiperunProps<
    PiperunDisclosure,
    { open?: boolean; ontoggle?: (e: ToggleEvent) => void }
  >;
  "piperun-empty": PiperunProps<PiperunEmpty, { loading?: boolean; delay?: number }>;
  "piperun-field": PiperunProps<
    PiperunField,
    {
      label?: string;
      hint?: string;
      error?: string;
      required?: boolean;
      "required-label"?: string;
    }
  >;
  "piperun-fieldset": PiperunProps<
    PiperunFieldset,
    { legend?: string; hint?: string; columns?: number | string }
  >;
  "piperun-file-icon": PiperunProps<
    PiperunFileIcon,
    { name?: string; type?: FileKind; open?: boolean; size?: number }
  >;
  "piperun-icon": PiperunProps<PiperunIcon, { name?: IconName; size?: number; label?: string }>;
  "piperun-markdown": PiperunProps<
    PiperunMarkdown,
    {
      source?: string;
      context?: MarkdownContext;
      labels?: Partial<MarkdownLabels>;
      inline?: boolean;
      breaks?: boolean;
      tiles?: string;
      signer?: ImageSigner;
      renderers?: Record<string, MarkdownRenderer>;
      snippets?: SnippetLoader;
      "onpiperun-rendered"?: (e: CustomEvent) => void;
    }
  >;
  "piperun-menu-sheet": PiperunProps<
    PiperunMenuSheet,
    {
      open?: boolean;
      label?: string;
      breakpoint?: number;
      top?: number;
      "account-first"?: boolean;
      "account-label"?: string;
      ontoggle?: (e: ToggleEvent) => void;
    }
  >;
  "piperun-menu-toggle": PiperunProps<
    PiperunMenuToggle,
    { for?: string; label?: string; breakpoint?: number }
  >;
  "piperun-app-shell": PiperunProps<
    PiperunAppShell,
    {
      label?: string;
      "menu-label"?: string;
      "more-label"?: string;
      "close-label"?: string;
      "new-label"?: string;
      "new-menu-label"?: string;
      breakpoint?: number;
      sticky?: "always" | "wide" | "none";
      "account-first"?: boolean;
      "account-label"?: string;
      open?: boolean;
      ontoggle?: (e: ToggleEvent) => void;
      "onpiperun-collapse"?: (e: CollapseEvent) => void;
    }
  >;
  "piperun-nav-tabs": PiperunProps<PiperunNavTabs, { label?: string; sticky?: boolean }>;
  "piperun-pager": PiperunProps<
    PiperunPager,
    {
      page?: number;
      pages?: number;
      label?: string;
      previous?: string;
      next?: string;
      summary?: string;
      "onpiperun-page"?: (e: PageEvent) => void;
    }
  >;
  "piperun-qr": PiperunProps<PiperunQr, { value?: string; label?: string; level?: QrLevel }>;
  "piperun-search": PiperunProps<
    PiperunSearch,
    {
      label?: string;
      "label-hidden"?: boolean;
      "clear-label"?: string;
      placeholder?: string;
      name?: string;
      value?: string;
      disabled?: boolean;
      autocomplete?: string;
      form?: string;
      oninput?: (e: InputEvent) => void;
      onchange?: (e: Event) => void;
    }
  >;
  "piperun-editor": PiperunProps<
    PiperunEditor,
    {
      name?: string;
      value?: string;
      label?: string;
      placeholder?: string;
      disabled?: boolean;
      readonly?: boolean;
      required?: boolean;
      mode?: Mode;
      "mode-key"?: string;
      "required-message"?: string;
      form?: string;
      oninput?: (e: Event) => void;
      onchange?: (e: Event) => void;
      onmodechange?: (e: CustomEvent<{ mode: Mode }>) => void;
    }
  >;
  "piperun-code-editor": PiperunProps<
    PiperunCodeEditor,
    {
      name?: string;
      value?: string;
      path?: string;
      label?: string;
      wrap?: boolean;
      disabled?: boolean;
      readonly?: boolean;
      required?: boolean;
      "required-message"?: string;
      form?: string;
      oninput?: (e: Event) => void;
      onchange?: (e: Event) => void;
    }
  >;
  "piperun-date-picker": PiperunProps<
    PiperunDatePicker,
    {
      name?: string;
      value?: string;
      min?: string;
      max?: string;
      disabled?: boolean;
      required?: boolean;
      placeholder?: string;
      breakpoint?: number;
      "first-day"?: number;
      "required-message"?: string;
      labels?: Partial<DatePickerLabels>;
      form?: string;
      oninput?: (e: Event) => void;
      onchange?: (e: Event) => void;
    }
  >;
  "piperun-select": PiperunProps<
    PiperunSelect,
    {
      name?: string;
      value?: string;
      disabled?: boolean;
      required?: boolean;
      placeholder?: string;
      searchable?: boolean;
      mono?: boolean;
      look?: SelectLook;
      tone?: SelectTone;
      breakpoint?: number;
      "filter-label"?: string;
      "filter-placeholder"?: string;
      "empty-label"?: string;
      "required-message"?: string;
      "close-label"?: string;
      form?: string;
      oninput?: (e: Event) => void;
      onchange?: (e: Event) => void;
    }
  >;
  "piperun-skeleton": PiperunProps<
    PiperunSkeleton,
    { lines?: number; shape?: SkeletonShape; delay?: number }
  >;
  "piperun-spark": PiperunProps<
    PiperunSpark,
    { values?: number[]; max?: number; limit?: number; color?: string; label?: string }
  >;
  "piperun-status": PiperunProps<
    PiperunStatus,
    { status?: string; shape?: "chip" | "box"; label?: string }
  >;
  "piperun-table": PiperunProps<
    PiperunTable,
    { keys?: string; more?: string; less?: string; "card-columns"?: number | string }
  >;
  "piperun-terminal": PiperunProps<
    PiperunTerminal,
    {
      label?: string;
      live?: boolean;
      scrollback?: number;
      "font-size"?: number;
      "screen-reader"?: boolean;
      labels?: Partial<TerminalLabels>;
      "onpiperun-terminal-data"?: (e: TerminalDataEvent) => void;
      "onpiperun-terminal-resize"?: (e: TerminalResizeEvent) => void;
    }
  >;
  "piperun-switch": PiperunProps<
    PiperunSwitch,
    {
      checked?: boolean;
      defaultChecked?: boolean;
      disabled?: boolean;
      required?: boolean;
      name?: string;
      value?: string;
      hint?: string;
      form?: string;
      oninput?: (e: Event) => void;
      onchange?: (e: Event) => void;
    }
  >;
  "piperun-flow": PiperunProps<
    PiperunFlow,
    {
      label?: string;
      direction?: FlowDirection;
      wheel?: "pan" | "zoom" | "page";
      "min-zoom"?: number;
      "max-zoom"?: number;
      readonly?: boolean;
      "no-controls"?: boolean;
      "no-grid"?: boolean;
      "start-key"?: string;
      "top-inset"?: number;
      edges?: FlowEdge[];
      selection?: FlowSelection;
      labels?: Partial<FlowLabels>;
      refuse?: PiperunFlow["refuse"];
      "onpiperun-flow-select"?: (e: FlowSelectEvent) => void;
      "onpiperun-flow-move"?: (e: FlowMoveEvent) => void;
      "onpiperun-flow-connect"?: (e: FlowConnectEvent) => void;
      "onpiperun-flow-delete"?: (e: FlowDeleteEvent) => void;
      "onpiperun-flow-layout"?: (e: FlowLayoutEvent) => void;
      "onpiperun-flow-open"?: (e: FlowOpenEvent) => void;
      "onpiperun-flow-viewport"?: (e: FlowViewportEvent) => void;
      "onpiperun-flow-change"?: (e: FlowChangeEvent) => void;
    }
  >;
  "piperun-flow-handle": PiperunProps<
    PiperunFlowHandle,
    {
      type?: "source" | "target";
      port?: string;
      side?: "start" | "end" | "top" | "bottom";
      label?: string;
      disabled?: boolean;
    }
  >;
  "piperun-flow-list": PiperunProps<
    PiperunFlowList,
    { for?: string; label?: string; flow?: PiperunFlow | null; labels?: Partial<FlowLabels> }
  >;
  "piperun-flow-panel": PiperunProps<
    PiperunFlowPanel,
    {
      open?: boolean;
      label?: string;
      "close-label"?: string;
      "no-close"?: boolean;
      breakpoint?: number;
      "onpiperun-close"?: (e: CustomEvent) => void;
    }
  >;
  "piperun-tabs": PiperunProps<
    PiperunTabs,
    { selected?: string; label?: string; "onpiperun-select"?: (e: SelectEvent) => void }
  >;
  "piperun-tooltip": PiperunProps<PiperunTooltip, { text?: string; delay?: number }>;
};
