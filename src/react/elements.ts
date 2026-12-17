import type { DetailedHTMLProps, HTMLAttributes } from "react";
import type { ButtonVariant } from "../button";
import type { Line, ZoomEvent } from "../chart";
import type { CloseEvent } from "../dialog";
import type { IconName } from "../icons";
import type {
  PiperunButton,
  PiperunChart,
  PiperunDialog,
  PiperunEmpty,
  PiperunField,
  PiperunIcon,
  PiperunMarkdown,
  PiperunPager,
  PiperunSpark,
  PiperunStatus,
  PiperunTable,
  PiperunTabs,
} from "../index";
import type { ImageSigner, MarkdownContext, MarkdownLabels } from "../markdown";
import type { PageEvent } from "../pager";
import type { SelectEvent } from "../tabs";

// Props of a piperun element in JSX: the element's own attributes and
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
      disabled?: boolean;
      pressed?: boolean | null;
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
      "onpiperun-close"?: (e: CloseEvent) => void;
    }
  >;
  "piperun-empty": PiperunProps<PiperunEmpty, { loading?: boolean; delay?: number }>;
  "piperun-field": PiperunProps<PiperunField, { label?: string; hint?: string; error?: string }>;
  "piperun-icon": PiperunProps<PiperunIcon, { name?: IconName; size?: number }>;
  "piperun-markdown": PiperunProps<
    PiperunMarkdown,
    {
      source?: string;
      context?: MarkdownContext;
      labels?: Partial<MarkdownLabels>;
      inline?: boolean;
      signer?: ImageSigner;
      "onpiperun-rendered"?: (e: CustomEvent) => void;
    }
  >;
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
  "piperun-spark": PiperunProps<
    PiperunSpark,
    { values?: number[]; max?: number; limit?: number; color?: string; label?: string }
  >;
  "piperun-status": PiperunProps<
    PiperunStatus,
    { status?: string; shape?: "chip" | "box"; label?: string }
  >;
  "piperun-table": PiperunProps<PiperunTable, { keys?: string; more?: string; less?: string }>;
  "piperun-tabs": PiperunProps<
    PiperunTabs,
    { selected?: string; label?: string; "onpiperun-select"?: (e: SelectEvent) => void }
  >;
};
