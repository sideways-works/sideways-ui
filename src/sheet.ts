// What dialogs and sheets share: what takes the focus, when a screen gets a
// sheet, a tap on the shade around a box, and a handle that drags a sheet
// down to close it.

// focusable finds what Tab reaches, the elements' own controls included.
export const focusable =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), piperun-button:not([disabled]), piperun-search, piperun-select:not([disabled])';

// deepActive is the focused element, looked for inside shadow roots too.
export const deepActive = (): Element | null => {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
};

// slotted is what a slot shows: the elements given to it, and through a
// slot given to it, the elements given to that one.
export const slotted = (slot: HTMLSlotElement | null): Element[] =>
  slot?.assignedElements({ flatten: true }) ?? [];

// focusablesIn is what el holds that takes the focus, in order, through
// the slots it holds as well.
export const focusablesIn = (el: Element): HTMLElement[] => {
  const found: HTMLElement[] = [];
  if (el instanceof HTMLElement && el.matches(focusable)) found.push(el);
  for (const n of el.querySelectorAll<HTMLElement>(`${focusable}, slot`)) {
    if (n instanceof HTMLSlotElement) {
      for (const s of slotted(n)) found.push(...focusablesIn(s));
    } else found.push(n);
  }
  return found;
};

// firstFocusable is the first of els, or of what they hold, that takes the
// focus and is shown.
export function firstFocusable(els: Iterable<Element>): HTMLElement | null {
  for (const el of els) {
    const found = [
      ...(el.matches(focusable) ? [el] : []),
      ...el.querySelectorAll<HTMLElement>(focusable),
    ];
    for (const f of found) {
      if (f instanceof HTMLElement && !f.closest("[hidden], [inert]")) return f;
    }
  }
  return null;
}

// narrow is a touch screen, or a screen narrower than the element's
// breakpoint (768 pixels unless set): there a list or a dialog opens as a
// sheet from the bottom.
export function narrow(el: Element): boolean {
  const v = Number(el.getAttribute("breakpoint") ?? Number.NaN);
  const bp = Number.isFinite(v) && v > 0 ? v : 768;
  return coarse() || window.innerWidth < bp;
}

export const coarse = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

// onShadeTap calls close for a tap on shade itself (not on what it holds)
// outside box. It counts only when the press started there too, so a text
// selection dragged out of the box, or a press on a list's own shade inside
// it, doesn't close anything.
export function onShadeTap(shade: HTMLElement, box: () => Element | null, close: () => void): void {
  const outside = (e: MouseEvent): boolean => {
    if (e.composedPath()[0] !== shade) return false;
    const r = box()?.getBoundingClientRect();
    if (!r) return true;
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressed = false;
  shade.addEventListener("pointerdown", (e) => {
    pressed = outside(e);
  });
  shade.addEventListener("click", (e) => {
    const tap = pressed && outside(e);
    pressed = false;
    if (tap) close();
  });
}

// dragToClose lets handle drag box down: let go past a quarter of the box's
// height it calls close, short of that the box springs back. The box moves
// by --sheet-drag; while dragged it carries data-dragging.
export function dragToClose(
  handle: HTMLElement,
  box: HTMLElement,
  close: () => void,
  can: () => boolean,
): void {
  let from: number | null = null;
  let moved = 0;
  const reset = () => {
    from = null;
    moved = 0;
    box.style.removeProperty("--sheet-drag");
    box.removeAttribute("data-dragging");
  };
  handle.addEventListener("pointerdown", (e) => {
    if (!can() || e.button !== 0) return;
    from = e.clientY;
    moved = 0;
    box.setAttribute("data-dragging", "");
    handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  handle.addEventListener("pointermove", (e) => {
    if (from === null) return;
    moved = Math.max(0, e.clientY - from);
    box.style.setProperty("--sheet-drag", `${moved}px`);
  });
  handle.addEventListener("pointerup", () => {
    if (from === null) return;
    const far = moved > box.getBoundingClientRect().height / 4;
    reset();
    if (far) close();
  });
  handle.addEventListener("pointercancel", reset);
}
