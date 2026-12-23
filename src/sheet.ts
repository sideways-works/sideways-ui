// What dialogs and sheets share: what takes the focus, when a screen gets a
// sheet, a tap on the shade around a box, and a handle that drags a sheet
// down to close it.

// focusable finds what Tab reaches, the elements' own controls included.
export const focusable =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), piperun-button:not([disabled]), piperun-search, piperun-select:not([disabled]), piperun-date-picker:not([disabled]), piperun-switch:not([disabled])';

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

// A drag closes a sheet let go past this share of its height, or flicked
// down faster than this many pixels a millisecond over its last 100 ms;
// it then slides the rest of the way out in slideOut milliseconds.
const far = 0.25;
const flick = 0.5;
const flickWindow = 100;
const slideOut = 160;

// What a press may land on without starting a pull on a sheet's content.
const controls =
  'button, a[href], input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="button"], piperun-button, piperun-select, piperun-search, piperun-editor, piperun-code-editor, piperun-date-picker';

const reduced = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export type DragToClose = {
  // box is what moves: it reads --sheet-drag and carries data-dragging
  // while dragged.
  box: HTMLElement;
  // grips start a drag wherever they are pressed (bar a control in them):
  // the handle and the sheet's title band.
  grips: () => (Element | null | undefined)[];
  // scroller is the sheet's content: a finger pulling it down while it is
  // at its top drags the sheet, as native sheets do. box unless given.
  scroller?: HTMLElement;
  close: () => void;
  // can says whether the sheet drags now (it is a sheet, and may close).
  can: () => boolean;
};

// dragToClose lets a sheet be dragged down to close: from its grips with
// any pointer, and by a finger pulling its content down from the top. Let
// go past a quarter of its height, or flicked down, it slides out and
// close is called; short of that it springs back. iOS Safari takes a drag
// in a box that scrolls for a scroll and cancels the pointer, so the
// touches that drag are held from the browser.
export function dragToClose({ box, grips, scroller = box, close, can }: DragToClose): void {
  type Drag = {
    from: number;
    moved: number;
    trail: { y: number; t: number }[];
    pointer?: number;
    touch?: number;
  };
  let drag: Drag | null = null;
  let closing = false;
  // a touch on content waits for its first move to say which way it goes
  let pending: { x: number; y: number; id: number } | null = null;
  // a touch that began on a grip: its moves are held from the browser
  let gripTouch: number | null = null;

  // within: what the event's path holds inside the box, innermost first.
  const within = (e: Event): Element[] => {
    const path = e.composedPath();
    const at = path.indexOf(box);
    return (at < 0 ? [] : path.slice(0, at)).filter((n): n is Element => n instanceof Element);
  };
  const control = (els: Element[]) => els.some((el) => el.matches(controls));
  const onGrip = (els: Element[]) => {
    const g = grips();
    return els.some((el) => g.includes(el)) && !control(els);
  };
  const atTop = (els: Element[]) =>
    scroller.scrollTop <= 0 && !els.some((el) => el !== scroller && el.scrollTop > 0);

  const start = (y: number, ids: Pick<Drag, "pointer" | "touch">) => {
    drag = { from: y, moved: 0, trail: [{ y, t: performance.now() }], ...ids };
    box.setAttribute("data-dragging", "");
  };
  const move = (y: number) => {
    if (!drag) return;
    drag.moved = Math.max(0, y - drag.from);
    const now = performance.now();
    drag.trail = [...drag.trail.filter((p) => now - p.t < flickWindow), { y, t: now }];
    box.style.setProperty("--sheet-drag", `${drag.moved}px`);
  };
  const end = (cancelled: boolean) => {
    const d = drag;
    drag = null;
    if (!d) return;
    // Only the last moments count: a finger that stopped before letting go
    // didn't flick.
    const now = performance.now();
    const recent = d.trail.filter((p) => now - p.t < flickWindow);
    const first = recent[0];
    const last = recent[recent.length - 1];
    const speed = first && last && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
    const height = box.getBoundingClientRect().height;
    const shut = !cancelled && (d.moved > height * far || (speed > flick && d.moved > 16));
    box.removeAttribute("data-dragging");
    if (!shut) {
      // without data-dragging the sheet's transition springs it back
      box.style.removeProperty("--sheet-drag");
      return;
    }
    const done = () => {
      closing = false;
      close();
      box.style.removeProperty("--sheet-drag");
    };
    if (reduced()) return done();
    closing = true;
    box.style.setProperty("--sheet-drag", `${height}px`);
    setTimeout(done, slideOut);
  };

  box.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || drag || closing || !can() || !onGrip(within(e))) return;
    e.preventDefault();
    start(e.clientY, { pointer: e.pointerId });
    try {
      box.setPointerCapture(e.pointerId);
    } catch {
      // a pointer the browser doesn't know (made up in a test) can't be captured
    }
  });
  box.addEventListener("pointermove", (e) => {
    if (drag && drag.pointer === e.pointerId) move(e.clientY);
  });
  const pointerEnd = (e: PointerEvent) => {
    if (drag && drag.pointer === e.pointerId) end(e.type === "pointercancel");
  };
  box.addEventListener("pointerup", pointerEnd);
  box.addEventListener("pointercancel", pointerEnd);
  // a pointer let go where the page can't see it springs the sheet back
  box.addEventListener("lostpointercapture", (e) => {
    if (drag && drag.pointer === e.pointerId) end(true);
  });

  const held = { passive: false };
  box.addEventListener(
    "touchstart",
    (e) => {
      pending = null;
      gripTouch = null;
      const t = e.changedTouches[0];
      if (!t || e.touches.length !== 1 || closing || !can()) return;
      const els = within(e);
      if (onGrip(els)) gripTouch = t.identifier;
      else if (!control(els) && atTop(els))
        pending = { x: t.clientX, y: t.clientY, id: t.identifier };
    },
    held,
  );
  box.addEventListener(
    "touchmove",
    (e) => {
      const t = [...e.changedTouches].find(
        (c) =>
          c.identifier === gripTouch ||
          c.identifier === pending?.id ||
          c.identifier === drag?.touch,
      );
      if (!t) return;
      if (t.identifier === gripTouch) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (pending && t.identifier === pending.id) {
        const p = pending;
        pending = null;
        const dy = t.clientY - p.y;
        // only a pull down, more down than sideways, on content at its top
        if (dy <= 0 || Math.abs(t.clientX - p.x) > dy || scroller.scrollTop > 0 || drag) return;
        start(p.y, { touch: t.identifier });
      }
      if (drag && drag.touch === t.identifier) {
        if (e.cancelable) e.preventDefault();
        move(t.clientY);
      }
    },
    held,
  );
  const touchEnd = (e: TouchEvent) => {
    for (const t of e.changedTouches) {
      if (t.identifier === gripTouch) gripTouch = null;
      if (t.identifier === pending?.id) pending = null;
      if (drag && t.identifier === drag.touch) end(e.type === "touchcancel");
    }
  };
  box.addEventListener("touchend", touchEnd);
  box.addEventListener("touchcancel", touchEnd);
}
