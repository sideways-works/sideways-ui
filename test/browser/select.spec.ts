import { expect, test } from "@playwright/test";

// piperun-select where layout matters: a long value in its own direction.

for (const dir of ["ltr", "rtl"] as const) {
  test(`a wrapped value in its own direction lines up where the select starts, ${dir}`, async ({
    page,
  }) => {
    await page.goto("select.html");
    const ends = await page.evaluate(async (d) => {
      document.documentElement.dir = d;
      const box = document.createElement("div");
      box.style.width = "220px";
      const other = d === "rtl" ? "ltr" : "rtl";
      const words =
        d === "rtl"
          ? "acme/platform/infrastructure-and-operations/dns-records"
          : "תשתיות ותפעול של הארגון הגדול בעולם כולו";
      box.innerHTML = `<piperun-select aria-label="x"><option dir="${other}" value="a">${words}</option></piperun-select>`;
      document.body.prepend(box);
      await customElements.whenDefined("piperun-select");
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const el = box.querySelector("piperun-select") as HTMLElement;
      const text = el.shadowRoot?.querySelector(".trigger .text") as HTMLElement;
      const t = text.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()];
      // how far each line ends from the text box's start edge
      return lines.map((r) => Math.round(d === "rtl" ? t.right - r.right : r.left - t.left));
    }, dir);
    expect(ends.length).toBeGreaterThan(1);
    for (const gap of ends) expect(gap).toBeLessThanOrEqual(1);
  });
}

for (const dir of ["ltr", "rtl"] as const) {
  test(`a description in other words reads in their direction and lines up where the list starts, ${dir}`, async ({
    page,
  }) => {
    await page.goto("select.html");
    const got = await page.evaluate(async (d) => {
      document.documentElement.dir = d;
      const words =
        d === "rtl"
          ? "Last commit: fix the release notes for version 2 and the links in every page of the guide"
          : "הקומיט האחרון: תיקון הערות השחרור לגרסה 2 ותיקון הקישורים בכל עמוד ועמוד של המדריך כולו";
      const box = document.createElement("div");
      box.style.width = "240px";
      box.innerHTML = `<piperun-select aria-label="x"><option value="a" data-description="${words}">main</option></piperun-select>`;
      document.body.prepend(box);
      await customElements.whenDefined("piperun-select");
      const el = box.querySelector("piperun-select") as HTMLElement & { showPicker(): void };
      el.showPicker();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const desc = el.shadowRoot?.querySelector(".row .desc") as HTMLElement;
      const text = desc.parentElement as HTMLElement;
      const t = text.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(desc);
      // A line of mixed words is several boxes (the number is a run of its
      // own): each line's start is the outermost of its boxes.
      const starts = new Map<number, number>();
      for (const r of range.getClientRects()) {
        const top = Math.round(r.top);
        const at = d === "rtl" ? r.right : r.left;
        const was = starts.get(top);
        starts.set(
          top,
          was === undefined ? at : d === "rtl" ? Math.max(was, at) : Math.min(was, at),
        );
      }
      return {
        direction: getComputedStyle(desc).direction,
        lines: starts.size,
        // how far each line sits from the text box's start edge
        gaps: [...starts.values()].map((at) =>
          Math.round(d === "rtl" ? t.right - at : at - t.left),
        ),
      };
    }, dir);
    expect(got.direction).toBe(dir === "rtl" ? "ltr" : "rtl");
    expect(got.lines).toBeGreaterThan(1);
    for (const gap of got.gaps) expect(gap).toBeLessThanOrEqual(1);
  });
}
