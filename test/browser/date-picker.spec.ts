import { expect, type Page, test } from "@playwright/test";

// piperun-date-picker in each engine: a sheet on a phone and a popup on a
// desktop, the week's first day per language, the keys in both directions.

const open = async (page: Page, name: string) => {
  const el = page.locator(`piperun-date-picker[name="${name}"]`);
  await el.scrollIntoViewIfNeeded();
  await el.locator(".trigger").click();
  await expect(el.locator(".pop")).toHaveClass(/open/);
  return el;
};

const focusedLabel = (page: Page, name: string) =>
  page.evaluate(
    (n) =>
      document
        .querySelector(`piperun-date-picker[name="${n}"]`)
        ?.shadowRoot?.activeElement?.getAttribute("aria-label") ?? null,
    name,
  );

test("opens as a sheet on a phone and a popup beside the field on a desktop", async ({ page }) => {
  await page.goto("date.html");
  const el = await open(page, "released");
  // the sheet slides in: measure where it comes to rest
  await el.evaluate((host) =>
    Promise.all((host.shadowRoot?.getAnimations() ?? []).map((a) => a.finished)),
  );
  const m = await el.evaluate((host) => {
    const r = host.shadowRoot as ShadowRoot;
    const pop = r.querySelector(".pop") as HTMLElement;
    const panel = (r.querySelector(".panel") as HTMLElement).getBoundingClientRect();
    const trigger = (r.querySelector(".trigger") as HTMLElement).getBoundingClientRect();
    const body = r.querySelector(".body") as HTMLElement;
    return {
      sheet: pop.classList.contains("sheet"),
      sideways: (document.scrollingElement?.scrollWidth ?? 0) - innerWidth,
      inner: body.scrollWidth - body.clientWidth,
      panel: { left: panel.left, right: panel.right, top: panel.top, bottom: panel.bottom },
      trigger: { left: trigger.left, top: trigger.top, bottom: trigger.bottom },
      vw: innerWidth,
      vh: innerHeight,
    };
  });
  const phone = m.vw < 768;
  expect(m.sheet).toBe(phone);
  expect(m.sideways).toBeLessThanOrEqual(0);
  expect(m.inner).toBeLessThanOrEqual(0);
  expect(m.panel.left).toBeGreaterThanOrEqual(0);
  expect(m.panel.right).toBeLessThanOrEqual(m.vw + 0.5);
  expect(m.panel.bottom).toBeLessThanOrEqual(m.vh + 0.5);
  if (phone) {
    expect(Math.round(m.panel.bottom)).toBe(m.vh);
  } else {
    expect(Math.round(m.panel.left)).toBe(Math.round(m.trigger.left));
    const below = m.panel.top >= m.trigger.bottom;
    const above = m.panel.bottom <= m.trigger.top;
    expect(below || above).toBe(true);
  }
  expect(await focusedLabel(page, "released")).toBe("Tuesday, March 31, 2026");
});

test("starts the week on the language's first day", async ({ page }) => {
  for (const [lang, first] of [
    ["en-US", "Sunday"],
    ["de", "Montag"],
    ["he", "יום ראשון"],
    ["zh", "星期一"],
  ]) {
    await page.goto(`date.html?lang=${lang}`);
    const el = await open(page, "released");
    expect(await el.locator("th").first().getAttribute("abbr"), lang).toBe(first);
  }
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`moves with the arrow keys, picks with Enter and closes on Escape, ${dir}`, async ({
    page,
  }) => {
    await page.goto(`date.html?lang=${dir === "rtl" ? "he" : "en-US"}`);
    const el = page.locator('piperun-date-picker[name="sat"]');
    await el.scrollIntoViewIfNeeded();
    await el.focus();
    await page.keyboard.press("Enter");
    await expect(el.locator(".pop")).toHaveClass(/open/);
    // The value is 28 February; the key toward the line's end goes a day on.
    await page.keyboard.press(dir === "rtl" ? "ArrowLeft" : "ArrowRight");
    const day = () => el.evaluate((host) => host.shadowRoot?.activeElement?.textContent ?? null);
    expect(await day()).toBe("1");
    await page.keyboard.press("PageDown");
    expect(await day()).toBe("1");
    await page.keyboard.press("Escape");
    await expect(el.locator(".pop")).not.toHaveClass(/open/);
    expect(await el.evaluate((host) => host.shadowRoot?.activeElement?.className)).toBe("trigger");
    expect(await el.evaluate((host) => (host as HTMLInputElement).value)).toBe("2026-02-28");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    expect(await el.evaluate((host) => (host as HTMLInputElement).value)).toBe("2026-03-07");
  });
}

test("picks a day with a tap or a click and keeps days outside the range", async ({ page }) => {
  await page.goto("date.html");
  const el = await open(page, "released");
  // a day outside the range is aria-disabled, which Playwright won't click unforced
  await el.locator('td.day[aria-label="Saturday, March 28, 2026"]').click({ force: true });
  await expect(el.locator(".pop")).toHaveClass(/open/);
  await el.locator('td.day[aria-label="Sunday, March 29, 2026"]').click();
  await expect(el.locator(".pop")).not.toHaveClass(/open/);
  expect(await el.evaluate((host) => (host as HTMLInputElement).value)).toBe("2026-03-29");
  await expect(page.locator("#log")).toHaveText('change released = "2026-03-29"');
});

test("opens over a dialog, as a sheet on a phone", async ({ page }) => {
  await page.goto("date.html");
  await page.locator("#open-dialog").click();
  const el = page.locator("#dialog-date");
  await el.locator(".trigger").click();
  await expect(el.locator(".pop")).toHaveClass(/open/);
  const hit = await el.evaluate((host) => {
    const cell = host.shadowRoot?.querySelector("td.day") as HTMLElement;
    const r = cell.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top === host;
  });
  expect(hit).toBe(true);
  await page.keyboard.press("Escape");
  await expect(el.locator(".pop")).not.toHaveClass(/open/);
  await expect(page.locator("#dialog")).toHaveAttribute("open", "");
});
