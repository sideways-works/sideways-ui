import { expect, type Page, test } from "@playwright/test";

// piperun-markdown where layout matters: a heading's permalink.

const headings =
  "# Pushing a branch with a 200 MB pack fails after the upload finishes\n\nText.\n\n" +
  "## כותרת ארוכה מאוד בעברית שעוברת לשורה שנייה\n\nText.\n\n### Short";

async function open(page: Page, dir: "ltr" | "rtl") {
  await page.goto("markdown.html");
  await page.evaluate(
    ([d, s]) => {
      document.documentElement.dir = d;
      const doc = document.querySelector("#doc") as HTMLElement & { source: string };
      return new Promise<void>((done) => {
        doc.addEventListener("piperun-rendered", () => done(), { once: true });
        doc.source = s;
      });
    },
    [dir, headings] as const,
  );
}

for (const dir of ["ltr", "rtl"] as const) {
  test(`a heading's permalink follows its words inside the text, ${dir}`, async ({ page }) => {
    await open(page, dir);
    for (const level of ["h1", "h2", "h3"]) {
      const heading = page.locator(`#doc ${level}`);
      const anchor = page.locator(`#doc .markdown-heading:has(${level}) .anchor`);
      await heading.hover();
      const place = await page.evaluate((l) => {
        const root = (document.querySelector("#doc") as HTMLElement).shadowRoot as ShadowRoot;
        const h = root.querySelector(l) as HTMLElement;
        const words = document.createRange();
        words.selectNodeContents(h);
        const lines = [...words.getClientRects()];
        const last = lines[lines.length - 1] as DOMRect;
        const a = (
          root.querySelector(`.markdown-heading:has(${l}) .anchor`) as HTMLElement
        ).getBoundingClientRect();
        const body = (root.querySelector(".body") as HTMLElement).getBoundingClientRect();
        return { last: { left: last.left, right: last.right }, a, body };
      }, level);
      // inside the text's box, never in a gutter outside it
      expect(place.a.left).toBeGreaterThanOrEqual(place.body.left - 0.5);
      expect(place.a.right).toBeLessThanOrEqual(place.body.right + 0.5);
      // after the words in the reading direction
      if (dir === "ltr") expect(place.a.left).toBeGreaterThanOrEqual(place.last.right - 0.5);
      else expect(place.a.right).toBeLessThanOrEqual(place.last.left + 0.5);
      const touch = await page.evaluate(() => matchMedia("(hover: none)").matches);
      await expect(anchor).toHaveCSS("opacity", touch ? "0" : "1");
    }
  });
}
