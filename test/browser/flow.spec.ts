import { expect, type Page, test } from "@playwright/test";

// The flow canvas in its showcase page: what it draws, pan and zoom by
// wheel and touch, dragging and linking by pointer, editing by keyboard
// through the list, right to left, the panel, and 200 nodes.

type Box = { x: number; y: number; width: number; height: number };

const events = (page: Page) =>
  page.evaluate(() => (window as unknown as { flowEvents?: string[] }).flowEvents ?? []);

const viewport = (page: Page) =>
  page.evaluate(() => {
    const f = document.querySelector("piperun-flow") as unknown as {
      viewport: { x: number; y: number; zoom: number };
    };
    return f.viewport;
  });

const card = (page: Page, id: string) => page.locator(`piperun-flow > [data-id="${id}"]`);

async function box(page: Page, id: string): Promise<Box> {
  const b = await card(page, id).boundingBox();
  if (!b) throw new Error(`${id} isn't drawn`);
  return b;
}

async function open(page: Page, query = "") {
  await page.goto(`flow.html${query}`);
  await page.waitForFunction(() => {
    const f = document.querySelector("piperun-flow") as unknown as {
      nodes: { placed: boolean }[];
    } | null;
    return !!f?.nodes?.length && f.nodes.every((n) => n.placed);
  });
  // The start view and the layout settle over a few frames.
  await page.waitForTimeout(300);
}

test("draws every node and link, and places the ones without a position", async ({ page }) => {
  await open(page);
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("piperun-flow > [data-id]")].map(
      (e) => e.dataset.id,
    ),
  );
  expect(ids).toHaveLength(8);
  for (const id of ids) await expect(card(page, id ?? "")).toBeVisible();
  const lines = page.locator("piperun-flow .edge:not([hidden]) .line");
  await expect(lines).toHaveCount(8);
  const log = await events(page);
  expect(log.some((l) => l.startsWith("piperun-flow-layout"))).toBe(true);
  // No two placed nodes cover each other.
  const boxes = await Promise.all((ids as string[]).map((id) => box(page, id)));
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i] as Box;
      const b = boxes[j] as Box;
      const overlap =
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlap, `${ids[i]} and ${ids[j]}`).toBe(false);
    }
});

test("the wheel pans, and zooms with Control", async ({ page }) => {
  await open(page);
  const vp = page.locator("piperun-flow .viewport");
  const b = await vp.boundingBox();
  if (!b) throw new Error("no canvas");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 80);
  const before = await viewport(page);
  await page.mouse.wheel(0, 120);
  await expect.poll(async () => (await viewport(page)).y).toBeLessThan(before.y);
  const panned = await viewport(page);
  expect(panned.zoom).toBeCloseTo(before.zoom, 5);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await viewport(page)).zoom).toBeGreaterThan(panned.zoom);
});

test("one finger pans and two fingers pinch", async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, "touch is tested at the phone's width");
  await open(page);
  const before = await viewport(page);
  const moved = await page.evaluate(async () => {
    const flow = document.querySelector("piperun-flow") as HTMLElement & {
      viewport: { x: number; y: number; zoom: number };
    };
    const vp = flow.shadowRoot?.querySelector(".viewport") as HTMLElement;
    const r = vp.getBoundingClientRect();
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const touch = (id: number, x: number, y: number) =>
      new Touch({ identifier: id, target: vp, clientX: r.left + x, clientY: r.top + y });
    const send = (type: string, touches: Touch[], changed: Touch[]) =>
      vp.dispatchEvent(
        new TouchEvent(type, {
          touches,
          targetTouches: touches,
          changedTouches: changed,
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    // Pan: from 20 px in from the bottom corner, 60 px up.
    let t = touch(1, 40, r.height - 20);
    send("touchstart", [t], [t]);
    for (let i = 1; i <= 6; i++) {
      t = touch(1, 40, r.height - 20 - i * 10);
      send("touchmove", [t], [t]);
      await frame();
    }
    send("touchend", [], [t]);
    await frame();
    const panned = { ...flow.viewport };
    // Pinch: two fingers 40 px apart move to 160 px apart.
    const cx = r.width / 2;
    const cy = r.height - 60;
    let a = touch(1, cx - 20, cy);
    let b = touch(2, cx + 20, cy);
    send("touchstart", [a], [a]);
    send("touchstart", [a, b], [b]);
    for (let i = 1; i <= 6; i++) {
      a = touch(1, cx - 20 - i * 10, cy);
      b = touch(2, cx + 20 + i * 10, cy);
      send("touchmove", [a, b], [a, b]);
      await frame();
    }
    send("touchend", [a], [b]);
    send("touchend", [], [a]);
    await frame();
    return { panned, pinched: { ...flow.viewport } };
  });
  expect(moved.panned.y).toBeLessThan(before.y - 30);
  expect(moved.pinched.zoom).toBeGreaterThan(moved.panned.zoom * 1.5);
});

test("dragging a node moves it and its links, and tells the host", async ({ page }) => {
  await open(page);
  await page
    .locator("piperun-flow")
    .evaluate((f) =>
      (f as unknown as { fitView: (o: object) => Promise<boolean> }).fitView({ duration: 0 }),
    );
  await page.waitForTimeout(100);
  const b = await box(page, "lint");
  const path = page.locator('piperun-flow .edge[data-edge="e4"] .line');
  const before = await path.getAttribute("d");
  await page.mouse.move(b.x + 20, b.y + 12);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(b.x + 20 + i * 8, b.y + 12 + i * 6);
  await page.mouse.up();
  const after = await box(page, "lint");
  expect(after.x).toBeGreaterThan(b.x + 20);
  expect(await path.getAttribute("d")).not.toBe(before);
  const log = await events(page);
  const moved = log.find((l) => l.startsWith("piperun-flow-move"));
  expect(moved).toBeTruthy();
  expect(JSON.parse(moved?.slice("piperun-flow-move ".length) ?? "{}").nodes[0].id).toBe("lint");
});

test("a link dragged between ports is asked for, and a refused one says why", async ({ page }) => {
  await open(page);
  await page
    .locator("piperun-flow")
    .evaluate((f) =>
      (f as unknown as { fitView: (o: object) => Promise<boolean> }).fitView({ duration: 0 }),
    );
  await page.waitForTimeout(100);
  const drag = async (from: string, to: string) => {
    const a = await page.locator(from).boundingBox();
    const b = await page.locator(to).boundingBox();
    if (!a || !b) throw new Error("no handle");
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++)
      await page.mouse.move(
        a.x + ((b.x - a.x) * i) / 8 + a.width / 2,
        a.y + ((b.y - a.y) * i) / 8 + a.height / 2,
      );
    await page.mouse.up();
  };
  await drag(
    'piperun-flow > [data-id="push"] piperun-flow-handle[type="source"]',
    'piperun-flow > [data-id="deploy"] piperun-flow-handle[type="target"]',
  );
  const log = await events(page);
  const linked = log.find((l) => l.startsWith("piperun-flow-connect"));
  expect(JSON.parse(linked?.slice("piperun-flow-connect ".length) ?? "{}")).toEqual({
    source: "push",
    target: "deploy",
    sourcePort: null,
    targetPort: null,
  });
  // The same link again: refused, with the host's reason.
  await drag(
    'piperun-flow > [data-id="deploy"] piperun-flow-handle[type="source"]',
    'piperun-flow > [data-id="build"] piperun-flow-handle[type="target"]',
  );
  await drag(
    'piperun-flow > [data-id="deploy"] piperun-flow-handle[type="source"]',
    'piperun-flow > [data-id="build"] piperun-flow-handle[type="target"]',
  );
  await expect(page.locator("piperun-flow .toast")).toContainText("linked already");
});

test("shift and a drag on the canvas select what the box touches", async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, "a box needs a mouse and Shift");
  await open(page);
  const a = await box(page, "push");
  const b = await box(page, "build");
  await page.keyboard.down("Shift");
  await page.mouse.move(a.x - 10, a.y - 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 10, b.y + 10, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const sel = await page
    .locator("piperun-flow")
    .evaluate((f) => (f as unknown as { selection: { nodes: string[] } }).selection.nodes.sort());
  expect(sel).toEqual(["build", "push"]);
});

test("the list edits the flow by keyboard alone", async ({ page }) => {
  await open(page);
  const tree = page.locator("piperun-flow-list [role=tree]");
  await page.locator("piperun-flow-list [role=treeitem]").first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(tree.locator('[aria-selected="true"]')).toHaveCount(1);
  let sel = await page
    .locator("piperun-flow")
    .evaluate((f) => (f as unknown as { selection: { nodes: string[] } }).selection.nodes);
  expect(sel).toEqual(["nightly"]);
  // Move it.
  await page.keyboard.press("Alt+ArrowDown");
  let log = await events(page);
  const moved = log.filter((l) => l.startsWith("piperun-flow-move")).pop();
  expect(JSON.parse(moved?.slice("piperun-flow-move ".length) ?? "{}").nodes).toEqual([
    { id: "nightly", x: 0, y: 310 },
  ]);
  // Link nightly to lint: L, down to lint, Enter.
  await page.keyboard.press("l");
  for (let i = 0; i < 6; i++) {
    const name = await page.evaluate(() => {
      const list = document.querySelector("piperun-flow-list");
      const li = list?.shadowRoot?.activeElement as HTMLElement | null;
      return li?.dataset.key;
    });
    if (name === "n:lint") break;
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter");
  log = await events(page);
  const linked = log.filter((l) => l.startsWith("piperun-flow-connect")).pop();
  expect(JSON.parse(linked?.slice("piperun-flow-connect ".length) ?? "{}")).toMatchObject({
    source: "nightly",
    target: "lint",
  });
  // Select lint and delete it.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  sel = await page
    .locator("piperun-flow")
    .evaluate((f) => (f as unknown as { selection: { nodes: string[] } }).selection.nodes);
  expect(sel).toEqual(["lint"]);
  await page.keyboard.press("Delete");
  await expect(card(page, "lint")).toHaveCount(0);
  log = await events(page);
  expect(log.some((l) => l.startsWith('piperun-flow-delete {"nodes":["lint"]'))).toBe(true);
});

test("right to left mirrors the flow and its ports", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  await page.waitForTimeout(300);
  const push = await box(page, "push");
  const build = await box(page, "build");
  expect(build.x + build.width).toBeLessThan(push.x);
  const out = await page
    .locator('piperun-flow > [data-id="build"] piperun-flow-handle[type="source"]')
    .boundingBox();
  if (!out) throw new Error("no handle");
  expect(out.x).toBeLessThan(build.x + build.width / 2);
  // A panel docked on the start side narrows the canvas from there; the
  // flow's start stays in sight.
  await page
    .locator("piperun-flow")
    .evaluate((f) =>
      (f as unknown as { select: (s: object) => void }).select({ nodes: ["build"], edges: [] }),
    );
  await page.waitForTimeout(300);
  const frame = await page.locator("piperun-flow").boundingBox();
  const start = await box(page, "push");
  if (!frame) throw new Error("no canvas");
  expect(start.x).toBeGreaterThanOrEqual(frame.x);
  expect(start.x + start.width).toBeLessThanOrEqual(frame.x + frame.width);
  const controls = await page.locator("piperun-flow .controls").boundingBox();
  const canvas = await page.locator("piperun-flow").boundingBox();
  if (!controls || !canvas) throw new Error("no controls");
  expect(controls.x + controls.width).toBeGreaterThan(canvas.x + canvas.width - 30);
});

test("the panel docks on a wide screen and is a sheet on a phone", async ({ page }, info) => {
  await open(page);
  const wide = (info.project.use.viewport?.width ?? 0) >= 768;
  if (wide) await card(page, "build").click({ position: { x: 30, y: 10 } });
  else await card(page, "build").dblclick({ position: { x: 30, y: 10 } });
  if (wide) {
    await expect(page.getByRole("complementary", { name: "build" })).toBeVisible();
  } else {
    const sheet = page.getByRole("dialog", { name: "build" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  }
});

test("200 nodes lay out and drag within budget", async ({ page }) => {
  const start = Date.now();
  await open(page, "?n=200");
  const laidOut = Date.now() - start;
  const placed = await page.evaluate(
    () =>
      (document.querySelector("piperun-flow") as unknown as { nodes: { placed: boolean }[] }).nodes
        .length,
  );
  expect(placed).toBe(200);
  expect(laidOut).toBeLessThan(15_000);
  const timing = await page.evaluate(async () => {
    const flow = document.querySelector("piperun-flow") as unknown as {
      moveBy: (ids: string[], dx: number, dy: number) => boolean;
      nodes: { id: string }[];
    };
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const ids = flow.nodes.slice(0, 50).map((n) => n.id);
    let t = performance.now();
    for (let i = 0; i < 20; i++) flow.moveBy(ids, 1, 1);
    const step = (performance.now() - t) / 20;
    // The round trip a host makes on every move: the event, its new
    // data-x and data-y, and the canvas and list catching up a frame later.
    const id = ids[0] ?? "";
    t = performance.now();
    for (let i = 0; i < 5; i++) {
      flow.moveBy([id], 5, 0);
      await frame();
      await frame();
    }
    const trip = (performance.now() - t) / 5;
    return { step, trip };
  });
  // Generous: shared CI workers run several times slower than a laptop.
  expect(timing.step).toBeLessThan(250);
  expect(timing.trip).toBeLessThan(1000);
  test.info().annotations.push({
    type: "perf",
    description: `layout ${laidOut} ms, move of 50 ${timing.step.toFixed(1)} ms, host round trip ${timing.trip.toFixed(1)} ms`,
  });
});
