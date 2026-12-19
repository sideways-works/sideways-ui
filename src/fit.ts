// A fraction of a pixel of slack, for widths the browser rounds.
const slack = 0.5;

export type Fit = {
  // The entries shown in the bar, by index, in their order.
  shown: number[];
  // Whether More shows: something overflowed, or it holds pages anyway.
  more: boolean;
  // Whether even the least the bar shows (the current entry and More)
  // doesn't fit.
  short: boolean;
};

// fitBar keeps the entries that fit from the start, in widths' order, and
// the rest go under More from the end. The current entry (active) is
// always shown: room is kept for it, and it takes the last place when it
// comes later. forced is a More that shows whatever fits, because it
// holds pages of its own.
export function fitBar({
  widths,
  room,
  more,
  forced = false,
  active = -1,
}: {
  widths: number[];
  room: number;
  more: number;
  forced?: boolean;
  active?: number;
}): Fit {
  const all = widths.map((_, i) => i);
  const total = widths.reduce((a, w) => a + w, 0);
  if (!forced && total <= room + slack) return { shown: all, more: false, short: false };
  const left = room - more;
  if (forced && total <= left + slack) return { shown: all, more: true, short: false };

  const own = active >= 0 && active < widths.length ? (widths[active] ?? 0) : 0;
  const shown: number[] = [];
  let used = 0;
  for (const i of all) {
    const w = widths[i] ?? 0;
    // Room is kept for the current entry until it comes.
    const keep = active > i ? own : 0;
    if (used + w + keep > left + slack) break;
    shown.push(i);
    used += w;
  }
  if (active >= 0 && active < widths.length && !shown.includes(active)) {
    shown.push(active);
    used += own;
  }
  const least = (active >= 0 ? own : (widths[0] ?? 0)) + more;
  return { shown, more: true, short: least > room + slack || used > left + slack };
}
