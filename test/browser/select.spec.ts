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
