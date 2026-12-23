import { expect, type Page, test } from "@playwright/test";

// piperun-nav-tabs where layout matters: the current tab stays in view as the
// tabs take their final widths, the reader's own scroll is kept, and the row
// never scrolls up or down.

const names = [
  "code",
  "issues",
  "pulls",
  "actions",
  "projects",
  "wiki",
  "security",
  "insights",
  "settings",
];

// mount puts a row of tabs narrower than its tabs on the page, its seventh
// tab current, its words so small at first that every tab fits.
async function mount(page: Page, dir: "ltr" | "rtl") {
  await page.goto("select.html");
  await page.evaluate(
    async ({ dir, names }) => {
      document.documentElement.dir = dir;
      const box = document.createElement("div");
      box.style.width = "360px";
      box.innerHTML = `<piperun-nav-tabs label="Repository">${names
        .map(
          (n, i) =>
            `<a href="#${n}" style="font-size:2px"${i === 6 ? ' aria-current="page"' : ""}>${n}</a>`,
        )
        .join("")}</piperun-nav-tabs>`;
      document.body.prepend(box);
      await customElements.whenDefined("piperun-nav-tabs");
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
    { dir, names },
  );
}

const frames = (page: Page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// widen gives every tab its full width, as a late font does.
const widen = (page: Page) =>
  page.evaluate(() => {
    for (const a of document.querySelectorAll<HTMLElement>("piperun-nav-tabs > a"))
      a.style.fontSize = "16px";
  });

// where says how the current tab sits in the row: whole and clear of the
// fades, and how far the row is scrolled.
const where = (page: Page) =>
  page.evaluate(() => {
    const host = document.querySelector("piperun-nav-tabs") as HTMLElement;
    const row = host.shadowRoot?.querySelector("nav") as HTMLElement;
    const tab = host.querySelector('[aria-current="page"]') as HTMLElement;
    const r = row.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    return {
      overflows: row.scrollWidth > row.clientWidth,
      inView: t.left >= r.left + 23 && t.right <= r.right - 23,
      scrollLeft: row.scrollLeft,
    };
  });

for (const dir of ["ltr", "rtl"] as const) {
  test(`keeps the current tab in view as the tabs grow after the first look, ${dir}`, async ({
    page,
  }) => {
    await mount(page, dir);
    expect((await where(page)).overflows).toBe(false);
    await widen(page);
    await frames(page);
    const now = await where(page);
    expect(now.overflows).toBe(true);
    expect(now.inView).toBe(true);
  });

  test(`leaves the row where the reader scrolled it, and follows a new current tab, ${dir}`, async ({
    page,
  }) => {
    await mount(page, dir);
    await widen(page);
    await frames(page);
    // the reader scrolls the row back to its start
    await page.evaluate(() => {
      const host = document.querySelector("piperun-nav-tabs") as HTMLElement;
      const row = host.shadowRoot?.querySelector("nav") as HTMLElement;
      row.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaX: -400 }));
      row.scrollLeft = 0;
    });
    await frames(page);
    // the tabs grow again: the row stays at its start
    await page.evaluate(() => {
      for (const a of document.querySelectorAll<HTMLElement>("piperun-nav-tabs > a"))
        a.style.fontSize = "17px";
    });
    await frames(page);
    expect(Math.abs((await where(page)).scrollLeft)).toBeLessThan(1);
    // a new current tab near the end is followed again
    await page.evaluate(() => {
      const tabs = [...document.querySelectorAll("piperun-nav-tabs > a")];
      tabs[6]?.removeAttribute("aria-current");
      tabs[7]?.setAttribute("aria-current", "page");
    });
    await frames(page);
    expect((await where(page)).inView).toBe(true);
  });
}

test("the row scrolls sideways only", async ({ page }) => {
  await mount(page, "ltr");
  await widen(page);
  await frames(page);
  const row = await page.evaluate(() => {
    const host = document.querySelector("piperun-nav-tabs") as HTMLElement;
    const nav = host.shadowRoot?.querySelector("nav") as HTMLElement;
    const st = getComputedStyle(nav);
    nav.scrollTop = 40;
    return {
      overflowY: st.overflowY,
      overscrollX: st.getPropertyValue("overscroll-behavior-x"),
      scrollTop: nav.scrollTop,
      tall: nav.scrollHeight - nav.clientHeight,
    };
  });
  expect(row.overflowY).toBe("hidden");
  expect(row.overscrollX).toBe("contain");
  expect(row.scrollTop).toBe(0);
  expect(row.tall).toBeLessThanOrEqual(0);
});
