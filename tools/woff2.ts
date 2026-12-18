// Reads a WOFF2 file's tables and repairs one fault the subset files carry:
// a STAT axis value naming a name record the subset dropped, which Firefox's
// font sanitiser reports ("STAT: Invalid nameID") before it discards the
// table. Only those name ids change; every other byte of every table stays.
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

type Entry = { tag: string; offset: number; length: number };
type Parsed = { data: Buffer; entries: Entry[]; directoryEnd: number };

const knownTags = [
  "cmap",
  "head",
  "hhea",
  "hmtx",
  "maxp",
  "name",
  "OS/2",
  "post",
  "cvt ",
  "fpgm",
  "glyf",
  "loca",
  "prep",
  "CFF ",
  "VORG",
  "EBDT",
  "EBLC",
  "gasp",
  "hdmx",
  "kern",
  "LTSH",
  "PCLT",
  "VDMX",
  "vhea",
  "vmtx",
  "BASE",
  "GDEF",
  "GPOS",
  "GSUB",
  "EBSC",
  "JSTF",
  "MATH",
  "CBDT",
  "CBLC",
  "COLR",
  "CPAL",
  "SVG ",
  "sbix",
  "acnt",
  "avar",
  "bdat",
  "bloc",
  "bsln",
  "cvar",
  "fdsc",
  "feat",
  "fmtx",
  "fvar",
  "gvar",
  "hsty",
  "just",
  "lcar",
  "mort",
  "morx",
  "opbd",
  "prop",
  "trak",
  "Zapf",
  "Silf",
  "Glat",
  "Gloc",
  "Feat",
  "Sill",
];

function base128(buf: Buffer, at: number): [number, number] {
  let v = 0;
  for (let i = 0; i < 5; i++) {
    const b = buf[at + i] ?? 0;
    v = v * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) return [v, at + i + 1];
  }
  throw new Error("woff2: bad UIntBase128");
}

// parse decompresses the file's table data and finds each table in it.
export function parse(file: Buffer): Parsed {
  if (file.toString("latin1", 0, 4) !== "wOF2") throw new Error("not a WOFF2 file");
  if (file.toString("latin1", 4, 8) === "ttcf") throw new Error("woff2: collections not handled");
  const numTables = file.readUInt16BE(12);
  const compressed = file.readUInt32BE(20);
  let at = 48;
  let offset = 0;
  const entries: Entry[] = [];
  for (let i = 0; i < numTables; i++) {
    const flags = file[at++] ?? 0;
    let tag = knownTags[flags & 0x3f];
    if ((flags & 0x3f) === 0x3f) {
      tag = file.toString("latin1", at, at + 4);
      at += 4;
    }
    if (!tag) throw new Error("woff2: unknown table tag");
    let length: number;
    [length, at] = base128(file, at);
    const version = flags >> 6;
    const transformed = tag === "glyf" || tag === "loca" ? version === 0 : version !== 0;
    if (transformed) [length, at] = base128(file, at);
    entries.push({ tag, offset, length });
    offset += length;
  }
  const data = brotliDecompressSync(file.subarray(at, at + compressed));
  if (data.length !== offset) throw new Error("woff2: table data length differs");
  return { data, entries, directoryEnd: at };
}

const table = (p: Parsed, tag: string): Buffer | null => {
  const e = p.entries.find((x) => x.tag === tag);
  return e ? p.data.subarray(e.offset, e.offset + e.length) : null;
};

// nameIds are the name ids the name table holds.
export function nameIds(p: Parsed): Set<number> {
  const name = table(p, "name");
  const ids = new Set<number>();
  if (!name) return ids;
  const count = name.readUInt16BE(2);
  for (let i = 0; i < count; i++) ids.add(name.readUInt16BE(6 + i * 12 + 6));
  return ids;
}

type StatRef = { at: number; id: number; axis: number; value: number | null };

// statNames are the name ids STAT names, with where each is in the table
// data: the axes', the axis values' (with a format 1 or 3 value's axis and
// position) and the elided fallback name.
export function statNames(p: Parsed): StatRef[] {
  const stat = table(p, "STAT");
  if (!stat) return [];
  const base = p.entries.find((e) => e.tag === "STAT")?.offset ?? 0;
  const refs: StatRef[] = [];
  const axisSize = stat.readUInt16BE(4);
  const axisCount = stat.readUInt16BE(6);
  const axesAt = stat.readUInt32BE(8);
  for (let i = 0; i < axisCount; i++) {
    const at = axesAt + i * axisSize + 4;
    refs.push({ at: base + at, id: stat.readUInt16BE(at), axis: i, value: null });
  }
  const valueCount = stat.readUInt16BE(12);
  const valuesAt = stat.readUInt32BE(14);
  for (let i = 0; i < valueCount; i++) {
    const v = valuesAt + stat.readUInt16BE(valuesAt + i * 2);
    const format = stat.readUInt16BE(v);
    const at = v + 6;
    const axis = format === 4 ? -1 : stat.readUInt16BE(v + 2);
    const value = format === 1 || format === 3 ? stat.readInt32BE(v + 8) / 65536 : null;
    refs.push({ at: base + at, id: stat.readUInt16BE(at), axis, value });
  }
  if (stat.readUInt16BE(2) >= 1) {
    refs.push({ at: base + 18, id: stat.readUInt16BE(18), axis: -1, value: null });
  }
  return refs;
}

// instanceName is the name id of the named instance at value on the axis
// STAT's axis index points to, the others at their defaults.
function instanceName(p: Parsed, axisIndex: number, value: number): number | null {
  const fvar = table(p, "fvar");
  const stat = table(p, "STAT");
  if (!fvar || !stat) return null;
  const tagAt = stat.readUInt32BE(8) + axisIndex * stat.readUInt16BE(4);
  const tag = stat.toString("latin1", tagAt, tagAt + 4);
  const axesAt = fvar.readUInt16BE(4);
  const axisCount = fvar.readUInt16BE(8);
  const axisSize = fvar.readUInt16BE(10);
  const instanceCount = fvar.readUInt16BE(12);
  const instanceSize = fvar.readUInt16BE(14);
  const axes = Array.from({ length: axisCount }, (_, i) => {
    const at = axesAt + i * axisSize;
    return { tag: fvar.toString("latin1", at, at + 4), def: fvar.readInt32BE(at + 8) / 65536 };
  });
  const k = axes.findIndex((a) => a.tag === tag);
  if (k < 0) return null;
  const instancesAt = axesAt + axisCount * axisSize;
  for (let i = 0; i < instanceCount; i++) {
    const at = instancesAt + i * instanceSize;
    const coords = axes.map((_, j) => fvar.readInt32BE(at + 4 + j * 4) / 65536);
    if (coords.every((c, j) => (j === k ? c === value : c === axes[j]?.def))) {
      return fvar.readUInt16BE(at);
    }
  }
  return null;
}

// repair points each STAT name id the name table lacks at the named
// instance's name for the same position, and returns the file written again,
// or null when nothing needed it. It throws when a missing name has no
// instance to take from.
export function repair(file: Buffer): Buffer | null {
  const p = parse(file);
  const have = nameIds(p);
  const missing = statNames(p).filter((r) => !have.has(r.id));
  if (missing.length === 0) return null;
  const data = Buffer.from(p.data);
  let delta = 0;
  for (const r of missing) {
    const to = r.value === null ? null : instanceName(p, r.axis, r.value);
    if (to === null || !have.has(to)) throw new Error(`STAT name ${r.id} has no stand-in`);
    data.writeUInt16BE(to, r.at);
    const stat = p.entries.find((e) => e.tag === "STAT");
    const inTable = r.at - (stat?.offset ?? 0);
    delta += (to - r.id) * (inTable % 4 === 0 ? 65536 : 1);
  }
  // The font's checksum counts STAT twice, its data and its directory
  // entry's checksum, so head's adjustment moves back by both.
  const head = p.entries.find((e) => e.tag === "head");
  if (head) {
    const at = head.offset + 8;
    data.writeUInt32BE((data.readUInt32BE(at) - 2 * delta + 2 ** 33) % 2 ** 32, at);
  }
  const packed = brotliCompressSync(data, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    },
  });
  if (file.readUInt32BE(28) !== 0 || file.readUInt32BE(40) !== 0) {
    throw new Error("woff2: metadata and private blocks not handled");
  }
  const body = Buffer.concat([file.subarray(0, p.directoryEnd), packed]);
  const out = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  out.writeUInt32BE(out.length, 8);
  out.writeUInt32BE(packed.length, 20);
  return out;
}
