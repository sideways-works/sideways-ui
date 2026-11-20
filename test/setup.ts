// happy-dom draws nothing: a canvas gets a 2D context that only measures.
const noop = () => {};
const context = new Proxy(
  { measureText: (s: string) => ({ width: s.length * 6 }), canvas: null },
  { get: (t, k) => (k in t ? t[k as keyof typeof t] : noop), set: () => true },
);
HTMLCanvasElement.prototype.getContext = (() => context) as never;
