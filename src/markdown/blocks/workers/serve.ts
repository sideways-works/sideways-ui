import type { Draw } from "../engines/index";
import type { Theme } from "../theme";

export type Ask = { id: number; key: string; source: string; theme: Theme };
export type Answer = { id: number; svg?: string; title?: string; error?: string };

// serve answers each block the page asks this worker to draw.
export function serve(draw: Draw): void {
  addEventListener("message", async (e: MessageEvent<Ask>) => {
    const { id, key, source, theme } = e.data;
    let answer: Answer;
    try {
      answer = { id, ...(await draw(source, theme, key)) };
    } catch (err) {
      answer = { id, error: err instanceof Error ? err.message : String(err) };
    }
    postMessage(answer);
  });
}
