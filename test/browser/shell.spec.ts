import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// The app shell in its showcase page, driven through the React wrapper as an
// app drives it: the bar's entries and More on a wide screen, the menu on a
// phone, right to left, and the page moving through the app's router.

const wide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 900;

async function open(page: Page, query = "") {
  await page.goto(`shell.html${query ? `?${query}` : ""}`);
  await page.waitForFunction(() => customElements.get("piperun-app-shell") !== undefined);
  await page.waitForFunction(() => document.fonts.status === "loaded");
  // the bar settles a frame after the fonts
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
}

const shell = (page: Page) => page.locator("piperun-app-shell");
const burger = (page: Page) => shell(page).locator(".burger");
const moreButton = (page: Page) => shell(page).locator(".more-button");
const morePanel = (page: Page) => shell(page).locator(".more-wrap .pop");
const barEntry = (page: Page, name: string) =>
  page.locator('piperun-app-shell > [slot="nav"]', { hasText: name });
const menuRow = (page: Page, name: string) =>
  page.locator('piperun-app-shell > [slot="menu"]', { hasText: name });
// who is the phone menu's profile, the button that opens the account.
const who = (page: Page) => shell(page).locator("piperun-menu-sheet .who");
const signOut = (page: Page) => page.locator('[slot="menu-account"] button');
// settled waits out the menu's slide in and the account's opening.
const settled = (page: Page) =>
  shell(page)
    .locator("piperun-menu-sheet")
    .evaluate((el) =>
      Promise.all(
        (el.shadowRoot as ShadowRoot).getAnimations().map((a) => a.finished.catch(() => null)),
      ),
    );

// shown says whether an element takes room on the screen and is seen.
const shown = (page: Page, selector: string) =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(s)].map((el) => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return st.visibility !== "hidden" && st.position !== "fixed" && r.width > 0;
      }),
    selector,
  );

// axe checks the shell alone, the bar and an open menu with it: the page
// around it is the showcase's.
async function accessible(page: Page) {
  // past the menu's slide in, which fades its words in from nothing
  const sheet = shell(page).locator("piperun-menu-sheet .sheet");
  if (await sheet.isVisible()) {
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  }
  const { violations } = await new AxeBuilder({ page }).include("piperun-app-shell").analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

const reloaded = (page: Page) =>
  page.evaluate(() => (window as unknown as { shellPage?: string }).shellPage !== "loaded");

test("lays the bar out for the width, with no sideways scroll", async ({ page }) => {
  // a long repository in the switcher gives way rather than push the page
  await open(page, "switcher");
  const collapsed = await shell(page).evaluate((el) => el.hasAttribute("collapsed"));
  expect(collapsed).toBe(!wide(page));
  await expect(burger(page)).toBeVisible({ visible: !wide(page) });
  await expect(barEntry(page, "Queue")).toBeVisible({ visible: wide(page) });
  await expect(shell(page).locator(".status")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
});

test.describe("on a wide screen", () => {
  test.beforeEach(({ page }) => {
    test.skip(!wide(page), "the bar shows its entries from the breakpoint up");
  });

  test("puts what doesn't fit under More from the end, never the current page", async ({
    page,
  }) => {
    await open(page, "many&long&start=settings");
    await expect(moreButton(page)).toBeVisible();
    const flags = await shown(page, 'piperun-app-shell > [slot="nav"]');
    // the first entries stay, then a run goes under More, and the current
    // page, the last, stays in the bar
    expect(flags[0]).toBe(true);
    expect(flags.at(-1)).toBe(true);
    expect(flags).toContain(false);
    const firstOut = flags.indexOf(false);
    expect(flags.slice(firstOut, -1).every((f) => !f)).toBe(true);
    // nothing in the bar runs past its room or under the status
    const fits = await page.evaluate(() => {
      const root = document.querySelector("piperun-app-shell")?.shadowRoot;
      const nav = root?.querySelector(".nav")?.getBoundingClientRect();
      const end = root?.querySelector(".end")?.getBoundingClientRect();
      if (!nav || !end) return false;
      const rtl = document.documentElement.dir === "rtl";
      return [...document.querySelectorAll('piperun-app-shell > [slot="nav"]:not([data-over])')]
        .map((el) => el.getBoundingClientRect())
        .every((r) =>
          rtl ? r.left >= end.right - 0.5 : r.right <= nav.right + 0.5 && r.right <= end.left,
        );
    });
    expect(fits).toBe(true);
    // the entries under More are there by name, in order
    await moreButton(page).click();
    await expect(morePanel(page)).toBeVisible();
    await expect(morePanel(page).locator(".item").first()).toHaveText(
      "長いページの名前はここで折り返さずに表示されます",
    );
    await expect(morePanel(page).locator(".item", { hasText: "Settings" })).toHaveCount(0);
  });

  test("a row under More moves the page through the app's router", async ({ page }) => {
    await open(page, "many");
    await moreButton(page).click();
    const row = morePanel(page).locator(".item", { hasText: "workflows" });
    await row.click();
    await expect(page).toHaveURL(/\/shell\/workflows\?many$/);
    await expect(page.locator("#title")).toHaveText("workflows");
    await expect(morePanel(page)).toBeHidden();
    expect(await reloaded(page)).toBe(false);
    expect(
      await page.evaluate(() => (window as unknown as { shellMoves: string[] }).shellMoves),
    ).toEqual(["shell/workflows"]);
    // the current page now has its place in the bar
    await expect(barEntry(page, "workflows")).toHaveAttribute("aria-current", "page");
    expect(await barEntry(page, "workflows").evaluate((el) => el.hasAttribute("data-over"))).toBe(
      false,
    );
  });

  test("More opens and moves from the keyboard, and Escape gives the focus back", async ({
    page,
  }) => {
    await open(page, "many");
    await moreButton(page).focus();
    await page.keyboard.press("ArrowDown");
    await expect(morePanel(page)).toBeVisible();
    const items = morePanel(page).locator(".item");
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(items.last()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toBeHidden();
    await expect(moreButton(page)).toBeFocused();
    // a press outside closes it too
    await moreButton(page).click();
    await expect(morePanel(page)).toBeVisible();
    await page.locator("#title").click();
    await expect(morePanel(page)).toBeHidden();
  });

  test("takes entries added at runtime, and a badge on an entry under More", async ({ page }) => {
    await open(page, "many");
    for (let i = 0; i < 3; i++) await page.locator("#add").click();
    await expect(
      page.locator('piperun-app-shell > [slot="nav"]', { hasText: "page-3" }),
    ).toHaveCount(1);
    await moreButton(page).click();
    await expect(morePanel(page).locator(".item", { hasText: "page-3" })).toHaveCount(1);
    await expect(morePanel(page).locator(".item", { hasText: "Nodes" })).not.toContainText(
      "offline",
    );
    await page.locator("#badge").click();
    await moreButton(page).click();
    const nodes = morePanel(page).locator(".item", { hasText: "Nodes" });
    await expect(nodes).toContainText("2 offline");
    // the note keeps its words' own direction, apart from the row's
    await expect(nodes.locator(".note > bdi")).toHaveText("2 offline");
  });

  test("New lists its links in a menu of its own", async ({ page }) => {
    await open(page);
    const button = shell(page).locator(".new-button");
    await expect(button).toHaveAccessibleName("New Create new");
    await button.click();
    const panel = shell(page).locator(".new .pop");
    await expect(panel).toBeVisible();
    await expect(page.locator('piperun-app-shell > [slot="new"]').first()).toBeFocused();
    await page.locator('piperun-app-shell > [slot="new"]', { hasText: "New group" }).click();
    await expect(page).toHaveURL(/\/shell\/new-group$/);
    await expect(panel).toBeHidden();
  });

  test("folds into the burger when even the current page and More don't fit", async ({ page }) => {
    await open(page, "crowded&many");
    await expect(burger(page)).toBeVisible();
    expect(await shell(page).evaluate((el) => el.hasAttribute("collapsed"))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()?.width,
    );
    await burger(page).click();
    await expect(menuRow(page, "Queue")).toBeVisible();
    await page.keyboard.press("Escape");
    // shorter words in the bar unfold it again at the same width
    await page.locator("#uncrowd").click();
    await expect(burger(page)).toBeHidden();
    await expect(barEntry(page, "Queue")).toBeVisible();
    expect(await shell(page).evaluate((el) => el.hasAttribute("collapsed"))).toBe(false);
  });

  test("mirrors right to left", async ({ page }) => {
    await open(page, "dir=rtl&many");
    const [first, second] = await page
      .locator('piperun-app-shell > [slot="nav"]')
      .evaluateAll((els) => els.slice(0, 2).map((el) => el.getBoundingClientRect().left));
    expect(first).toBeGreaterThan(second ?? 0);
    await moreButton(page).click();
    const button = await moreButton(page).boundingBox();
    const panel = await morePanel(page).boundingBox();
    if (!button || !panel) throw new Error("no More");
    // the menu hangs from the button's start, its right edge
    expect(Math.abs(panel.x + panel.width - (button.x + button.width))).toBeLessThan(2);
  });

  test("shows no New with nothing to offer", async ({ page }) => {
    await open(page, "nonew");
    await expect(shell(page).locator(".new")).toBeHidden();
    await expect(page.locator("#account")).toBeVisible();
    await accessible(page);
  });

  test("draws no icons in the bar unless asked", async ({ page }) => {
    await open(page);
    await expect(page.locator('piperun-app-shell > [slot="nav"] piperun-icon')).toHaveCount(0);
    await accessible(page);
  });

  for (const dir of ["ltr", "rtl"]) {
    test(`draws the entries' icons before their words when asked, ${dir}`, async ({ page }) => {
      await open(page, `baricons&many&dir=${dir}`);
      const entry = page.locator('piperun-app-shell > [slot="nav"]').nth(1);
      await expect(entry.locator("piperun-icon")).toHaveAttribute("name", "clock");
      const [icon, words, line] = await entry.evaluate((el) => {
        const r = (el.querySelector("piperun-icon") as Element).getBoundingClientRect();
        const text = document.createRange();
        const node = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
        if (node) text.selectNode(node);
        const w = text.getBoundingClientRect();
        return [r, w, el.getBoundingClientRect()].map((b) => ({
          left: b.left,
          right: b.right,
          mid: b.top + b.height / 2,
        }));
      });
      if (!icon || !words || !line) throw new Error("no entry");
      if (dir === "rtl") expect(icon.left).toBeGreaterThanOrEqual(words.right - 0.5);
      else expect(icon.right).toBeLessThanOrEqual(words.left + 0.5);
      // on the words' line, in the middle of the entry
      expect(Math.abs(icon.mid - line.mid)).toBeLessThan(2);
      // what doesn't fit still goes under More, by its words
      await expect(moreButton(page)).toBeVisible();
      await moreButton(page).click();
      await expect(morePanel(page).locator(".item").first()).toHaveText(/\S/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
        page.viewportSize()?.width,
      );
      await accessible(page);
    });
  }

  test("shows no nav and no More with no entries", async ({ page }) => {
    await open(page, "empty");
    await expect(shell(page).locator(".nav")).toBeHidden();
    await expect(page.locator("#account")).toBeVisible();
  });
});

test.describe("on a phone", () => {
  test.beforeEach(({ page }) => {
    test.skip(wide(page), "the menu is the way in under the breakpoint");
  });

  test("the menu covers the page below the bar and keeps the focus", async ({ page }) => {
    await open(page);
    await burger(page).click();
    const sheet = shell(page).locator("piperun-menu-sheet .sheet");
    await expect(sheet).toBeVisible();
    // past its short slide in
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const bar = await shell(page).locator(".bar").boundingBox();
    const box = await sheet.boundingBox();
    expect(Math.abs((box?.y ?? 0) - ((bar?.y ?? 0) + (bar?.height ?? 0)))).toBeLessThan(1.5);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("hidden");
    await expect(menuRow(page, "Home")).toBeFocused();
    // Tab stays between the burger and the menu
    const rows = await page.locator('piperun-app-shell > [slot="menu"]').count();
    for (let i = 0; i < rows; i++) await page.keyboard.press("Tab");
    await expect(shell(page).locator(".new-toggle")).toBeFocused();
    await page.keyboard.press("Tab");
    // shut, the account is its profile alone
    await expect(who(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(burger(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(menuRow(page, "Home")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(burger(page)).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  });

  test("a row in the menu moves the page and closes the menu", async ({ page }) => {
    await open(page);
    await burger(page).click();
    await expect(menuRow(page, "Pipelines")).toHaveAttribute("aria-current", "page");
    await menuRow(page, "Queue").click();
    await expect(page).toHaveURL(/\/shell\/queue$/);
    await expect(shell(page).locator("piperun-menu-sheet .sheet")).toBeHidden();
    expect(await reloaded(page)).toBe(false);
    await burger(page).click();
    await expect(menuRow(page, "Queue")).toHaveAttribute("aria-current", "page");
    await expect(menuRow(page, "Queue")).toContainText("3 waiting");
  });

  test("New opens its choices as buttons across, or as a list when words don't fit", async ({
    page,
  }) => {
    await open(page);
    await burger(page).click();
    const toggle = shell(page).locator(".new-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const choices = shell(page).locator(".choices");
    await expect(choices).toHaveAttribute("data-layout", "across");
    const tops = await page
      .locator('piperun-app-shell > [slot="menu-new"]')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await expect(
      page.locator('piperun-app-shell > [slot="menu-new"]', { hasText: "Repository" }),
    ).toHaveAccessibleName("New repository");

    await open(page, "longnew");
    await burger(page).click();
    await shell(page).locator(".new-toggle").click();
    await expect(shell(page).locator(".choices")).toHaveAttribute("data-layout", "list");
  });

  test("mirrors right to left, the current row marked at its start", async ({ page }) => {
    await open(page, "dir=rtl");
    await burger(page).click();
    const row = menuRow(page, "צינורות");
    await expect(row).toHaveAttribute("aria-current", "page");
    const [icon, label] = await row.evaluate((el) => [
      (el.querySelector("piperun-icon") as Element).getBoundingClientRect().left,
      (el.querySelector("span") as Element).getBoundingClientRect().left,
    ]);
    expect(icon).toBeGreaterThan(label ?? 0);
    const shadow = await row.evaluate((el) => getComputedStyle(el).boxShadow);
    // the mark sits past the row's right edge, in the gutter
    expect(shadow).toMatch(/\b20px 0px 0px -8px/);
  });

  test("with nothing to offer, the menu has no New row", async ({ page }) => {
    await open(page, "nonew");
    await burger(page).click();
    await expect(menuRow(page, "Home")).toBeFocused();
    const row = shell(page).locator("[part=new-row]");
    await expect(row).toBeHidden();
    expect(await row.evaluate((el) => el.getClientRects().length)).toBe(0);
    // Tab goes from the last row to the account, past no New
    const rows = await page.locator('piperun-app-shell > [slot="menu"]').count();
    for (let i = 1; i < rows; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(who(page)).toBeFocused();
    await accessible(page);
  });

  test("the menu with New passes axe", async ({ page }) => {
    await open(page);
    await burger(page).click();
    await shell(page).locator(".new-toggle").click();
    await expect(shell(page).locator(".choices")).toBeVisible();
    await accessible(page);
  });

  for (const rows of ["few", "many"]) {
    test(`the account follows the last row with no band, ${rows} rows`, async ({ page }) => {
      await open(page, rows === "many" ? "many" : "");
      await burger(page).click();
      const sheet = shell(page).locator("piperun-menu-sheet .sheet");
      await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const [row, account] = await shell(page).evaluate((el) => {
        const root = el.shadowRoot as ShadowRoot;
        const menu = root.querySelector("piperun-menu-sheet")?.shadowRoot;
        const row = root.querySelector("[part=new-row]")?.getBoundingClientRect();
        return [
          row?.bottom ?? 0,
          menu?.querySelector(".account")?.getBoundingClientRect().top ?? -1,
        ];
      });
      // the account starts under New's rule, whether the menu fills the screen or not
      expect(Math.abs((account ?? 0) - (row ?? 0))).toBeLessThan(1);
      expect(
        await shell(page)
          .locator("piperun-menu-sheet .account")
          .evaluate((el) => getComputedStyle(el).borderTopWidth),
      ).toBe("0px");
    });
  }

  test("puts the account first when asked", async ({ page }) => {
    await open(page, "accountfirst");
    await burger(page).click();
    await shell(page)
      .locator("piperun-menu-sheet .sheet")
      .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await expect(who(page)).toBeFocused();
    const [account, home] = await Promise.all([
      shell(page).locator("piperun-menu-sheet .account").boundingBox(),
      menuRow(page, "Home").boundingBox(),
    ]);
    if (!account || !home) throw new Error("no menu");
    expect(account.y + account.height).toBeLessThanOrEqual(home.y + 0.5);
    await page.keyboard.press("Tab");
    await expect(menuRow(page, "Home")).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()?.width,
    );
    await accessible(page);
  });

  test("the menu holds the account with no entries", async ({ page }) => {
    await open(page, "empty&nonew");
    await burger(page).click();
    await expect(who(page)).toBeVisible();
    await expect(who(page)).toBeFocused();
  });

  for (const dir of ["ltr", "rtl"]) {
    test(`the profile opens the account in place and closes it again, ${dir}`, async ({ page }) => {
      await open(page, `accountfirst${dir === "rtl" ? "&dir=rtl" : ""}`);
      await burger(page).click();
      await settled(page);
      const home = menuRow(page, dir === "rtl" ? "בית" : "Home");
      await expect(who(page)).toBeFocused();
      await expect(who(page)).toHaveAttribute("aria-expanded", "false");
      await expect(who(page)).toHaveAccessibleName(
        dir === "rtl"
          ? "תפריט החשבון, mara mara · admin · Acme"
          : "Account menu, mara mara · admin · Acme",
      );
      await expect(signOut(page)).toBeHidden();
      // shut, the places follow straight after the profile and its rule
      const [row, first] = await Promise.all([who(page).boundingBox(), home.boundingBox()]);
      if (!row || !first) throw new Error("no menu");
      expect(first.y - (row.y + row.height)).toBeGreaterThanOrEqual(0);
      expect(first.y - (row.y + row.height)).toBeLessThan(3);
      // the chevron ends the row, at its end edge
      const [chevron, avatar] = await Promise.all([
        who(page).locator(".chevron").boundingBox(),
        page.locator('piperun-app-shell > [slot="menu-profile"] .avatar').boundingBox(),
      ]);
      if (!chevron || !avatar) throw new Error("no profile");
      if (dir === "rtl") expect(chevron.x).toBeLessThan(avatar.x);
      else expect(chevron.x).toBeGreaterThan(avatar.x);
      await accessible(page);

      await who(page).click();
      await expect(who(page)).toHaveAttribute("aria-expanded", "true");
      await settled(page);
      await expect(signOut(page)).toBeVisible();
      const [out, below] = await Promise.all([signOut(page).boundingBox(), home.boundingBox()]);
      if (!out || !below) throw new Error("no account");
      // the entries open under the profile, pushing the places down
      expect(out.y).toBeGreaterThan(row.y + row.height);
      expect(out.y + out.height).toBeLessThanOrEqual(below.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
        page.viewportSize()?.width,
      );
      await accessible(page);

      // a second tap closes it
      await who(page).click();
      await expect(who(page)).toHaveAttribute("aria-expanded", "false");
      await expect(signOut(page)).toBeHidden();
    });
  }

  test("Escape closes the account, then the menu, which opens again shut", async ({ page }) => {
    await open(page, "accountfirst");
    await burger(page).click();
    await expect(who(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(who(page)).toHaveAttribute("aria-expanded", "true");
    // open, Tab goes through the account's entries before the places
    await page.keyboard.press("Tab");
    await expect(page.locator('[slot="menu-account"] a')).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator('[slot="menu-account"] select')).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(signOut(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(menuRow(page, "Home")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(signOut(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(who(page)).toHaveAttribute("aria-expanded", "false");
    await expect(who(page)).toBeFocused();
    await expect(shell(page).locator("piperun-menu-sheet .sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(shell(page).locator("piperun-menu-sheet .sheet")).toBeHidden();

    // closing the menu with the account open shuts it too
    await burger(page).click();
    await expect(who(page)).toHaveAttribute("aria-expanded", "false");
    await who(page).click();
    await burger(page).click();
    await burger(page).click();
    await expect(who(page)).toHaveAttribute("aria-expanded", "false");
    await expect(signOut(page)).toBeHidden();
  });

  test("the account opens at once under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "accountfirst");
    await burger(page).click();
    await who(page).click();
    const running = await shell(page)
      .locator("piperun-menu-sheet .items")
      .evaluate((el) => el.getAnimations().length);
    expect(running).toBe(0);
    await expect(signOut(page)).toBeVisible();
  });

  test("an account that ends a long menu comes into view as it opens", async ({ page }) => {
    await open(page, "many&long");
    await burger(page).click();
    await settled(page);
    await who(page).click();
    await settled(page);
    await expect(signOut(page)).toBeInViewport();
    await expect(who(page)).toBeInViewport();
  });

  test("signed out, Sign in shows with no profile to open", async ({ page }) => {
    await open(page, "accountfirst&signedout");
    await burger(page).click();
    await settled(page);
    await expect(who(page)).toBeHidden();
    await expect(page.locator('[slot="menu-primary"] .sign-in')).toBeVisible();
    await expect(page.locator('[slot="menu-account"] select')).toBeVisible();
    await expect(page.locator('[slot="menu-account"] select')).toBeFocused();
    await accessible(page);
  });
});

test("the bar and the tabs stick as the page scrolls", async ({ page }) => {
  await open(page);
  await page.evaluate(() => scrollTo(0, 1500));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
  const bar = await shell(page).boundingBox();
  const tabs = await page.locator("piperun-nav-tabs").boundingBox();
  expect(bar?.y).toBe(0);
  const barH = await page.evaluate(() =>
    Number.parseFloat(document.documentElement.style.getPropertyValue("--bar-h")),
  );
  expect(Math.abs(barH - (bar?.height ?? 0))).toBeLessThan(1);
  expect(Math.abs((tabs?.y ?? 0) - barH)).toBeLessThan(1.5);
});

test("a bar that sticks only when wide scrolls away on a phone", async ({ page }) => {
  await open(page, "sticky=wide");
  await page.evaluate(() => scrollTo(0, 1500));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
  const bar = await shell(page).boundingBox();
  if (wide(page)) expect(bar?.y).toBe(0);
  else {
    expect(bar?.y ?? 0).toBeLessThan(0);
    expect(
      await page.evaluate(() => document.documentElement.style.getPropertyValue("--bar-h")),
    ).toBe("0px");
  }
});
