import { expect, type Locator, type Page, test } from "@playwright/test";

// Dragging a sheet down to close it (piperun-dialog's, in the editor
// showcase): from its handle or its heading with any pointer, and by a
// finger pulling its content down while it is at its top.

test.skip(({ hasTouch }) => !hasTouch, "sheets are tested at the phone's width");

async function open(page: Page): Promise<Locator> {
  await page.goto("editor.html");
  await page.locator("#open-sheet").tap();
  const dialog = page.locator("#sheet dialog");
  await expect(dialog).toHaveClass(/sheet/);
  // the sheet's slide in is over
  await page.waitForTimeout(250);
  return dialog;
}

// watchDrag keeps how far the sheet was moved each time that changed, in
// pixels, and its height, on the host's data-moves.
const watchDrag = (page: Page) =>
  page.locator("#sheet").evaluate((s) => {
    const d = s.shadowRoot?.querySelector("dialog") as HTMLElement;
    const moves: number[] = [];
    const height = d.getBoundingClientRect().height;
    const read = (style: string | null) => {
      const m = /--sheet-drag:\s*([\d.]+)px/.exec(style ?? "");
      if (m) moves.push(Number(m[1]));
    };
    new MutationObserver((records) => {
      for (const r of records) read(r.oldValue);
      read(d.getAttribute("style"));
      s.dataset.moves = JSON.stringify({ moves, height });
    }).observe(d, { attributes: true, attributeFilter: ["style"], attributeOldValue: true });
  });

const moves = async (page: Page): Promise<{ moves: number[]; height: number }> =>
  JSON.parse((await page.locator("#sheet").getAttribute("data-moves")) ?? "{}");

const isOpen = (page: Page) => page.locator("#sheet").evaluate((el) => el.hasAttribute("open"));

async function center(l: Locator) {
  const box = await l.boundingBox();
  if (!box) throw new Error("not shown");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// mouseDrag presses at l's middle, moves down by dy in steps, holds still
// for hold milliseconds and lets go.
async function mouseDrag(page: Page, l: Locator, dy: number, hold = 0) {
  const at = await center(l);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y + dy, { steps: 8 });
  if (hold) await page.waitForTimeout(hold);
  await page.mouse.up();
}

// swipe sends a finger from l's middle by (dx, dy) in ten moves, as touch
// events: real Touch objects where the engine builds them, else events
// carrying the same lists (WebKit builds neither). It answers whether the
// moves were held from the browser.
const swipe = (l: Locator, dx: number, dy: number) =>
  l.evaluate(
    async (el, [dx = 0, dy = 0]) => {
      const r = el.getBoundingClientRect();
      const x0 = r.left + r.width / 2;
      const y0 = r.top + Math.min(r.height / 2, 20);
      const real = (() => {
        try {
          new TouchEvent("touchstart", { touches: [new Touch({ identifier: 0, target: el })] });
          return true;
        } catch {
          return false;
        }
      })();
      const point = (x: number, y: number) => {
        const p = { identifier: 7, target: el, clientX: x, clientY: y, pageX: x, pageY: y };
        return real ? new Touch(p) : (p as unknown as Touch);
      };
      const send = (type: string, t: Touch, down: boolean) => {
        const init = { bubbles: true, composed: true, cancelable: true };
        const lists = {
          touches: down ? [t] : [],
          targetTouches: down ? [t] : [],
          changedTouches: [t],
        };
        const e = real ? new TouchEvent(type, { ...init, ...lists }) : new Event(type, init);
        if (!real) {
          for (const [k, v] of Object.entries(lists)) Object.defineProperty(e, k, { value: v });
        }
        el.dispatchEvent(e);
        return e.defaultPrevented;
      };
      send("touchstart", point(x0, y0), true);
      const held: boolean[] = [];
      let last = point(x0, y0);
      for (let i = 1; i <= 10; i++) {
        last = point(x0 + (dx * i) / 10, y0 + (dy * i) / 10);
        held.push(send("touchmove", last, true));
        await new Promise((d) => setTimeout(d, 16));
      }
      send("touchend", last, false);
      return held.every(Boolean) ? "held" : held.some(Boolean) ? "partly" : "free";
    },
    [dx, dy],
  );

test("the handle drags it down and out with a pointer", async ({ page }) => {
  const dialog = await open(page);
  // it slides the rest of the way out before it closes
  await watchDrag(page);
  await mouseDrag(page, page.locator("#sheet .handle"), 300);
  await expect.poll(() => isOpen(page)).toBe(false);
  const seen = await moves(page);
  expect(Math.max(...seen.moves)).toBeCloseTo(seen.height, 0);
  await expect(dialog).not.toHaveAttribute("data-dragging");
});

test("the heading drags it too, and a short drag held still springs back", async ({ page }) => {
  const dialog = await open(page);
  const heading = page.locator("#sheet h2");
  await mouseDrag(page, heading, 40, 200);
  await page.waitForTimeout(250);
  expect(await isOpen(page)).toBe(true);
  expect(
    await dialog.evaluate((d) => (d as HTMLElement).style.getPropertyValue("--sheet-drag")),
  ).toBe("");
  await mouseDrag(page, heading, 300);
  await expect.poll(() => isOpen(page)).toBe(false);
});

test("the handle takes presses at least 44 pixels tall", async ({ page }) => {
  await open(page);
  const handle = page.locator("#sheet .handle");
  const box = await handle.boundingBox();
  if (!box) throw new Error("no handle");
  // a press 40 pixels below the handle's top still lands on it
  const hit = await handle.evaluate((h, y) => {
    const r = h.getBoundingClientRect();
    const root = h.getRootNode() as ShadowRoot;
    return root.elementFromPoint(r.left + r.width / 2, y) === h;
  }, box.y + 40);
  expect(hit).toBe(true);
});

test("a finger on the handle or the heading is held from the browser", async ({ page }) => {
  await open(page);
  expect(await swipe(page.locator("#sheet .handle"), 0, 200)).toBe("held");
  expect(await swipe(page.locator("#sheet h2"), 0, 200)).toBe("held");
});

test("a finger pulling the content down from its top closes it", async ({ page }) => {
  await open(page);
  expect(await swipe(page.locator("#sheet p").first(), 0, 300)).toBe("held");
  await expect.poll(() => isOpen(page)).toBe(false);
});

test("content scrolled down, a sideways swipe and the editor keep their own gestures", async ({
  page,
}) => {
  const dialog = await open(page);
  const words = page.locator("#sheet p").first();
  expect(await swipe(words, 200, 40)).toBe("free");
  expect(await swipe(page.locator("#sheet-comment .cm-content"), 0, 300)).toBe("free");
  // a sheet long enough to scroll, scrolled away from its top
  await page.locator("#sheet").evaluate((s) => {
    for (let i = 0; i < 12; i++)
      s.append(Object.assign(document.createElement("p"), { textContent: "More words." }));
  });
  await dialog.evaluate((d) => {
    d.scrollTop = 80;
  });
  expect(await dialog.evaluate((d) => d.scrollTop)).toBeGreaterThan(0);
  expect(await swipe(page.locator("#sheet p").last(), 0, 300)).toBe("free");
  await page.waitForTimeout(250);
  expect(await isOpen(page)).toBe(true);
});

test("under reduced motion it closes at once, without sliding", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await watchDrag(page);
  await mouseDrag(page, page.locator("#sheet .handle"), 300);
  expect(await isOpen(page)).toBe(false);
  // closed where the finger left it, not slid out first
  const seen = await moves(page);
  expect(Math.max(...seen.moves)).toBeLessThan(seen.height - 10);
});

test("a dialog that must be answered doesn't drag", async ({ page }) => {
  await open(page);
  await page.locator("#sheet").evaluate((s) => s.setAttribute("no-close", ""));
  await mouseDrag(page, page.locator("#sheet h2"), 300);
  expect(await swipe(page.locator("#sheet p").first(), 0, 300)).toBe("free");
  await page.waitForTimeout(250);
  expect(await isOpen(page)).toBe(true);
});

test("a real finger drags it from the heading and from the content (Chromium)", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "real touches go through the DevTools protocol");
  const cdp = await page.context().newCDPSession(page);
  const finger = async (l: Locator, dy: number) => {
    const at = await center(l);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", y: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: at.x, y, id: 1 }],
      });
    await send("touchStart", at.y);
    for (let i = 1; i <= 10; i++) {
      await send("touchMove", at.y + (dy * i) / 10);
      await page.waitForTimeout(16);
    }
    await send("touchEnd", at.y + dy);
  };
  await open(page);
  await finger(page.locator("#sheet h2"), 300);
  await expect.poll(() => isOpen(page)).toBe(false);
  await page.locator("#open-sheet").tap();
  await page.waitForTimeout(250);
  await finger(page.locator("#sheet p").first(), 300);
  await expect.poll(() => isOpen(page)).toBe(false);
});

test("a select's sheet drags from its head and from its list at the top", async ({ page }) => {
  await page.goto("select.html");
  const select = page.locator("#branch");
  const shown = () => select.evaluate((s) => !!s.shadowRoot?.querySelector(".pop.open"));
  await select.locator(".trigger").tap();
  await expect.poll(shown).toBe(true);
  await page.waitForTimeout(250);
  // the close button in the head is a button, not a grip
  await mouseDrag(page, select.locator(".head .title"), 300);
  await expect.poll(shown).toBe(false);
  await select.locator(".trigger").tap();
  await expect.poll(shown).toBe(true);
  await page.waitForTimeout(250);
  // the filter keeps its own gestures; the list, at its top, pulls the sheet
  expect(await swipe(select.locator(".filter input"), 0, 300)).toBe("free");
  expect(await swipe(select.locator(".row").first(), 0, 300)).toBe("held");
  await expect.poll(shown).toBe(false);
});
