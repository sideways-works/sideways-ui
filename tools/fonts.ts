// Writes fonts.css and fonts/: the faces the type tokens fall back to for the
// scripts the brand faces lack. Cyrillic and Hebrew ship as fontsource's
// subset files and load only when their letters appear. Chinese,
// Japanese and Korean use the reader's own faces through local(). Run it
// again after moving a fontsource devDependency:
//   node tools/fonts.ts && npx biome format --write fonts.css
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { repair } from "./woff2.ts";

const root = join(import.meta.dirname, "..");
const require = createRequire(import.meta.url);

// The faces' vertical metrics and x-heights, in em, measured with fontTools.
// The fallbacks are scaled to the brand face's x-height, and their ascent,
// descent and line gap set to the brand face's, so mixed text keeps its size
// and its line height. size-adjust scales the overrides too, so they are
// divided by it.
type Metrics = { xHeight: number; ascent: number; descent: number; lineGap: number };
const instrumentSans: Metrics = { xHeight: 0.51, ascent: 0.97, descent: 0.25, lineGap: 0 };
// Bricolage Grotesque's x-height grows with its weight; 0.522 is its 600.
const bricolage: Metrics = { xHeight: 0.522, ascent: 0.93, descent: 0.27, lineGap: 0 };
const martianMono: Metrics = { xHeight: 0.6, ascent: 1, descent: 0.2, lineGap: 0 };

const percent = (n: number) => `${(n * 100).toFixed(2)}%`;
const sized = (to: Metrics, xHeight: number) => {
  const scale = to.xHeight / xHeight;
  return [
    `size-adjust: ${percent(scale)};`,
    `ascent-override: ${percent(to.ascent / scale)};`,
    `descent-override: ${percent(to.descent / scale)};`,
    `line-gap-override: ${percent(to.lineGap / scale)};`,
  ];
};
const face = (family: string, lines: string[]) =>
  `@font-face {\n  font-family: "${family}";\n  font-style: normal;\n${lines.map((l) => `  ${l}`).join("\n")}\n}\n`;

// The bundled faces, each a variable font over every weight the pages use,
// so bold is drawn, never faked. Golos Text is the closest Cyrillic to
// Instrument Sans in stem and width at 400 to 700; Noto Sans Hebrew's x-height
// is its Latin's, the one its Hebrew is drawn to.
type Bundled = {
  pkg: string;
  file: string;
  xHeight: number;
  range: string;
};
const cyrillic: Bundled[] = [
  {
    pkg: "@fontsource-variable/golos-text",
    file: "golos-text-cyrillic-wght-normal.woff2",
    xHeight: 0.53,
    range: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116",
  },
  {
    pkg: "@fontsource-variable/golos-text",
    file: "golos-text-cyrillic-ext-wght-normal.woff2",
    xHeight: 0.53,
    range: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F",
  },
];
const hebrew: Bundled = {
  pkg: "@fontsource-variable/noto-sans-hebrew",
  file: "noto-sans-hebrew-hebrew-wght-normal.woff2",
  xHeight: 0.536,
  // The letters, points and marks, the sheqel sign and the presentation forms.
  range: "U+0590-05FF, U+20AA, U+FB1D-FB4F",
};

const bundledFace = (family: string, to: Metrics, f: Bundled, lightest = 400) =>
  face(family, [
    // One range for every face of a family: Chromium picks a family's faces
    // by their weight range first, and skips the faces whose range differs.
    `font-weight: ${lightest} 900;`,
    "font-display: swap;",
    `src: url("./fonts/${f.file}") format("woff2");`,
    `unicode-range: ${f.range};`,
    ...sized(to, f.xHeight),
  ]);

// The faces each system has for Chinese, Japanese and Korean: macOS and iOS,
// then Windows, then Linux and Android, by full name and PostScript name.
// Each weight lists the system's nearest; a system without a semibold takes
// its bold for 600. The ideographs are matched through Noto Sans CJK, whose
// Latin x-height is 0.543 em, and its Regular, Medium and Bold stems come
// out within 5% of Instrument Sans' at 400, 500 and 600.
type Weight = 400 | 500 | 600 | 700;
type Script = { tag: string; range: string; faces: Record<Weight, string[]> };
const cjkXHeight = 0.543;
const han = "U+3000-303F, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF";
const hanExt = "U+20000-2FA1F";
const noto = (lang: string, region: string) => ({
  400: [
    `Noto Sans CJK ${region}`,
    `NotoSansCJK${lang}-Regular`,
    `Noto Sans ${region} Regular`,
    `NotoSans${region}-Regular`,
  ],
  500: [
    `Noto Sans CJK ${region} Medium`,
    `NotoSansCJK${lang}-Medium`,
    `Noto Sans ${region} Medium`,
    `NotoSans${region}-Medium`,
  ],
  600: [
    `Noto Sans CJK ${region} Bold`,
    `NotoSansCJK${lang}-Bold`,
    `Noto Sans ${region} SemiBold`,
    `NotoSans${region}-SemiBold`,
  ],
  700: [
    `Noto Sans CJK ${region} Bold`,
    `NotoSansCJK${lang}-Bold`,
    `Noto Sans ${region} Bold`,
    `NotoSans${region}-Bold`,
  ],
});
const merged = (...lists: Record<Weight, string[]>[]) =>
  Object.fromEntries(
    ([400, 500, 600, 700] as const).map((w) => [w, lists.flatMap((l) => l[w])]),
  ) as Record<Weight, string[]>;
const scripts: Script[] = [
  {
    tag: "JP",
    range: `U+3040-30FF, U+31F0-31FF, ${han}, ${hanExt}`,
    faces: merged(
      {
        400: ["Hiragino Sans W3", "HiraginoSans-W3"],
        500: ["Hiragino Sans W4", "HiraginoSans-W4"],
        600: ["Hiragino Sans W6", "HiraginoSans-W6"],
        700: ["Hiragino Sans W7", "HiraginoSans-W7"],
      },
      {
        400: ["Yu Gothic UI Regular", "Yu Gothic UI", "YuGothicUI-Regular"],
        500: ["Yu Gothic UI Regular", "Yu Gothic UI", "YuGothicUI-Regular"],
        600: ["Yu Gothic UI Semibold", "YuGothicUI-Semibold"],
        700: ["Yu Gothic UI Bold", "YuGothicUI-Bold"],
      },
      noto("jp", "JP"),
    ),
  },
  {
    tag: "KR",
    range: `U+1100-11FF, U+3130-318F, U+A960-A97F, U+AC00-D7FF, ${han}, ${hanExt}`,
    faces: merged(
      {
        400: ["Apple SD Gothic Neo Regular", "AppleSDGothicNeo-Regular"],
        500: ["Apple SD Gothic Neo Medium", "AppleSDGothicNeo-Medium"],
        600: ["Apple SD Gothic Neo SemiBold", "AppleSDGothicNeo-SemiBold"],
        700: ["Apple SD Gothic Neo Bold", "AppleSDGothicNeo-Bold"],
      },
      {
        400: ["Malgun Gothic", "MalgunGothic", "MalgunGothicRegular"],
        500: ["Malgun Gothic", "MalgunGothic", "MalgunGothicRegular"],
        600: ["Malgun Gothic Bold", "MalgunGothicBold", "MalgunGothic-Bold"],
        700: ["Malgun Gothic Bold", "MalgunGothicBold", "MalgunGothic-Bold"],
      },
      noto("kr", "KR"),
    ),
  },
  {
    tag: "SC",
    range: `U+3100-312F, U+31A0-31BF, ${han}, ${hanExt}`,
    faces: merged(
      {
        400: ["PingFang SC Regular", "PingFangSC-Regular"],
        500: ["PingFang SC Medium", "PingFangSC-Medium"],
        600: ["PingFang SC Semibold", "PingFangSC-Semibold"],
        700: ["PingFang SC Semibold", "PingFangSC-Semibold"],
      },
      {
        400: ["Microsoft YaHei", "MicrosoftYaHei"],
        500: ["Microsoft YaHei", "MicrosoftYaHei"],
        600: ["Microsoft YaHei Bold", "MicrosoftYaHei-Bold"],
        700: ["Microsoft YaHei Bold", "MicrosoftYaHei-Bold"],
      },
      noto("sc", "SC"),
    ),
  },
  {
    tag: "TC",
    range: `U+3100-312F, U+31A0-31BF, ${han}, ${hanExt}`,
    faces: merged(
      {
        400: ["PingFang TC Regular", "PingFangTC-Regular"],
        500: ["PingFang TC Medium", "PingFangTC-Medium"],
        600: ["PingFang TC Semibold", "PingFangTC-Semibold"],
        700: ["PingFang TC Semibold", "PingFangTC-Semibold"],
      },
      {
        400: ["Microsoft JhengHei", "MicrosoftJhengHeiRegular"],
        500: ["Microsoft JhengHei", "MicrosoftJhengHeiRegular"],
        600: ["Microsoft JhengHei Bold", "MicrosoftJhengHeiBold"],
        700: ["Microsoft JhengHei Bold", "MicrosoftJhengHeiBold"],
      },
      noto("tc", "TC"),
    ),
  },
];

const localFace = (family: string, to: Metrics, weight: Weight, names: string[], range: string) =>
  face(family, [
    `font-weight: ${weight};`,
    `src: ${[...new Set(names)].map((n) => `local("${n}")`).join(", ")};`,
    `unicode-range: ${range};`,
    ...sized(to, cjkXHeight),
  ]);

// Martian Mono is heavier than Instrument Sans: its 400 stem matches the
// ideographs' Medium once sized to it, and its 700 their Bold.
const monoWeights: [Weight, Weight][] = [
  [400, 500],
  [500, 500],
  [700, 700],
];

const weights = [400, 500, 600, 700] as const;
const css = [
  "/* Written by tools/fonts.ts. The faces the type tokens fall back to for",
  "   the scripts Instrument Sans, Bricolage Grotesque and Martian Mono lack. */",
  "",
  ...(
    [
      ["Sans", instrumentSans],
      ["Display", bricolage],
    ] as const
  ).flatMap(([role, to]) => [
    ...[...cyrillic, hebrew].map((f) => bundledFace(`Sideways Fallback ${role}`, to, f)),
    ...scripts.flatMap((s) =>
      weights.map((w) =>
        localFace(`Sideways Fallback ${role} ${s.tag}`, to, w, s.faces[w], s.range),
      ),
    ),
  ]),
  // A weight below the range draws at its lightest: Martian Mono's 400 is as
  // heavy as Noto Sans Hebrew's 450.
  bundledFace("Sideways Fallback Mono", martianMono, hebrew, 450),
  ...scripts.flatMap((s) =>
    monoWeights.map(([w, from]) =>
      localFace(`Sideways Fallback Mono ${s.tag}`, martianMono, w, s.faces[from], s.range),
    ),
  ),
].join("\n");
writeFileSync(join(root, "fonts.css"), css);

// The files and their licences, as fontsource ships them, but for STAT
// name ids the subsets dropped (repair in woff2.ts): Firefox's sanitiser
// rejects those, logging a warning on every page that loads the face.
const out = join(root, "fonts");
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of [...cyrillic, hebrew]) {
  const dir = dirname(require.resolve(`${f.pkg}/package.json`));
  copyFileSync(join(dir, "files", f.file), join(out, f.file));
  const repaired = repair(readFileSync(join(out, f.file)));
  if (repaired) {
    writeFileSync(join(out, f.file), repaired);
    console.log(`${f.file}: STAT names repaired`);
  }
  const name = f.pkg.split("/")[1];
  const version = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version;
  console.log(`${f.file}: ${f.pkg} ${version}`);
  copyFileSync(join(dir, "LICENSE"), join(out, `${name}.OFL.txt`));
}
