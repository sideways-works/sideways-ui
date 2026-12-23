import tokensCSS from "../tokens.css?raw";
import { define } from "./base";
import { PiperunButton } from "./button";
import { PiperunChart } from "./chart";
import { PiperunCodeEditor } from "./code-editor";
import { PiperunDatePicker } from "./date-picker";
import { PiperunDialog } from "./dialog";
import { PiperunDisclosure } from "./disclosure";
import { PiperunEditor } from "./editor";
import { PiperunEmpty } from "./empty";
import { PiperunField } from "./field";
import { PiperunFieldset } from "./fieldset";
import { PiperunFileIcon } from "./file-icon";
import { PiperunIcon } from "./icon";
import { PiperunMarkdown } from "./markdown";
import { PiperunMenuSheet, PiperunMenuToggle } from "./menu";
import { PiperunNavTabs } from "./nav-tabs";
import { PiperunPager } from "./pager";
import { PiperunQr } from "./qr";
import { PiperunSearch } from "./search";
import { PiperunSelect } from "./select";
import { PiperunAppShell } from "./shell";
import { PiperunSkeleton } from "./skeleton";
import { PiperunSpark } from "./spark";
import { PiperunStatus } from "./status";
import { PiperunSwitch } from "./switch";
import { PiperunTable } from "./table";
import { PiperunTabs } from "./tabs";
import { PiperunTerminal } from "./terminal";
import { PiperunTooltip } from "./tooltip";

export { adopt, define } from "./base";
export type { ButtonVariant } from "./button";
export type { Line, ZoomEvent } from "./chart";
export { copyText, type OfferLabels, offerText } from "./clipboard";
export {
  type DatePickerLabels,
  datePickerLabels,
  firstDayOf,
} from "./date-picker";
export type { CloseEvent } from "./dialog";
export {
  type Command as EditorCommand,
  type EditorLabels,
  editorLabels,
  type Format as EditorFormat,
  type Mode as EditorMode,
  type Provider as EditorProvider,
  type Providers as EditorProviders,
  type RepositoryProvider as EditorRepositoryProvider,
  type Suggestion as EditorSuggestion,
  type Upload as EditorUpload,
} from "./editor";
export { type FileIcon, type FileKind, fileIcon } from "./file-icon";
export { type Fit, fitBar } from "./fit";
export { flips, type IconName, iconAliases, iconNames } from "./icons";
export { type Look, look, statuses, succeeded } from "./looks";
export {
  type Forge,
  fetchSigner,
  forgeOf,
  type ImageSigner,
  type MarkdownContext,
  type MarkdownItems,
  type MarkdownLabels,
  type MarkdownRenderer,
  type MarkdownTheme,
  type OutlineEntry,
  type Permalink,
  type Snippet,
  type SnippetLoader,
} from "./markdown";
export type { PageEvent } from "./pager";
export { type QrCode, type QrLevel, qrCode } from "./qr";
export type { SelectLook, SelectTone } from "./select";
export type { CollapseEvent } from "./shell";
export { type ShowsEvent, shows, showsEvent } from "./shows";
export type { SkeletonShape } from "./skeleton";
export {
  type Fold as TableFold,
  keysOf as tableKeys,
  label as labelTable,
  stackCSS,
} from "./table";
export type { SelectEvent } from "./tabs";
export type { TerminalDataEvent, TerminalResizeEvent } from "./terminal";
export {
  keyData as terminalKeyData,
  type TerminalKey,
  type TerminalLabels,
  terminalLabels,
} from "./terminal/keys";
export {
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
};

// The custom properties tokens.css defines, for passing a page's values on.
export const tokens: string[] = [
  ...new Set([...tokensCSS.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1] ?? "")),
];

// tokenValues are the tokens' values on root as computed now, for the
// page's current theme and language: what a host hands a plugin's frame as
// its context's tokens. Read them again after the theme changes.
export function tokenValues(root: Element = document.documentElement): Record<string, string> {
  const style = getComputedStyle(root);
  const values: Record<string, string> = {};
  for (const name of tokens) {
    const value = style.getPropertyValue(name).trim();
    if (value) values[name] = value;
  }
  return values;
}

export const elements = {
  "piperun-button": PiperunButton,
  "piperun-chart": PiperunChart,
  "piperun-code-editor": PiperunCodeEditor,
  "piperun-date-picker": PiperunDatePicker,
  "piperun-dialog": PiperunDialog,
  "piperun-disclosure": PiperunDisclosure,
  "piperun-editor": PiperunEditor,
  "piperun-empty": PiperunEmpty,
  "piperun-field": PiperunField,
  "piperun-fieldset": PiperunFieldset,
  "piperun-file-icon": PiperunFileIcon,
  "piperun-icon": PiperunIcon,
  "piperun-markdown": PiperunMarkdown,
  "piperun-menu-sheet": PiperunMenuSheet,
  "piperun-menu-toggle": PiperunMenuToggle,
  "piperun-app-shell": PiperunAppShell,
  "piperun-nav-tabs": PiperunNavTabs,
  "piperun-pager": PiperunPager,
  "piperun-qr": PiperunQr,
  "piperun-search": PiperunSearch,
  "piperun-select": PiperunSelect,
  "piperun-skeleton": PiperunSkeleton,
  "piperun-spark": PiperunSpark,
  "piperun-status": PiperunStatus,
  "piperun-switch": PiperunSwitch,
  "piperun-table": PiperunTable,
  "piperun-tabs": PiperunTabs,
  "piperun-terminal": PiperunTerminal,
  "piperun-tooltip": PiperunTooltip,
} as const;

declare global {
  interface HTMLElementTagNameMap {
    "piperun-button": PiperunButton;
    "piperun-chart": PiperunChart;
    "piperun-code-editor": PiperunCodeEditor;
    "piperun-date-picker": PiperunDatePicker;
    "piperun-dialog": PiperunDialog;
    "piperun-disclosure": PiperunDisclosure;
    "piperun-editor": PiperunEditor;
    "piperun-empty": PiperunEmpty;
    "piperun-field": PiperunField;
    "piperun-fieldset": PiperunFieldset;
    "piperun-file-icon": PiperunFileIcon;
    "piperun-icon": PiperunIcon;
    "piperun-markdown": PiperunMarkdown;
    "piperun-menu-sheet": PiperunMenuSheet;
    "piperun-menu-toggle": PiperunMenuToggle;
    "piperun-app-shell": PiperunAppShell;
    "piperun-nav-tabs": PiperunNavTabs;
    "piperun-pager": PiperunPager;
    "piperun-qr": PiperunQr;
    "piperun-search": PiperunSearch;
    "piperun-select": PiperunSelect;
    "piperun-skeleton": PiperunSkeleton;
    "piperun-spark": PiperunSpark;
    "piperun-status": PiperunStatus;
    "piperun-switch": PiperunSwitch;
    "piperun-table": PiperunTable;
    "piperun-tabs": PiperunTabs;
    "piperun-terminal": PiperunTerminal;
    "piperun-tooltip": PiperunTooltip;
  }
}

for (const [name, ctor] of Object.entries(elements)) define(name, ctor);
