import { define } from "./base";
import { PiperunDialog } from "./dialog";

// copyText puts text on the clipboard. Over plain http a browser has no
// clipboard API (an iPhone's Safari among them), and the API may refuse;
// then the text is copied from a hidden text area, selected in a way Safari
// on an iPhone accepts too. It rejects when neither works: offerText then
// shows the text for the reader to copy.
export async function copyText(text: string): Promise<void> {
  const api = window.isSecureContext ? navigator.clipboard : undefined;
  // The hidden area copies at once, within the press that asked for it: a
  // browser lets a page copy only then, so it goes first without the API.
  if (!api?.writeText) {
    if (copyFromArea(text)) return;
    throw new Error("the browser refused to copy");
  }
  try {
    await api.writeText(text);
  } catch {
    if (!copyFromArea(text)) throw new Error("the browser refused to copy");
  }
}

// selectAll selects the whole of a text area: select() alone selects
// nothing on an iPhone, setSelectionRange does.
export function selectAll(area: HTMLTextAreaElement): void {
  area.focus({ preventScroll: true });
  area.select();
  area.setSelectionRange(0, area.value.length);
}

function copyFromArea(text: string): boolean {
  if (typeof document.execCommand !== "function") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.setAttribute("aria-hidden", "true");
  area.tabIndex = -1;
  // Off to the side at the height the page is scrolled to, so selecting it
  // scrolls nothing, and at 16px so an iPhone doesn't zoom to it.
  area.style.cssText = `position:absolute;left:-9999px;top:${window.scrollY}px;font-size:16px;border:0;padding:0;margin:0;opacity:0`;
  document.body.append(area);
  const before = deepFocus();
  try {
    selectAll(area);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
    before?.focus?.({ preventScroll: true });
  }
}

// deepFocus is the focused element, inside shadow roots too, so the focus
// goes back to a button in one after the copy.
function deepFocus(): HTMLElement | null {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el instanceof HTMLElement ? el : null;
}

export type OfferLabels = {
  // title names the sheet; hint says why the text is shown and what to do.
  title: string;
  hint: string;
  close: string;
};

// offerText shows text the page couldn't copy in a dialog (a sheet on a
// phone), selected, so the reader copies it themselves. The dialog goes
// into into (the opener's root unless given) and is removed when it
// closes, and the focus goes back to opener.
export function offerText(
  text: string,
  labels: OfferLabels,
  opener: HTMLElement | null = null,
  into: Document | ShadowRoot | null = null,
): HTMLElement {
  const root = into ?? (opener?.getRootNode() as Document | ShadowRoot | undefined) ?? document;
  define("piperun-dialog", PiperunDialog);
  const dialog = document.createElement("piperun-dialog");
  dialog.setAttribute("label", labels.title);
  dialog.setAttribute("close-label", labels.close);
  dialog.setAttribute("sheet", "");
  dialog.className = "copy-sheet";
  // The heading is the sheet's title band. Its look is set here: the sheet
  // may sit inside a document whose own headings are large.
  const heading = document.createElement("h2");
  heading.textContent = labels.title;
  heading.style.cssText =
    "margin:0;padding-block:0;border:0;font:700 1rem/1.4 var(--type-sans);color:var(--fg)";
  const hint = document.createElement("p");
  hint.style.cssText = "margin:0;color:var(--muted)";
  hint.textContent = labels.hint;
  const area = document.createElement("textarea");
  area.readOnly = true;
  area.dir = "ltr";
  area.className = "mono";
  area.value = text;
  area.setAttribute("aria-label", labels.title);
  area.rows = Math.min(Math.max(text.split("\n").length, 2), 10);
  area.style.cssText =
    "width:100%;resize:none;font-size:max(16px,1em);padding:0.5rem;border:2px solid var(--muted);background:var(--bg);color:var(--fg);white-space:pre;overflow:auto";
  area.addEventListener("focus", () => selectAll(area));
  dialog.append(heading, hint, area);
  const host = root.nodeType === Node.DOCUMENT_NODE ? (root as Document).body : root;
  host.append(dialog);
  dialog.addEventListener("piperun-close", () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  dialog.show();
  requestAnimationFrame(() => selectAll(area));
  return dialog;
}
