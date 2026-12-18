// An extension's element mounted with asks tells the host whether it has
// anything to show: the host draws the mount's frame and heading only
// after it said yes, and takes them away again on a no.

// The event's name; its detail is true when the element has something to
// show, false when it has nothing.
export const showsEvent = "piperun-shows";

export type ShowsEvent = CustomEvent<boolean>;

// shows says whether el has anything to show. Call it once el is
// connected, and again each time the answer changes.
export function shows(el: HTMLElement, has: boolean): void {
  el.dispatchEvent(new CustomEvent(showsEvent, { detail: has, bubbles: true, composed: true }));
}

declare global {
  interface HTMLElementEventMap {
    "piperun-shows": ShowsEvent;
  }
}
