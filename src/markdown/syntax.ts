import syntax from "@wooorm/starry-night/style/core?inline";
import syntaxDark from "@wooorm/starry-night/style/dark?inline";

// GitHub's dark syntax colors, as code blocks are dark in both themes;
// loaded with the renderer.
export const syntaxCSS = `${syntaxDark.replace(":root", "pre")}\n${syntax}`;
