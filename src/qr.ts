import { Base } from "./base";

// A QR code encoder (ISO/IEC 18004), after Project Nayuki's QR Code
// generator (MIT): the text as one numeric, alphanumeric or UTF-8 byte
// segment, in the smallest version that holds it at the asked error
// correction, with the mask that scores the least penalty.

export type QrLevel = "L" | "M" | "Q" | "H";
export type QrCode = {
  // version is 1 to 40.
  version: number;
  // size is the side in modules, the quiet zone included.
  size: number;
  // data[y][x] is true for a dark module.
  data: boolean[][];
};

// Each level's row in the tables below, and its two bits in the format.
const levels: Record<QrLevel, number> = { L: 0, M: 1, Q: 2, H: 3 };
const formatBits = [1, 0, 3, 2];

// Error correction codewords per block, and blocks, by level and version.
const eccPerBlock = [
  [
    -1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30,
    30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  [
    -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28,
    28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
  ],
  [
    -1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30,
    30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  [
    -1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
];
const blockCount = [
  [
    -1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14,
    15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
  ],
  [
    -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23,
    25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
  ],
  [
    -1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34,
    34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68,
  ],
  [
    -1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35,
    37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81,
  ],
];

const alphanumeric = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

type Segment = { mode: number; count: [number, number, number]; chars: number; bits: number[] };

const push = (bits: number[], value: number, length: number) => {
  for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
};

// segment is the text in the smallest of the three modes that holds all of
// it; no text is no segment.
function segment(text: string): Segment | null {
  const bits: number[] = [];
  if (text === "") return null;
  if (/^[0-9]*$/.test(text)) {
    for (let i = 0; i < text.length; i += 3) {
      const part = text.slice(i, i + 3);
      push(bits, Number(part), part.length * 3 + 1);
    }
    return { mode: 0x1, count: [10, 12, 14], chars: text.length, bits };
  }
  if ([...text].every((c) => alphanumeric.includes(c))) {
    let i = 0;
    for (; i + 2 <= text.length; i += 2) {
      push(
        bits,
        alphanumeric.indexOf(text[i] ?? "") * 45 + alphanumeric.indexOf(text[i + 1] ?? ""),
        11,
      );
    }
    if (i < text.length) push(bits, alphanumeric.indexOf(text[i] ?? ""), 6);
    return { mode: 0x2, count: [9, 11, 13], chars: text.length, bits };
  }
  const bytes = new TextEncoder().encode(text);
  for (const b of bytes) push(bits, b, 8);
  return { mode: 0x4, count: [8, 16, 16], chars: bytes.length, bits };
}

const countBits = (s: Segment, version: number) =>
  s.count[version <= 9 ? 0 : version <= 26 ? 1 : 2];

function rawModules(version: number): number {
  let n = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    n -= (25 * align - 10) * align - 55;
    if (version >= 7) n -= 36;
  }
  return n;
}

const dataCodewords = (version: number, level: number) =>
  Math.floor(rawModules(version) / 8) -
  (eccPerBlock[level]?.[version] ?? 0) * (blockCount[level]?.[version] ?? 0);

// Reed-Solomon over GF(2^8) with the polynomial 0x11D.
function multiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function divisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = multiply(result[j] ?? 0, root);
      if (j + 1 < result.length) result[j] = (result[j] ?? 0) ^ (result[j + 1] ?? 0);
    }
    root = multiply(root, 0x02);
  }
  return result;
}

function remainder(data: number[], div: number[]): number[] {
  const result = div.map(() => 0);
  for (const b of data) {
    const factor = b ^ (result.shift() ?? 0);
    result.push(0);
    div.forEach((coef, i) => {
      result[i] = (result[i] ?? 0) ^ multiply(coef, factor);
    });
  }
  return result;
}

// interleave splits the data into blocks, adds each block's error
// correction, and takes the codewords a column of blocks at a time.
function interleave(data: number[], version: number, level: number): number[] {
  const blocks = blockCount[level]?.[version] ?? 1;
  const ecc = eccPerBlock[level]?.[version] ?? 0;
  const raw = Math.floor(rawModules(version) / 8);
  const short = blocks - (raw % blocks);
  const shortLength = Math.floor(raw / blocks);
  const div = divisor(ecc);
  const all: number[][] = [];
  for (let i = 0, k = 0; i < blocks; i++) {
    const dat = data.slice(k, k + shortLength - ecc + (i < short ? 0 : 1));
    k += dat.length;
    const block = [...dat, ...remainder(dat, div)];
    if (i < short) block.splice(shortLength - ecc, 0, -1);
    all.push(block);
  }
  const out: number[] = [];
  for (let i = 0; i < (all[0]?.length ?? 0); i++) {
    all.forEach((block, j) => {
      if (i !== shortLength - ecc || j >= short) out.push(block[i] ?? 0);
    });
  }
  return out;
}

// The eight mask patterns: a module flips where its pattern is true.
const masks: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

class Matrix {
  readonly size: number;
  readonly dark: boolean[][];
  readonly fixed: boolean[][];

  constructor(readonly version: number) {
    this.size = version * 4 + 17;
    this.dark = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.fixed = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
  }

  set(x: number, y: number, dark: boolean): void {
    const row = this.dark[y];
    const fixed = this.fixed[y];
    if (!row || !fixed) return;
    row[x] = dark;
    fixed[x] = true;
  }

  alignment(): number[] {
    if (this.version === 1) return [];
    const count = Math.floor(this.version / 7) + 2;
    const step = Math.floor((this.version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
    const out = [6];
    for (let pos = this.size - 7; out.length < count; pos -= step) out.splice(1, 0, pos);
    return out;
  }

  finder(x: number, y: number): void {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && xx < this.size && yy >= 0 && yy < this.size)
          this.set(xx, yy, d !== 2 && d !== 4);
      }
    }
  }

  format(level: number, mask: number): void {
    const data = ((formatBits[level] ?? 0) << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) this.set(8, i, bit(i));
    this.set(8, 7, bit(6));
    this.set(8, 8, bit(7));
    this.set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) this.set(this.size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.set(8, this.size - 15 + i, bit(i));
    this.set(8, this.size - 8, true);
  }

  functions(level: number): void {
    for (let i = 0; i < this.size; i++) {
      this.set(6, i, i % 2 === 0);
      this.set(i, 6, i % 2 === 0);
    }
    this.finder(3, 3);
    this.finder(this.size - 4, 3);
    this.finder(3, this.size - 4);
    const align = this.alignment();
    const n = align.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
        const cx = align[i] ?? 0;
        const cy = align[j] ?? 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            this.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }
    this.format(level, 0);
    if (this.version >= 7) {
      let rem = this.version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (this.version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) !== 0;
        const a = this.size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        this.set(a, b, dark);
        this.set(b, a, dark);
      }
    }
  }

  codewords(data: number[]): void {
    let i = 0;
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < this.size; v++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? this.size - 1 - v : v;
          const row = this.dark[y];
          if (!row || this.fixed[y]?.[x] || i >= data.length * 8) continue;
          row[x] = (((data[i >>> 3] ?? 0) >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
    }
  }

  mask(m: number): void {
    for (let y = 0; y < this.size; y++) {
      const row = this.dark[y];
      if (!row) continue;
      for (let x = 0; x < this.size; x++) {
        if (this.fixed[y]?.[x]) continue;
        if (masks[m]?.(x, y)) row[x] = !row[x];
      }
    }
  }

  penalty(): number {
    const n = this.size;
    let score = 0;
    const at = (x: number, y: number) => this.dark[y]?.[x] ?? false;
    for (const horizontal of [true, false]) {
      for (let a = 0; a < n; a++) {
        let color = false;
        let run = 0;
        const history = [0, 0, 0, 0, 0, 0, 0];
        for (let b = 0; b < n; b++) {
          const dark = horizontal ? at(b, a) : at(a, b);
          if (dark === color) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score++;
          } else {
            this.#addHistory(run, history);
            if (!color) score += this.#finderLike(history) * 40;
            color = dark;
            run = 1;
          }
        }
        score += this.#finderTerminate(color, run, history) * 40;
      }
    }
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const c = at(x, y);
        if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) score += 3;
      }
    }
    let dark = 0;
    for (const row of this.dark) for (const d of row) if (d) dark++;
    const total = n * n;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    return score + k * 10;
  }

  #finderLike(h: number[]): number {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0] = h;
    const core = b > 0 && c === b && d === b * 3 && e === b && f === b;
    return (core && a >= b * 4 && g >= b ? 1 : 0) + (core && g >= b * 4 && a >= b ? 1 : 0);
  }

  #finderTerminate(color: boolean, run: number, h: number[]): number {
    let r = run;
    if (color) {
      this.#addHistory(r, h);
      r = 0;
    }
    r += this.size;
    this.#addHistory(r, h);
    return this.#finderLike(h);
  }

  #addHistory(run: number, h: number[]): void {
    let r = run;
    if (h[0] === 0) r += this.size;
    h.pop();
    h.unshift(r);
  }
}

// qrCode encodes text at the error correction level (M unless given), with
// a quiet zone of border modules (4 unless given) around it.
export function qrCode(text: string, options: { level?: QrLevel; border?: number } = {}): QrCode {
  const level = levels[options.level ?? "M"];
  const seg = segment(text);
  const fits = (version: number) =>
    !seg ||
    (seg.chars < 2 ** countBits(seg, version) &&
      4 + countBits(seg, version) + seg.bits.length <= dataCodewords(version, level) * 8);
  let version = 1;
  while (version <= 40 && !fits(version)) version++;
  if (version > 40) throw new RangeError("qrCode: the text is too long for a QR code");
  const bits: number[] = [];
  if (seg) {
    push(bits, seg.mode, 4);
    push(bits, seg.chars, countBits(seg, version));
    bits.push(...seg.bits);
  }
  const capacity = dataCodewords(version, level) * 8;
  push(bits, 0, Math.min(4, capacity - bits.length));
  push(bits, 0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(bits, pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(bits.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));
  }

  const m = new Matrix(version);
  m.functions(level);
  m.codewords(interleave(data, version, level));
  let best = 0;
  let least = Number.POSITIVE_INFINITY;
  for (let k = 0; k < 8; k++) {
    m.mask(k);
    m.format(level, k);
    const p = m.penalty();
    if (p < least) {
      best = k;
      least = p;
    }
    m.mask(k);
  }
  m.mask(best);
  m.format(level, best);

  const border = Math.max(0, Math.floor(options.border ?? 4));
  const size = m.size + border * 2;
  const out = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => m.dark[y - border]?.[x - border] ?? false),
  );
  return { version, size, data: out };
}

const css = `
:host { display: inline-block; width: 12rem; aspect-ratio: 1; forced-color-adjust: none; }
svg { width: 100%; height: 100%; }
`;

// <piperun-qr label="Scan to add the account"> with its value set as a
// property: a QR code of the value, drawn in the page, so a secret in it
// never goes to an image service. Dark modules on white with the quiet
// zone, in both themes and forced colours, since many cameras can't read a
// code drawn light on dark. level sets the error correction (M); the width
// is the element's (12rem unless set). The value attribute works too, but
// leaves the value in the page's markup.
export class PiperunQr extends Base {
  static observedAttributes = ["value", "label", "level"];
  #value: string | null = null;

  constructor() {
    super(css);
  }

  get value(): string {
    return this.#value ?? this.getAttribute("value") ?? "";
  }
  set value(v: string) {
    this.#value = String(v ?? "");
    this.render();
  }

  protected render(): void {
    const label = this.getAttribute("label");
    this.setAttribute("role", "img");
    if (label) this.setAttribute("aria-label", label);
    else this.removeAttribute("aria-label");
    const value = this.value;
    if (!value) {
      this.root.replaceChildren();
      return;
    }
    const lv = this.getAttribute("level");
    const level: QrLevel = lv === "L" || lv === "Q" || lv === "H" ? lv : "M";
    const qr = qrCode(value, { level });
    let d = "";
    qr.data.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (dark) d += `M${x} ${y}h1v1h-1z`;
      });
    });
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${qr.size} ${qr.size}`);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("aria-hidden", "true");
    const ground = document.createElementNS(ns, "rect");
    ground.setAttribute("width", String(qr.size));
    ground.setAttribute("height", String(qr.size));
    ground.setAttribute("fill", "#fff");
    const modules = document.createElementNS(ns, "path");
    modules.setAttribute("d", d);
    modules.setAttribute("fill", "#000");
    svg.append(ground, modules);
    this.root.replaceChildren(svg);
  }
}
