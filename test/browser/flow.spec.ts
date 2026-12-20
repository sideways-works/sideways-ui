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
    type Point = { identifier: number; target: EventTarget; clientX: number; clientY: number };
    // A real Touch and TouchEvent where the engine builds them; else (WebKit
    // builds neither) an event carrying the same touch lists, which is all
    // the pan and zoom code reads. Pointer events wouldn't do: that code
    // listens to touch and mouse events only.
    let real = typeof Touch === "function" && typeof TouchEvent === "function";
    try {
      if (real)
        new TouchEvent("touchstart", { touches: [new Touch({ identifier: 0, target: vp })] });
    } catch {
      real = false;
    }
    const touch = (id: number, x: number, y: number): Point => {
      const p = { identifier: id, target: vp, clientX: r.left + x, clientY: r.top + y };
      return real ? new Touch(p) : ({ ...p, pageX: p.clientX, pageY: p.clientY } as Point);
    };
    const send = (type: string, touches: Point[], changed: Point[]) => {
      const init = { bubbles: true, cancelable: true, composed: true };
      if (real)
        return vp.dispatchEvent(
          new TouchEvent(type, {
            ...init,
            touches: touches as Touch[],
            targetTouches: touches as Touch[],
            changedTouches: changed as Touch[],
          }),
        );
      const e = new Event(type, init);
      Object.defineProperties(e, {
        touches: { value: touches },
        targetTouches: { value: touches },
        changedTouches: { value: changed },
      });
      return vp.dispatchEvent(e);
    };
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
    // its head drags it down and out
    await card(page, "build").dblclick({ position: { x: 30, y: 10 } });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(250);
    const head = await sheet.locator("h2").boundingBox();
    if (!head) throw new Error("no head");
    await page.mouse.move(head.x + 20, head.y + head.height / 2);
    await page.mouse.down();
    await page.mouse.move(head.x + 20, head.y + 180, { steps: 8 });
    await page.mouse.up();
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

test("pan and zoom don't animate for a reader who asks for reduced motion", async ({ page }) => {
  await open(page);
  type View = { x: number; y: number; zoom: number };
  // Each call's view right after it and once settled; the view before.
  const run = () =>
    page.evaluate(async () => {
      const f = document.querySelector("piperun-flow") as unknown as {
        viewport: View;
        nodes: { id: string }[];
        zoomIn: () => Promise<boolean>;
        zoomTo: (z: number) => Promise<boolean>;
        fitView: () => Promise<boolean>;
        reveal: (id: string) => void;
        setViewport: (v: View) => Promise<boolean>;
      };
      const settle = () => new Promise((ok) => setTimeout(ok, 400));
      const out: { name: string; before: View; now: View; later: View }[] = [];
      const step = async (name: string, act: () => void) => {
        const before = { ...f.viewport };
        act();
        const now = { ...f.viewport };
        await settle();
        out.push({ name, before, now, later: { ...f.viewport } });
      };
      await step("zoomIn", () => void f.zoomIn());
      await step("zoomTo", () => void f.zoomTo(1.6));
      await step("fitView", () => void f.fitView());
      // Far from every node, so reveal has to move.
      await f.setViewport({ x: 5000, y: 5000, zoom: 1 });
      await step("reveal", () => f.reveal(f.nodes[0]?.id ?? ""));
      return out;
    });
  const same = (a: View, b: View) =>
    Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.zoom - b.zoom) < 1e-3;
  // Animated: nothing has moved yet right after the call.
  for (const r of await run()) {
    expect(same(r.before, r.later), `${r.name} moves`).toBe(false);
    expect(same(r.now, r.before), `${r.name} animates`).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  // Reduced: the view is where it ends up at once.
  for (const r of await run()) {
    expect(same(r.before, r.later), `${r.name} moves`).toBe(false);
    expect(same(r.now, r.later), `${r.name} jumps`).toBe(true);
  }
});

test("the view keeps clear of a top inset, fits no smaller than asked and centres at a zoom", async ({
  page,
}) => {
  await open(page);
  const flow = page.locator("piperun-flow");
  const vp = await page.locator("piperun-flow .viewport").boundingBox();
  if (!vp) throw new Error("no canvas");
  await flow.evaluate(async (f) => {
    f.setAttribute("top-inset", "48");
    await (f as unknown as { fitView: (o: object) => Promise<boolean> }).fitView({ duration: 0 });
  });
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("piperun-flow > [data-id]")].map(
      (e) => e.dataset.id ?? "",
    ),
  );
  const tops = await Promise.all(ids.map(async (id) => (await box(page, id)).y));
  expect(Math.min(...tops)).toBeGreaterThanOrEqual(vp.y + 48 - 1);
  const zoom = await flow.evaluate(async (f) => {
    const g = f as unknown as {
      fitView: (o: object) => Promise<boolean>;
      viewport: { zoom: number };
    };
    await g.fitView({ minZoom: 0.9, duration: 0 });
    return g.viewport.zoom;
  });
  expect(zoom).toBeGreaterThanOrEqual(0.9 - 1e-6);
  await flow.evaluate((f) =>
    (f as unknown as { reveal: (id: string, o: object) => void }).reveal("lint", { zoom: 1.5 }),
  );
  await expect.poll(async () => (await viewport(page)).zoom).toBeCloseTo(1.5, 3);
  await page.waitForTimeout(300);
  const b = await box(page, "lint");
  expect(Math.abs(b.x + b.width / 2 - (vp.x + vp.width / 2))).toBeLessThan(2);
  expect(Math.abs(b.y + b.height / 2 - (vp.y + 48 + (vp.height - 48) / 2))).toBeLessThan(2);
});

test("a 40 by 40 junction has ports to press at any zoom, and a middle to drag", async ({
  page,
}) => {
  await open(page, "?junction");
  // Well clear of the other nodes, so only its own ports are near.
  await page
    .locator("piperun-flow")
    .evaluate((f) =>
      (f as unknown as { moveBy: (ids: string[], dx: number, dy: number) => boolean }).moveBy(
        ["join"],
        0,
        900,
      ),
    );
  const handle = (type: string) =>
    page.locator(`piperun-flow > [data-id="join"] piperun-flow-handle[type="${type}"]`);
  // The press square: 44 px on a touch screen, 24 px with a mouse.
  const size = await page.evaluate(() => (matchMedia("(pointer: coarse)").matches ? 44 : 24));
  const reveal = (zoom: number) =>
    page
      .locator("piperun-flow")
      .evaluate(
        (f, z) =>
          (f as unknown as { reveal: (id: string, o: object) => void }).reveal("join", { zoom: z }),
        zoom,
      );
  // Which port a press at a point starts a link from, if any.
  const linkFrom = async (x: number, y: number, dx: number, dy: number) => {
    const before = await viewport(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    const from = await page.evaluate(() => {
      const h = document.querySelector("piperun-flow piperun-flow-handle[data-linking]");
      return h ? `${h.getAttribute("data-nodeid")}:${h.getAttribute("type")}` : null;
    });
    await page.mouse.up();
    // A press that starts a link doesn't pan as well.
    if (from) expect(await viewport(page)).toEqual(before);
    return from;
  };
  for (const zoom of [1, 0.6, 0.2]) {
    await reveal(zoom);
    await expect.poll(async () => (await viewport(page)).zoom).toBeCloseTo(zoom, 3);
    await page.waitForTimeout(300);
    const t = await handle("target").boundingBox();
    const s = await handle("source").boundingBox();
    if (!t || !s) throw new Error("no handles");
    // The square spans the port across and reaches out from its inner edge.
    const out = size * 0.8;
    const along = size * 0.4;
    // Out from the node, and out and along its edge, each port answers.
    expect(await linkFrom(t.x + t.width - out, t.y + t.height / 2, -20, 0), `in, at ${zoom}`).toBe(
      "join:target",
    );
    expect(
      await linkFrom(t.x - size * 0.25, t.y + t.height / 2 - along, -20, 0),
      `in, along, at ${zoom}`,
    ).toBe("join:target");
    expect(await linkFrom(s.x + out, s.y + s.height / 2, 20, 0), `out, at ${zoom}`).toBe(
      "join:source",
    );
    expect(
      await linkFrom(s.x + s.width + size * 0.25, s.y + s.height / 2 + along, 20, 0),
      `out, along, at ${zoom}`,
    ).toBe("join:source");
    // Beyond the square, nothing links (at 100%, where no other port is near).
    if (zoom === 1) expect(await linkFrom(s.x + size * 1.5, s.y + s.height / 2, 20, 0)).toBe(null);
  }
  expect(await events(page)).not.toContainEqual(expect.stringMatching(/^piperun-flow-connect/));
  // At the phone's start zoom, the middle is the node's: it drags the junction.
  await reveal(0.6);
  await page.waitForTimeout(400);
  const j = await box(page, "join");
  await page.mouse.move(j.x + j.width / 2, j.y + j.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++)
    await page.mouse.move(j.x + j.width / 2 + i * 8, j.y + j.height / 2 + i * 4);
  await page.mouse.up();
  const log = await events(page);
  const moved = log.filter((l) => l.startsWith("piperun-flow-move")).pop();
  expect(JSON.parse(moved?.slice("piperun-flow-move ".length) ?? "{}").nodes?.[0]?.id).toBe("join");
});

test("a finger near a port links it, and the canvas stays still", async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, "touch is tested at the phone's width");
  await open(page, "?junction");
  // The junction alone, with deploy just after it.
  await page.locator("piperun-flow").evaluate((f) => {
    const g = f as unknown as {
      nodes: { id: string; x: number; y: number }[];
      moveBy: (ids: string[], dx: number, dy: number) => boolean;
    };
    g.moveBy(["join"], 0, 900);
    const join = g.nodes.find((n) => n.id === "join");
    const deploy = g.nodes.find((n) => n.id === "deploy");
    if (join && deploy) g.moveBy(["deploy"], join.x + 200 - deploy.x, join.y - 40 - deploy.y);
  });
  await page
    .locator("piperun-flow")
    .evaluate((f) =>
      (f as unknown as { reveal: (id: string, o: object) => void }).reveal("join", { zoom: 0.6 }),
    );
  await expect.poll(async () => (await viewport(page)).zoom).toBeCloseTo(0.6, 3);
  await page.waitForTimeout(300);
  const s = await page
    .locator('piperun-flow > [data-id="join"] piperun-flow-handle[type="source"]')
    .boundingBox();
  const t = await page
    .locator('piperun-flow > [data-id="deploy"] piperun-flow-handle[type="target"]')
    .boundingBox();
  if (!s || !t) throw new Error("no handles");
  const before = await viewport(page);
  await page.evaluate(
    async ({ from, to }) => {
      const flow = document.querySelector("piperun-flow") as HTMLElement;
      const frame = () => new Promise((ok) => requestAnimationFrame(ok));
      // What a finger at a point lands on, inside the canvas's shadow root.
      const under = (x: number, y: number) =>
        (flow.shadowRoot?.elementFromPoint(x, y) ?? document.elementFromPoint(x, y)) as Element;
      type Point = { identifier: number; target: EventTarget; clientX: number; clientY: number };
      let real = typeof Touch === "function" && typeof TouchEvent === "function";
      try {
        if (real)
          new TouchEvent("touchstart", { touches: [new Touch({ identifier: 0, target: flow })] });
      } catch {
        real = false;
      }
      const start = under(from[0], from[1]);
      const touch = (x: number, y: number): Point => {
        const p = { identifier: 1, target: start, clientX: x, clientY: y };
        return real ? new Touch(p) : ({ ...p, pageX: x, pageY: y } as Point);
      };
      const send = (type: string, touches: Point[], changed: Point[]) => {
        const init = { bubbles: true, cancelable: true, composed: true };
        if (real)
          return start.dispatchEvent(
            new TouchEvent(type, {
              ...init,
              touches: touches as Touch[],
              targetTouches: touches as Touch[],
              changedTouches: changed as Touch[],
            }),
          );
        const e = new Event(type, init);
        Object.defineProperties(e, {
          touches: { value: touches },
          targetTouches: { value: touches },
          changedTouches: { value: changed },
        });
        return start.dispatchEvent(e);
      };
      let p = touch(from[0], from[1]);
      send("touchstart", [p], [p]);
      for (let i = 1; i <= 8; i++) {
        p = touch(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
        send("touchmove", [p], [p]);
        await frame();
      }
      send("touchend", [], [p]);
      await frame();
    },
    {
      // 30 px out from the junction's output, clear of its card.
      from: [s.x + s.width + 30, s.y + s.height / 2] as const,
      to: [t.x + t.width / 2, t.y + t.height / 2] as const,
    },
  );
  const log = await events(page);
  const linked = log.filter((l) => l.startsWith("piperun-flow-connect")).pop();
  expect(JSON.parse(linked?.slice("piperun-flow-connect ".length) ?? "{}")).toMatchObject({
    source: "join",
    target: "deploy",
  });
  expect(await viewport(page)).toEqual(before);
});

test("a press on a card is the card's, even beside another node's port", async ({ page }) => {
  await open(page);
  // Small enough that a port's press square reaches over the next card.
  await page.locator("piperun-flow").evaluate(async (f) => {
    const g = f as unknown as { fitView: (o: object) => Promise<boolean> };
    await g.fitView({ minZoom: 0.2, maxZoom: 0.3, duration: 0 });
  });
  await page.waitForTimeout(100);
  const b = await box(page, "build");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++)
    await page.mouse.move(b.x + b.width / 2 + i * 6, b.y + b.height / 2 + i * 3);
  await page.mouse.up();
  const log = await events(page);
  const moved = log.filter((l) => l.startsWith("piperun-flow-move")).pop();
  expect(JSON.parse(moved?.slice("piperun-flow-move ".length) ?? "{}").nodes?.[0]?.id).toBe(
    "build",
  );
});

test("a canvas taken out of the page mid-gesture lets go of the document", async ({ page }) => {
  await page.addInitScript(() => {
    // The move listeners on the window and the document, as they come and go.
    const live: [EventTarget, string, unknown][] = [];
    (window as unknown as { moveListeners: () => number }).moveListeners = () => live.length;
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const watched = (t: EventTarget, type: string) =>
      (t === window || t === document) && (type === "mousemove" || type === "touchmove");
    EventTarget.prototype.addEventListener = function (type, fn, opts) {
      if (watched(this, type) && !live.some(([t, y, f]) => t === this && y === type && f === fn))
        live.push([this, type, fn]);
      return add.call(this, type, fn, opts);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, opts) {
      const i = live.findIndex(([t, y, f]) => t === this && y === type && f === fn);
      if (i >= 0) live.splice(i, 1);
      return remove.call(this, type, fn, opts);
    };
  });
  const count = () =>
    page.evaluate(() => (window as unknown as { moveListeners: () => number }).moveListeners());
  for (const what of ["link", "drag"] as const) {
    await open(page);
    await page
      .locator("piperun-flow")
      .evaluate((f) =>
        (f as unknown as { fitView: (o: object) => Promise<boolean> }).fitView({ duration: 0 }),
      );
    await page.waitForTimeout(100);
    const before = await count();
    const from =
      what === "link"
        ? await page
            .locator('piperun-flow > [data-id="push"] piperun-flow-handle[type="source"]')
            .boundingBox()
        : await box(page, "lint");
    if (!from) throw new Error("nothing to press");
    const x = from.x + (what === "link" ? from.width / 2 : 20);
    const y = from.y + (what === "link" ? from.height / 2 : 12);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 4; i++) await page.mouse.move(x + i * 10, y + i * 5);
    expect(await count(), what).toBeGreaterThan(before);
    await page.evaluate(() => {
      (window as unknown as { flowEvents: string[] }).flowEvents = [];
      document.querySelector("piperun-flow")?.remove();
    });
    expect(await count(), what).toBe(before);
    await page.mouse.up();
    expect(await events(page), what).toEqual([]);
  }
});
