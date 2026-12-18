import { encode } from "uqr";
import { describe, expect, it } from "vitest";
import { qrCode } from "../src/index";
import type { QrLevel } from "../src/qr";

const levels: QrLevel[] = ["L", "M", "Q", "H"];

// A text of n characters drawn from chars, the same every run.
const text = (chars: string, n: number) =>
  Array.from({ length: n }, (_, i) => chars[(i * 7 + 3) % chars.length]).join("");

// Texts in each mode, from one character to the largest QR codes.
const samples = [
  "",
  "1",
  "0123456789",
  text("0123456789", 7089),
  "HELLO WORLD",
  "A",
  text("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 $%*+-./:", 1200),
  "https://example.com/",
  "otpauth://totp/Example:mara@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example",
  "Grüße, שלום, こんにちは",
  ...[17, 32, 77, 151, 300, 600, 1000, 1500, 2331].map((n) =>
    text("abcdefghijklmnopqrstuvwxyz-_/", n),
  ),
];

// The cross-checks encode every version twice: slow on a loaded machine.
describe("qrCode", () => {
  it("draws what a reference encoder draws, in every mode, level and size", () => {
    let versions = new Set<number>();
    for (const level of levels) {
      for (const sample of samples) {
        let want: ReturnType<typeof encode>;
        try {
          want = encode(sample, { ecc: level, border: 4 });
        } catch {
          expect(() => qrCode(sample, { level }), `${level} ${sample.length}`).toThrow(RangeError);
          continue;
        }
        const got = qrCode(sample, { level });
        expect(got.version, `${level} ${sample.length}`).toBe(want.version);
        expect(got.size).toBe(want.size);
        expect(got.data, `${level} ${sample.slice(0, 20)}`).toEqual(want.data);
        versions = new Set([...versions, got.version]);
      }
    }
    // The samples reach small, middle and the largest versions.
    expect(Math.min(...versions)).toBe(1);
    expect(Math.max(...versions)).toBe(40);
  }, 20_000);

  it("fills every version to its capacity at the middle level", () => {
    // The most bytes each version holds at M, from the standard's table.
    const capacity = [
      14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666,
      711, 779, 857, 911, 997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911,
      1989, 2099, 2213, 2331,
    ];
    capacity.forEach((n, i) => {
      const sample = text("abcdefghijklmnopqrstuvwxyz", n);
      const got = qrCode(sample);
      expect(got.version, `${n} bytes`).toBe(i + 1);
      expect(got.data, `version ${i + 1}`).toEqual(encode(sample, { ecc: "M", border: 4 }).data);
    });
  }, 20_000);

  it("keeps a quiet zone of the asked width", () => {
    const qr = qrCode("A", { border: 2 });
    expect(qr.size).toBe(21 + 4);
    expect(qr.data[0]?.every((d) => !d)).toBe(true);
    expect(qr.data[2]?.[2]).toBe(true);
  });

  it("refuses a text too long for any QR code", () => {
    expect(() => qrCode("x".repeat(3000), { level: "H" })).toThrow(RangeError);
  });
});

describe("piperun-qr", () => {
  it("draws its value as dark modules on white, named by its label", () => {
    document.body.innerHTML = '<piperun-qr label="Scan to add the account"></piperun-qr>';
    const el = document.querySelector("piperun-qr") as HTMLElement & { value: string };
    expect(el.shadowRoot?.querySelector("svg")).toBeNull();
    el.value = "otpauth://totp/x?secret=JBSWY3DPEHPK3PXP";
    expect(el.getAttribute("role")).toBe("img");
    expect(el.getAttribute("aria-label")).toBe("Scan to add the account");
    expect(el.hasAttribute("value")).toBe(false);
    const svg = el.shadowRoot?.querySelector("svg");
    const size = qrCode(el.value).size;
    expect(svg?.getAttribute("viewBox")).toBe(`0 0 ${size} ${size}`);
    expect(svg?.querySelector("rect")?.getAttribute("fill")).toBe("#fff");
    expect(svg?.querySelector("path")?.getAttribute("fill")).toBe("#000");
    document.body.innerHTML = "";
  });
});
