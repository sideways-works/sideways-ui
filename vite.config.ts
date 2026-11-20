import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

// One self-contained module (uPlot inside, its licence beside it) and one
// stylesheet: the npm package and what the gateway serves at /ui/ are the
// same files.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    minify: true,
    lib: { entry: "src/index.ts", formats: ["es"], fileName: () => "piperun-ui.js" },
  },
  plugins: [
    {
      name: "piperun-ui-files",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "piperun-ui.css",
          source: `${read("./tokens.css")}\n${read("./status.css")}`,
        });
        this.emitFile({
          type: "asset",
          fileName: "LICENSE.uplot.txt",
          source: readFileSync(createRequire(import.meta.url).resolve("uplot/LICENSE"), "utf8"),
        });
      },
    },
  ],
  test: {
    name: "ui",
    environment: "happy-dom",
    css: true,
    setupFiles: ["test/setup.ts"],
    include: ["test/**/*.test.ts"],
  },
});
