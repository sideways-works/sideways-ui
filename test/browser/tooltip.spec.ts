import { expect, type Locator, type Page, test } from "@playwright/test";

// piperun-tooltip and piperun-skeleton where layout matters: where the tip
// sits, how it shows, and the placeholder's size.

type Rect = { left: number; right: number; top: number; bottom: number };

const rect = (l: Locator) =>
  l.evaluate((el): Rect => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });

async function open(page: Page, dir: "ltr" | "rtl" = "ltr") {
  await page.goto("index.html#tooltip");
  await page.evaluate((d) => {
    document.documentElement.dir = d;
  }, dir);
  await page.locator("#tips").scrollIntoViewIfNeeded();
}

const tip = (page: Page, n: number) => page.locator("#tips piperun-tooltip").nth(n);

for (const dir of ["ltr", "rtl"] as const) {
  test(`a tip sits under its control, from its start edge, inside the window, ${dir}`, async ({
    page,
  }) => {
    await open(page, dir);
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    for (const n of [0, 1, 3]) {
      const t = tip(page, n);
      await t.evaluate((el) => (el as HTMLElement & { show(): void }).show());
      const box = t.locator("[part=tip]");
      await expect(box).toBeVisible();
      const control = await t.evaluate((el) => {
        const r = (el as HTMLElement & { trigger: HTMLElement }).trigger.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      const at = await rect(box);
      expect(at.left).toBeGreaterThanOrEqual(7.5);
      expect(at.right).toBeLessThanOrEqual(width - 7.5);
      expect(at.top).toBeGreaterThanOrEqual(control.bottom);
      // from the control's start edge, unless the window's edge is closer
      if (dir === "ltr" && at.right < width - 9) expect(at.left).toBeCloseTo(control.left, 0);
      if (dir === "rtl" && at.left > 9) expect(at.right).toBeCloseTo(control.right, 0);
      await t.evaluate((el) => (el as HTMLElement & { hide(): void }).hide());
      await expect(box).toBeHidden();
    }
  });
}

test("keyboard focus shows the tip and Escape hides it", async ({ page }) => {
  await open(page);
  await page.locator("#tip-plain").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const box = tip(page, 2).locator("[part=tip]");
  await expect(box).toBeVisible();
  await expect(box).toHaveText("Copy");
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await page.keyboard.press("Tab");
  await expect(box).toBeHidden();
});

test("a resting mouse shows the tip where the screen can hover", async ({ page }) => {
  await open(page);
  const hover = await page.evaluate(() => matchMedia("(hover: hover)").matches);
  test.skip(!hover, "this screen can't hover");
  const t = tip(page, 0);
  const box = t.locator("[part=tip]");
  await t.locator("piperun-button").hover();
  await expect(box).toBeHidden();
  await expect(box).toBeVisible({ timeout: 2000 });
  await expect(box).toHaveText("New group");
  await page.mouse.move(1, 1);
  await expect(box).toBeHidden();
});

test("a control without words takes the tip as its name", async ({ page }) => {
  await open(page);
  await expect(page.locator("#tip-plain")).toHaveAttribute("aria-label", "Copy");
  await expect(page.getByRole("link", { name: "מאגר חדש" })).toBeVisible();
  // a piperun-button named by its label keeps its own name
  await expect(tip(page, 0).locator("piperun-button")).not.toHaveAttribute("aria-label", /.*/);
});

test("a skeleton's lines take the text's size and keep inside their box", async ({ page }) => {
  await page.goto("index.html#skeleton");
  const demo = page.locator("#skeleton-demo");
  const lines = demo.locator("piperun-skeleton[lines='3']");
  await expect(lines.locator("[part=lines]")).not.toHaveClass(/quiet/, { timeout: 2000 });
  await expect(lines).toHaveAttribute("aria-hidden", "true");
  const sizes = await lines.evaluate((el) => {
    const rows = [...(el.shadowRoot?.querySelectorAll<HTMLElement>("[part=line]") ?? [])];
    // a line of the page's own text beside it
    const text = document.createElement("div");
    text.textContent = "x";
    el.after(text);
    const lh = text.getBoundingClientRect().height;
    text.remove();
    return {
      heights: rows.map((r) => r.getBoundingClientRect().height),
      widths: rows.map((r) => r.getBoundingClientRect().width),
      box: el.getBoundingClientRect().width,
      lh,
    };
  });
  // within a pixel: Firefox rounds a line of normal height its own way
  for (const h of sizes.heights) expect(Math.abs(h - sizes.lh)).toBeLessThanOrEqual(1.5);
  expect(sizes.widths[0]).toBeLessThanOrEqual(sizes.box + 0.5);
  expect(sizes.widths[2]).toBeLessThan(sizes.widths[0] ?? 0);
  const block = await rect(demo.locator("piperun-skeleton[shape=block]"));
  expect(block.bottom - block.top).toBeCloseTo(44, 0);
});
