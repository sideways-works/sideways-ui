import { defineConfig } from "vite";
import { licenceFile } from "./markdown.vite.ts";

// The flow canvas, an entry of its own that a page loads only where it
// draws one: its pan, zoom and layout code, and their licences, stay out
// of the main module. Built after the main entry, beside it in dist.
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: false,
    target: "es2022",
    minify: true,
    lib: { entry: "src/flow/index.ts", formats: ["es"], fileName: () => "flow.js" },
    rolldownOptions: { output: { chunkFileNames: "flow-[name]-[hash].js" } },
  },
  plugins: [licenceFile("LICENSES.flow.txt")],
});
