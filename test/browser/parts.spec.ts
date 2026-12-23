import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// piperun-switch, piperun-fieldset, piperun-field's required mark and
// piperun-table's two-across cards on their showcase page.

const phone = (page: Page) => (page.viewportSize()?.width ?? 0) < 640;

async function open(page: Page, dir: "ltr" | "rtl" = "ltr") {
  await page.goto(`parts.html?dir=${dir}`);
  await page.waitForFunction(() => customElements.get("piperun-switch") !== undefined);
  await page.waitForFunction(() => document.fonts.status === "loaded");
}

const live = (page: Page) => page.getByRole("switch", { name: "Live updates" });

test("a switch is named by its words and turns from the keyboard and the pointer", async ({
  page,
}) => {
  await open(page);
  const sw = page.getByRole("switch", { name: "Live updates" });
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await sw.focus();
  await page.keyboard.press("Space");
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.getByText("Live updates").click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  const native = page.getByRole("switch", { name: "Run natively" });
  await expect(native).toHaveAccessibleDescription(/Runs on the host itself/);
  await expect(page.getByRole("switch", { name: "Locked off" })).toBeDisabled();
});

test("a switch takes part in its form and holds it back while required and off", async ({
  page,
}) => {
  await open(page);
  await page.locator("#switches piperun-button[type=submit]").click();
  await expect(page.locator("#sent")).toHaveText("");
  await page.getByRole("switch", { name: "I have read the terms" }).click();
  await live(page).click();
  await page.locator("#switches piperun-button[type=submit]").click();
  await expect(page.locator("#sent")).toHaveText("live, native, terms");
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`a switch's knob moves toward the end when on, ${dir}`, async ({ page }) => {
    await open(page, dir);
    const knob = () =>
      page.locator("#live").evaluate((el) => {
        const k = el.shadowRoot?.querySelector(".knob") as HTMLElement;
        const t = el.shadowRoot?.querySelector(".track") as HTMLElement;
        const a = k.getBoundingClientRect();
        const b = t.getBoundingClientRect();
        return { left: a.left - b.left, right: b.right - a.right };
      });
    const start = (k: { left: number; right: number }) => (dir === "rtl" ? k.right : k.left);
    expect(start(await knob())).toBeLessThan(6);
    await live(page).click();
    await expect
      .poll(async () => {
        const k = await knob();
        return dir === "rtl" ? k.left : k.right;
      })
      .toBeLessThan(6);
  });

  test(`a required field's mark follows its words, ${dir}`, async ({ page }) => {
    await open(page, dir);
    for (const name of ["Host", "User", "מספר ניסיונות"]) {
      const field = page.locator("piperun-field", { has: page.getByLabel(name, { exact: true }) });
      const [words, mark] = await field.evaluate((el) =>
        [".label > bdi:not(.required)", ".required"].map((s) => {
          const r =
            (el.shadowRoot as ShadowRoot).querySelector(s)?.getBoundingClientRect() ??
            new DOMRect();
          return { left: r.left, right: r.right };
        }),
      );
      if (!words || !mark) throw new Error("no label");
      if (dir === "rtl") expect(mark.right).toBeLessThan(words.left);
      else expect(mark.left).toBeGreaterThan(words.right);
    }
    const host = page.getByLabel("Host", { exact: true });
    await expect(host).toHaveAttribute("aria-required", "true");
  });
}

test("a fieldset is a group named by its legend and described by its hint", async ({ page }) => {
  await open(page);
  const group = page.getByRole("group", { name: "Where it runs" });
  await expect(group).toHaveAccessibleDescription(/reached at this address/);
  // the fields are the caller's, slotted into the group
  await expect(group).toMatchAriaSnapshot(`
    - group "Where it runs":
      - textbox "Host"
      - textbox "Port"
  `);
  await expect(page.getByRole("group", { name: "Signing in" })).toBeVisible();
});

test("cards show their cells two across, the first and the wide ones across the card", async ({
  page,
}) => {
  test.skip(!phone(page), "cards are a phone's");
  await open(page);
  const cells = await page
    .locator('piperun-table[card-columns="2"] tbody tr')
    .first()
    .evaluate((tr) => [...tr.children].map((c) => Math.round(c.getBoundingClientRect().width)));
  const [first, type, value, needed, what] = cells;
  expect(type).toBe(value);
  expect(needed).toBe(type);
  expect(first).toBeGreaterThan((type ?? 0) * 1.8);
  expect(what).toBe(first);
  // keys="all": nothing folds behind More
  await expect(page.locator('piperun-table[card-columns="2"] [data-fold]')).toHaveCount(0);
  // header cells marked key: Node and State stay, Kind and Version fold
  const second = page.locator("piperun-table:not([card-columns]) tbody tr").first();
  await expect(second.locator("td").nth(1)).toBeHidden();
  await expect(second.locator("td").nth(2)).toBeVisible();
});

test("the page's parts pass axe", async ({ page }) => {
  await open(page);
  await live(page).click();
  const { violations } = await new AxeBuilder({ page })
    .include("piperun-switch")
    .include("piperun-fieldset")
    .include("piperun-table")
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
});

test("nothing scrolls sideways", async ({ page }) => {
  for (const dir of ["ltr", "rtl"] as const) {
    await open(page, dir);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()?.width ?? 0,
    );
  }
});
