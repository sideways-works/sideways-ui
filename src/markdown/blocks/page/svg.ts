// Helpers for drawings the package writes itself as SVG text: every value
// from the source is escaped, and every number is a finite number.
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const num = (v: number) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);

// wrap breaks a label into lines of about width at size, by words.
export function wrap(text: string, width: number, size: number): string[] {
  const per = Math.max(4, Math.floor(width / (size * 0.56)));
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > per) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

// label writes lines of text centred on (x, y).
export function label(lines: string[], x: number, y: number, size: number, fill: string): string {
  if (!lines.length) return "";
  const top = y - ((lines.length - 1) * size * 1.2) / 2;
  const spans = lines
    .map((l, i) => `<tspan x="${num(x)}" y="${num(top + i * size * 1.2)}">${esc(l)}</tspan>`)
    .join("");
  return `<text font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="central">${spans}</text>`;
}
