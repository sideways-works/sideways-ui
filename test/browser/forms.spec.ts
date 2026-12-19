import { expect, type Frame, type Page, test } from "@playwright/test";

// Enter in a form whose only submit is a piperun-button, on the page and in
// a frame sandboxed without allow-forms: the browser's own implicit
// submission ignores a custom element, and such a frame drops a submission
// before its submit event.

const events = (frame: Frame) =>
  frame.evaluate(() => (window as unknown as { formEvents?: string[] }).formEvents ?? []);

// A submission that shouldn't come gets this long to show up.
const settle = (frame: Frame) => frame.waitForTimeout(300);

async function open(page: Page, where: "page" | "frame"): Promise<Frame> {
  await page.goto("forms.html");
  await page.waitForFunction(() => customElements.get("piperun-button") !== undefined);
  if (where === "page") return page.mainFrame();
  await expect.poll(() => page.frame({ url: /framed/ }) !== null).toBe(true);
  const frame = page.frame({ url: /framed/ }) as Frame;
  await frame.waitForFunction(() => customElements.get("piperun-button") !== undefined);
  return frame;
}

for (const where of ["page", "frame"] as const) {
  test.describe(`on the ${where}`, () => {
    test("Enter in either of two fields submits once", async ({ page }) => {
      const f = await open(page, where);
      await f.locator("#two-name").press("Enter");
      await expect.poll(() => events(f)).toEqual(["two none"]);
      await f.locator("#two-mail").press("Enter");
      await expect.poll(() => events(f)).toEqual(["two none", "two none"]);
      await settle(f);
      expect(await events(f)).toEqual(["two none", "two none"]);
    });

    test("Enter in the only field submits once", async ({ page }) => {
      const f = await open(page, where);
      await f.locator("#one-name").press("Enter");
      await expect.poll(() => events(f)).toEqual(["one none"]);
      await settle(f);
      expect(await events(f)).toEqual(["one none"]);
    });

    test("a click on the button submits", async ({ page }) => {
      const f = await open(page, where);
      await f.locator("#two piperun-button").click();
      await expect.poll(() => events(f)).toEqual(["two none"]);
    });

    test("a form with a native submit button submits through it", async ({ page }) => {
      test.skip(where === "frame", "a frame without allow-forms drops a native submission");
      const f = await open(page, where);
      await f.locator("#native-mail").press("Enter");
      await expect.poll(() => events(f)).toEqual(["native native-button"]);
      await settle(f);
      expect(await events(f)).toEqual(["native native-button"]);
    });

    test("Enter in a textarea or an editor doesn't submit, in a search it does once", async ({
      page,
    }) => {
      const f = await open(page, where);
      await f.locator("#notes-text").press("Enter");
      await f.locator("#notes-body .cm-content").press("Enter");
      await settle(f);
      expect(await events(f)).toEqual([]);
      await f.locator("#notes-search input").press("Enter");
      await expect.poll(() => events(f)).toEqual(["notes none"]);
      await f.locator("#notes-title").press("Enter");
      await expect.poll(() => events(f)).toEqual(["notes none", "notes none"]);
      await settle(f);
      expect(await events(f)).toEqual(["notes none", "notes none"]);
    });

    test("Enter waits for a required field", async ({ page }) => {
      const f = await open(page, where);
      await f.locator("#required-mail").press("Enter");
      await settle(f);
      expect(await events(f)).toEqual([]);
      await f.locator("#required-name").fill("ci");
      await f.locator("#required-mail").press("Enter");
      await expect.poll(() => events(f)).toEqual(["required none"]);
    });

    test("Enter doesn't submit while the button is busy", async ({ page }) => {
      const f = await open(page, where);
      await f.locator("#held-name").press("Enter");
      await settle(f);
      expect(await events(f)).toEqual([]);
    });
  });
}
