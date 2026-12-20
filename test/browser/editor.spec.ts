import { expect, type Locator, type Page, test } from "@playwright/test";

// piperun-editor where layout matters: the toolbar that floats above a
// phone's keyboard, each line's own direction, and the completion list
// inside the editor's card.

type Rect = { left: number; right: number; top: number; bottom: number; width: number };

const rect = (l: Locator) =>
  l.evaluate((el): Rect => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
  });

async function open(page: Page, dir: "ltr" | "rtl" = "ltr") {
  await page.goto("editor.html");
  await page.evaluate((d) => {
    document.documentElement.dir = d;
  }, dir);
  await expect(page.locator("#body .cm-content")).toBeVisible();
}

// type puts text at the end of the editor's text, through the keyboard.
async function typeAtEnd(page: Page, editor: Locator, text: string) {
  await editor.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(text);
}

// fill gives an editor its text through its value.
const fill = (editor: Locator, text: string) =>
  editor.evaluate((el, t) => {
    (el as HTMLElement & { value: string }).value = t;
  }, text);

test("a line takes the direction of its own words", async ({ page }) => {
  await open(page);
  const editor = page.locator("#body");
  await fill(editor, "An English line\n\nשורה בעברית עם English באמצע\n\n# כותרת");
  const lines = editor.locator(".cm-line");
  await expect(lines.nth(2)).toHaveText(/^שורה/);
  const dirs = await lines.evaluateAll((all) => all.map((l) => getComputedStyle(l).direction));
  expect(dirs).toEqual(["ltr", "ltr", "rtl", "ltr", "rtl"]);
  // the Hebrew line sits against the right edge, as right to left text does
  const content = await rect(editor.locator(".cm-content"));
  const text = await lines.nth(2).evaluate((l) => {
    const r = document.createRange();
    r.selectNodeContents(l);
    return r.getBoundingClientRect().right;
  });
  expect(content.right - text).toBeLessThan(24);
});

test("a line with no words of its own follows the page", async ({ page }) => {
  await open(page, "rtl");
  const editor = page.locator("#body");
  await fill(editor, "שלום\n\n12 + 3\nhello");
  const dirs = await editor
    .locator(".cm-line")
    .evaluateAll((all) => all.map((l) => getComputedStyle(l).direction));
  expect(dirs).toEqual(["rtl", "rtl", "rtl", "ltr"]);
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`the @ list stays inside the editor's card, ${dir}`, async ({ page }) => {
    await open(page, dir);
    const editor = page.locator("#body");
    await fill(editor, "");
    // a long line puts the @ near the far edge of the card
    const words = dir === "rtl" ? "שלום לכולם, ".repeat(6) : "Hello everyone, ".repeat(6);
    await typeAtEnd(page, editor, `${words}@a`);
    const list = editor.locator(".cm-tooltip-autocomplete");
    await expect(list).toBeVisible();
    await expect(list.getByText("@a-very-long-login-name-that-goes-on-and-on")).toBeVisible();
    const card = await rect(editor.locator("[part=box]"));
    const at = await rect(list);
    const width = page.viewportSize()?.width ?? 0;
    expect(at.left).toBeGreaterThanOrEqual(Math.max(0, card.left) - 1);
    expect(at.right).toBeLessThanOrEqual(Math.min(width, card.right) + 1);
    // nothing in it runs past its edge
    const overflow = await list.evaluate((el) => {
      const ul = el.querySelector("ul");
      return ul ? ul.scrollWidth - ul.clientWidth : 0;
    });
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("the toolbar keeps its place while it floats above the keyboard", async ({ page }) => {
  await open(page);
  const coarse = await page.evaluate(
    () => matchMedia("(pointer: coarse)").matches && !!window.visualViewport,
  );
  test.skip(!coarse, "the toolbar floats only on a touch screen");
  const editor = page.locator("#body");
  await fill(editor, "A short description");
  const below = page.locator("#form .controls");
  // where the buttons below the editor sit on the page, not in the window
  const at = () => below.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await at();
  await editor.locator(".cm-content").click();
  await expect(editor.locator("[part=toolbar]")).toHaveClass(/floating/);
  expect(await at()).toBeCloseTo(before, 0);
  // a tap below the editor lands where it was aimed, as the toolbar goes back
  const submit = page.locator("#form button[type=submit]");
  await submit.tap();
  await expect(editor.locator("[part=toolbar]")).not.toHaveClass(/floating/);
  expect(await at()).toBeCloseTo(before, 0);
  await expect(page.locator("#sent")).toHaveText("A short description");
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`a toolbar wider than the screen scrolls inside the editor, ${dir}`, async ({ page }) => {
    await open(page, dir);
    const editor = page.locator("#body");
    const tools = editor.locator("[part=toolbar] .tools");
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    // the editor never widens the page, and the switch to the source stays whole on screen
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    const mode = await rect(editor.locator("[part=toolbar] .mode"));
    expect(mode.left).toBeGreaterThanOrEqual(0);
    expect(mode.right).toBeLessThanOrEqual(width);
    const wide = await tools.evaluate((t) => t.scrollWidth > t.clientWidth + 1);
    test.skip(!wide, "the buttons fit at this width");
    // an end with more past it fades out: the end in the reading direction
    const fades = () =>
      tools.evaluate((t) => [
        (t as HTMLElement).style.getPropertyValue("--fade-left"),
        (t as HTMLElement).style.getPropertyValue("--fade-right"),
      ]);
    await editor.locator(".cm-content").click();
    await expect(tools).toHaveAttribute("data-fade", "");
    expect(await fades()).toEqual(dir === "ltr" ? ["0px", "24px"] : ["24px", "0px"]);
    // arrows along the buttons scroll them, and only them, to keep the focused one clear of the fade
    await tools.locator("button").first().focus();
    const box = await rect(tools);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(dir === "ltr" ? "ArrowRight" : "ArrowLeft");
      const at = await rect(editor.locator("[part=toolbar] button:focus"));
      expect(at.left).toBeGreaterThanOrEqual(box.left + 23);
      expect(at.right).toBeLessThanOrEqual(box.right - 23);
    }
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
    expect(await fades()).toEqual(["24px", "24px"]);
  });
}

test("in a sheet, the toolbar floats above the keyboard, not off the sheet", async ({ page }) => {
  await open(page);
  const coarse = await page.evaluate(
    () => matchMedia("(pointer: coarse)").matches && !!window.visualViewport,
  );
  test.skip(!coarse, "the toolbar floats only on a touch screen");
  await page.locator("#open-sheet").tap();
  const sheet = page.locator("#sheet dialog");
  await expect(sheet).toHaveClass(/sheet/);
  const editor = page.locator("#sheet-comment");
  await editor.locator(".cm-content").tap();
  const bar = editor.locator("[part=toolbar]");
  await expect(bar).toHaveClass(/floating/);
  // the bar's bottom is the bottom of what the window shows, across its width
  const placed = async () => {
    const at = await rect(bar);
    const view = await page.evaluate(() => {
      const vv = window.visualViewport as VisualViewport;
      return { bottom: vv.offsetTop + vv.height, width: document.documentElement.clientWidth };
    });
    expect(at.bottom).toBeCloseTo(view.bottom, 0);
    expect(at.top).toBeGreaterThan(0);
    expect(at.left).toBeCloseTo(0, 0);
    expect(at.right).toBeCloseTo(view.width, 0);
    // nothing covers it: a press there reaches the bar
    const hit = await bar.evaluate((b) => {
      const r = b.getBoundingClientRect();
      const root = b.getRootNode() as ShadowRoot;
      const el = root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!el && b.contains(el);
    });
    expect(hit).toBe(true);
  };
  await placed();
  // halfway through a drag, the sheet moves and the bar stays
  await sheet.evaluate((d) => {
    d.setAttribute("data-dragging", "");
    (d as HTMLElement).style.setProperty("--sheet-drag", "40px");
  });
  await placed();
  // as does a sheet whose words scroll
  await sheet.evaluate((d) => {
    d.removeAttribute("data-dragging");
    (d as HTMLElement).style.removeProperty("--sheet-drag");
    d.scrollTop = d.scrollHeight;
  });
  await placed();
  // and the @ list opens inside the editor's card
  await page.keyboard.type("@a");
  const list = editor.locator(".cm-tooltip-autocomplete");
  await expect(list).toBeVisible();
  const card = await rect(editor.locator("[part=box]"));
  const at = await rect(list);
  expect(at.left).toBeGreaterThanOrEqual(card.left - 1);
  expect(at.right).toBeLessThanOrEqual(card.right + 1);
  expect(at.top).toBeGreaterThanOrEqual(0);
  // closing the sheet takes the bar with it
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(sheet).not.toHaveAttribute("open");
  await expect(bar).not.toHaveClass(/floating/);
  expect(await bar.evaluate((b) => b.hasAttribute("popover"))).toBe(false);
});

test.describe("piperun-code-editor", () => {
  for (const dir of ["ltr", "rtl"] as const) {
    test(`code stays left to right and scrolls in its own box, ${dir}`, async ({ page }) => {
      await open(page, dir);
      const code = page.locator("#code");
      await expect(code.locator(".cm-content")).toBeVisible();
      await expect(code.locator(".cm-content")).toHaveAttribute("dir", "ltr");
      // the numbers sit at the left, before the code, in either page
      const gutter = await rect(code.locator(".cm-gutters"));
      const text = await rect(code.locator(".cm-content"));
      expect(gutter.right).toBeLessThanOrEqual(text.left + 1);
      // the language's colours: Go's keywords are coloured
      await expect
        .poll(() => code.locator(".cm-line").first().locator("span").count())
        .toBeGreaterThan(0);
      const width = await page.evaluate(() => document.documentElement.clientWidth);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      const box = await rect(code.locator("[part=box]"));
      expect(box.right).toBeLessThanOrEqual(width + 1);
      const scroller = code.locator(".cm-scroller");
      const wide = await scroller.evaluate((s) => s.scrollWidth > s.clientWidth);
      if (width < 600) expect(wide).toBe(true);
      // wrapped, the long paragraph doesn't scroll
      const wrapped = page.locator("#code-wrap .cm-scroller");
      expect(await wrapped.evaluate((s) => s.scrollWidth <= s.clientWidth + 1)).toBe(true);
    });
  }

  test("typing sends input, leaving sends change, the form gets the text, reset returns", async ({
    page,
  }) => {
    await open(page);
    const code = page.locator("#code");
    await expect(code.locator(".cm-content")).toBeVisible();
    await page.evaluate(() => {
      const el = document.querySelector("#code") as HTMLElement & { value: string };
      (window as unknown as { seen: string[] }).seen = [];
      const seen = (window as unknown as { seen: string[] }).seen;
      el.addEventListener("input", () => seen.push("input"));
      el.addEventListener("change", () => seen.push("change"));
    });
    await code.locator(".cm-line").first().click();
    await page.keyboard.press("Home");
    await page.keyboard.type("// x\n");
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    expect((await seen()).filter((s) => s === "input").length).toBeGreaterThan(0);
    expect(await seen()).not.toContain("change");
    // Escape, then Tab, leaves the editor
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    expect(await code.evaluate((el) => el.matches(":focus-within"))).toBe(false);
    expect(await seen()).toContain("change");
    await page.locator("#code-form button[type=submit]").click();
    await expect(page.locator("#code-sent")).toHaveText(/^\/\/ x\npackage main/);
    await page.locator("#code-form button[type=reset]").click();
    expect(await code.evaluate((el) => (el as HTMLElement & { value: string }).value)).toMatch(
      /^package main/,
    );
  });

  test("an empty required editor stops the form", async ({ page }) => {
    await open(page);
    const valid = await page.locator("#code").evaluate((el) => {
      const c = el as HTMLElement & { value: string; checkValidity(): boolean };
      c.value = "";
      return c.checkValidity();
    });
    expect(valid).toBe(false);
  });
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`a table's headers break only between words, and a wide table scrolls in its own box, ${dir}`, async ({
    page,
  }) => {
    await open(page, dir);
    const editor = page.locator("#body");
    await fill(
      editor,
      [
        "Before the table.",
        "",
        "| Client | Version | Repository | Configuration | Maintainers | מאגר נתונים | 設定ファイル |",
        "|:--|:-:|--|--|--|--|--|",
        "| git | 2.47.1 | acme/platform/dns | on | dana-k | כן | はい |",
        "",
        "After the table.",
      ].join("\n"),
    );
    const table = editor.locator(".cm-md-table");
    await expect(table.locator("th")).toHaveCount(7);
    // every word of a header, and every Latin or Hebrew word of a cell, sits on one line (a
    // path may break after a slash)
    const broken = await table.locator("th, td:not(:last-child)").evaluateAll((ths) =>
      ths.flatMap((th) => {
        const text = th.firstChild;
        if (!(text instanceof Text)) return [];
        const out: string[] = [];
        for (const m of (text.data.match(/[^\s/]+/g) ?? []).map((w) => ({
          w,
          at: text.data.indexOf(w),
        }))) {
          const r = document.createRange();
          r.setStart(text, m.at);
          r.setEnd(text, m.at + m.w.length);
          const tops = new Set(
            [...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)),
          );
          if (tops.size > 1) out.push(m.w);
        }
        return out;
      }),
    );
    expect(broken).toEqual([]);
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    const box = await rect(editor.locator("[part=box]"));
    expect(box.right).toBeLessThanOrEqual(width + 1);
    // at a phone's width the table is wider than the editor and scrolls inside its own box
    const sizes = await table.evaluate((t) => ({ scroll: t.scrollWidth, client: t.clientWidth }));
    if (width < 600) expect(sizes.scroll).toBeGreaterThan(sizes.client);
    const at = await rect(table);
    expect(at.left).toBeGreaterThanOrEqual(box.left - 1);
    expect(at.right).toBeLessThanOrEqual(box.right + 1);
  });
}
