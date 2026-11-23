// The grammar index grammars.ts serves: names and extensions to scopes,
// each scope's embedded scopes, and a loader per scope.
declare module "virtual:piperun-grammars" {
  import type { Grammar } from "@wooorm/starry-night";
  export const names: Record<string, string>;
  export const extensions: Record<string, string>;
  export const needs: Record<string, string[]>;
  export const load: Record<string, () => Promise<{ default: Grammar }>>;
}
