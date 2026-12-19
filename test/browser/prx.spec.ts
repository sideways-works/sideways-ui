import { expect, type Page, test } from "@playwright/test";

// A prx form drawn by initPrx: a markdown field is a piperun-editor and a
// field of several lines a textarea, and the form sends what each holds.

type Press = { key: string; on: string; values?: Record<string, string> };

const presses = (page: Page) =>
  page.evaluate(() => (window as unknown as { prxPresses: Press[] }).prxPresses);

async function open(page: Page) {
  await page.goto("prx.html");
  await page.waitForFunction(() => customElements.get("piperun-editor") !== undefined);
  // the editor's engine loads on its own; the form waits for none of it
  await expect(page.locator("piperun-editor .cm-content")).toBeVisible();
}

test("each field kind is drawn by its own control", async ({ page }) => {
  await open(page);
  await expect(page.locator("piperun-field piperun-editor[name=body]")).toHaveCount(1);
  await expect(page.locator("piperun-field textarea[name=notes]")).toHaveValue("one\ntwo");
  await expect(page.locator("piperun-field input[name=count]")).toHaveAttribute("type", "number");
  await expect(page.getByRole("textbox", { name: "Description" })).toHaveCount(1);
});

test("the form sends the markdown, the lines and the rest", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect
    .poll(() => presses(page))
    .toEqual([
      {
        key: "root",
        on: "@save",
        values: { body: "Hello **world**", notes: "one\ntwo", count: "3", title: "ci" },
      },
    ]);
});

test("an edit in the editor and the textarea goes with the form", async ({ page }) => {
  await open(page);
  const editor = page.locator("piperun-editor .cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("!");
  const notes = page.locator("textarea[name=notes]");
  await notes.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("three");
  await page.getByRole("button", { name: "Save" }).click();
  await expect
    .poll(async () => (await presses(page)).at(-1)?.values)
    .toEqual({ body: "Hello **world**!", notes: "one\ntwo\nthree", count: "3", title: "ci" });
});
