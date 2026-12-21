import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { searchForWorkspaceRoot } from "vite";
import { defineConfig } from "vitest/config";
import { licenceFile, markdownBuild } from "./markdown.vite.ts";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

// The dependencies the showcase loads that the dependency scan can't see:
// the Graphviz worker's (it doesn't follow workers) and every code block
// grammar (named in a module made as the server starts). Found later, each
// would be bundled while the browser tests run and reload whichever page is
// open then.
const grammars = join(
  dirname(createRequire(import.meta.url).resolve("@wooorm/starry-night")),
  "lang",
);
const unseen = [
  "@viz-js/viz",
  ...readdirSync(grammars)
    .filter((f) => f.endsWith(".js"))
    .map((f) => `@wooorm/starry-night/${f.slice(0, -3)}`),
];

// Vite serves the package, and the folder that holds node_modules when it links elsewhere.
const modules = join(import.meta.dirname, "node_modules");
const served = [
  searchForWorkspaceRoot(import.meta.dirname),
  ...(existsSync(modules) ? [dirname(realpathSync(modules))] : []),
];

// One self-contained module (uPlot inside, its licence beside it) and one
// stylesheet: the npm package and what an app serves to its extensions are
// the same files. The react mode adds the React helper, a module of its own
// with React left to the extension that imports it.
export default defineConfig(({ mode }) => ({
  // chunks load beside the module, wherever it is served
  base: "./",
  build:
    mode === "react"
      ? {
          outDir: "dist",
          emptyOutDir: false,
          target: "es2022",
          minify: true,
          lib: { entry: "src/react/index.tsx", formats: ["es"], fileName: () => "react.js" },
          rolldownOptions: { external: [/^react($|\/)/, /^react-dom($|\/)/] },
        }
      : mode === "prx"
        ? {
            outDir: "dist",
            emptyOutDir: false,
            target: "es2022",
            minify: true,
            lib: { entry: "src/prx.ts", formats: ["es"], fileName: () => "prx.js" },
            rolldownOptions: { external: [/^@sideways-works\/prx($|\/)/] },
          }
        : {
            outDir: "dist",
            emptyOutDir: true,
            target: "es2022",
            minify: true,
            // languages is an entry of its own, so the colour map stays out of the elements' module.
            lib: {
              entry: { "sideways-ui": "src/index.ts", languages: "src/generated/languages.ts" },
              formats: ["es"],
              fileName: (_, name) => `${name}.js`,
            },
          },
  plugins:
    mode === "react" || mode === "prx"
      ? []
      : [
          ...markdownBuild(),
          licenceFile(),
          {
            name: "sideways-ui-files",
            generateBundle() {
              // The fallback faces and the control looks go in place of their
              // imports, and the faces' files beside the stylesheet, where
              // its urls point.
              const tokens = read("./tokens.css").replace(
                '@import "./fonts.css";',
                read("./fonts.css"),
              );
              this.emitFile({
                type: "asset",
                fileName: "sideways-ui.css",
                source: `${tokens}\n${read("./status.css").replace('@import "./controls.css";', read("./controls.css"))}`,
              });
              for (const name of readdirSync(new URL("./fonts", import.meta.url))) {
                this.emitFile({
                  type: "asset",
                  fileName: `fonts/${name}`,
                  source: readFileSync(new URL(`./fonts/${name}`, import.meta.url)),
                });
              }
              this.emitFile({
                type: "asset",
                fileName: "LICENSE.uplot.txt",
                source: readFileSync(
                  createRequire(import.meta.url).resolve("uplot/LICENSE"),
                  "utf8",
                ),
              });
            },
          },
        ],
  server: { fs: { allow: served } },
  optimizeDeps: { include: unseen },
  test: {
    name: "ui",
    environment: "happy-dom",
    css: true,
    setupFiles: ["test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
  },
}));
