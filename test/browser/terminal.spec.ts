import { expect, type Page, test } from "@playwright/test";

// piperun-terminal on its showcase page: a log that scrolls from the
// keyboard, a console that sends what is typed, the keys a phone lacks, a
// terminal shown later, and left to right in a right-to-left page.

const coarse = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);

async function open(page: Page, dir: "ltr" | "rtl" = "ltr") {
  await page.goto(`terminal.html?dir=${dir}`);
  await page.waitForFunction(() => {
    const t = document.querySelector("#log") as HTMLElement & { rows: number };
    return (
      t?.rows > 0 && t.shadowRoot?.querySelector(".xterm-rows")?.textContent?.includes("line 60")
    );
  });
}

// screen is the text the terminal shows now, row by row.
const screen = (page: Page, id: string) =>
  page.evaluate(
    (id) =>
      [
        ...(document.querySelector(id)?.shadowRoot?.querySelectorAll(".xterm-rows > div") ?? []),
      ].map((r) => r.textContent?.trimEnd() ?? ""),
    id,
  );

// focusIn says whether the focus is in the terminal's screen.
const focusIn = (page: Page, id: string) =>
  page.evaluate((id) => {
    const el = document.querySelector(id);
    return (
      document.activeElement === el &&
      el?.shadowRoot?.activeElement?.classList.contains("xterm-helper-textarea") === true
    );
  }, id);

const sent = (page: Page) => page.locator("#sent");

for (const dir of ["ltr", "rtl"] as const) {
  test(`a log shows its output left to right, in the tokens' colours, ${dir}`, async ({ page }) => {
    await open(page, dir);
    await page.locator("#log").focus();
    await page.keyboard.press("Home");
    await expect.poll(async () => (await screen(page, "#log"))[0]).toBe("$ make test");
    const got = await page.locator("#log").evaluate((el) => {
      const box = el.shadowRoot?.querySelector(".box") as HTMLElement;
      const red = [...(el.shadowRoot?.querySelectorAll(".xterm-rows span") ?? [])].find(
        (s) => s.textContent?.trim() === "green",
      );
      const probe = document.createElement("span");
      probe.style.color = "var(--term-green)";
      el.shadowRoot?.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return {
        direction: getComputedStyle(box).direction,
        green: red ? getComputedStyle(red).color : "",
        want,
        wide: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(got.direction).toBe("ltr");
    expect(got.wide).toBeLessThanOrEqual(0);
    // the line that says green is in the token's green
    expect(got.green).toBe(got.want);
  });
}

test("a log takes the focus, scrolls from the keyboard and lets Tab move on", async ({ page }) => {
  await open(page);
  await page.locator("#log").focus();
  expect(await focusIn(page, "#log")).toBe(true);
  await page.keyboard.press("Home");
  await expect.poll(async () => (await screen(page, "#log"))[0]).toBe("$ make test");
  await page.keyboard.press("PageDown");
  await expect.poll(async () => (await screen(page, "#log"))[0]).not.toBe("$ make test");
  await page.keyboard.press("End");
  await expect.poll(async () => (await screen(page, "#log")).includes("line 60")).toBe(true);
  await page.keyboard.press("Tab");
  expect(await focusIn(page, "#log")).toBe(false);
});

test("a console sends what is typed, and Escape then Tab leaves it", async ({ page }) => {
  await open(page);
  await page.locator("#console").focus();
  await page.keyboard.type("ls");
  await page.keyboard.press("Enter");
  await expect(sent(page)).toHaveText('"l" "s" "\\r"');
  await expect.poll(async () => (await screen(page, "#console"))[0]).toBe("$ ls");
  await page.keyboard.press("Tab");
  await expect(sent(page)).toContainText('"\\t"');
  expect(await focusIn(page, "#console")).toBe(true);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  expect(await focusIn(page, "#console")).toBe(false);
  await expect(sent(page)).toHaveText('"l" "s" "\\r" "\\t" "\\u001b"');
});

test("on a touch screen, a console has the keys a phone lacks", async ({ page }) => {
  await open(page);
  const keys = page.locator("#console").locator(".keys");
  if (!(await coarse(page))) {
    await expect(keys).toBeHidden();
    return;
  }
  await expect(keys).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Keys" })).toBeVisible();
  await page.locator("#console").focus();
  await page.getByRole("button", { name: "Ctrl" }).tap();
  await expect(page.getByRole("button", { name: "Ctrl" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.type("c");
  await page.getByRole("button", { name: "Up" }).tap();
  await page.getByRole("button", { name: "Esc" }).tap();
  await expect(sent(page)).toHaveText('"\\u0003" "\\u001b[A" "\\u001b"');
  await expect(page.getByRole("button", { name: "Ctrl" })).toHaveAttribute("aria-pressed", "false");
  // the keys keep the focus, and the phone's keyboard, in the terminal
  expect(await focusIn(page, "#console")).toBe(true);
  // all seven fit the row: none scrolls out of it
  const fit = await keys.evaluate((k) => k.scrollWidth <= k.clientWidth);
  expect(fit).toBe(true);
});

test("a terminal shown later draws what was written while it was hidden", async ({ page }) => {
  await open(page);
  await page.getByText("A terminal shown later").click();
  await expect
    .poll(async () => (await screen(page, "#later"))[0])
    .toBe("written before it was shown");
});

test("a terminal says its new size as its box changes", async ({ page }) => {
  await open(page);
  const before = await page.locator("#size").textContent();
  await page.locator("#console").evaluate((el) => {
    (el as HTMLElement).style.width = "200px";
  });
  await expect(page.locator("#size")).not.toHaveText(before ?? "");
  const cols = Number((await page.locator("#size").textContent())?.split("x")[0]);
  expect(cols).toBeGreaterThan(5);
  expect(cols).toBeLessThan(30);
});
