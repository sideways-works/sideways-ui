import { type Extension, RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  tooltips,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

// Each line with a letter in it takes its direction from its first strong
// character (dir=auto), so a Hebrew line in an English page runs right to
// left and an English one in a Hebrew page left to right. A line with no
// letter (empty, numbers, punctuation) follows the page. The editor reads
// each line's direction for the caret (perLineTextDirection).
const auto = Decoration.line({ attributes: { dir: "auto" } });
const letter = /\p{L}/u;

function directions(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  let last = -1;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = view.state.doc.lineAt(pos);
      if (line.from > last && letter.test(line.text)) b.add(line.from, line.from, auto);
      last = line.from;
      pos = line.to + 1;
    }
  }
  return b.finish();
}

const lineDirection = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = directions(view);
    }
    update(u: ViewUpdate): void {
      if (u.docChanged || u.viewportChanged) this.decorations = directions(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);

// card is the stretch of the window the editor's card spans: lists such
// as the @ completions stay inside it, in either direction.
function card(view: EditorView): { left: number; right: number; top: number; bottom: number } {
  const doc = view.dom.ownerDocument.documentElement;
  const box = (view.dom.closest("[part=box]") ?? view.dom).getBoundingClientRect();
  return {
    left: Math.max(0, box.left),
    right: Math.min(doc.clientWidth, box.right),
    top: 0,
    bottom: doc.clientHeight,
  };
}

// fit keeps --md-tip-width at the card's width, the widest a list may be,
// so one never runs past the card's edge.
const fit = ViewPlugin.fromClass(
  class {
    constructor(readonly view: EditorView) {
      this.measure();
      view.dom.ownerDocument.defaultView?.addEventListener("resize", this.measure);
    }
    update(u: ViewUpdate): void {
      if (u.geometryChanged) this.measure();
    }
    measure = (): void => {
      this.view.requestMeasure({
        key: this,
        read: (v) => card(v),
        write: (space, v) => {
          v.dom.style.setProperty("--md-tip-width", `${Math.max(0, space.right - space.left)}px`);
        },
      });
    };
    destroy(): void {
      this.view.dom.ownerDocument.defaultView?.removeEventListener("resize", this.measure);
    }
  },
);

export function layout(): Extension {
  return [lineDirection, fit, tooltips({ tooltipSpace: card })];
}
