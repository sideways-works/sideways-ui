import { expect, test, vi } from "vitest";
import "../src/index";
import type { MarkdownLabels } from "../src/index";
import type { PiperunMarkdown } from "../src/markdown";

const rendered = (el: HTMLElement) =>
  new Promise<void>((done) =>
    el.addEventListener("piperun-rendered", () => done(), { once: true }),
  );

async function show(setup: (el: PiperunMarkdown) => void): Promise<ShadowRoot> {
  const el = document.createElement("piperun-markdown");
  setup(el);
  const done = rendered(el);
  document.body.append(el);
  await done;
  if (!el.shadowRoot) throw new Error("no shadow root");
  return el.shadowRoot;
}

test("shows the source as text until the renderer is in, then the document", {
  timeout: 60_000,
}, async () => {
  const el = document.createElement("piperun-markdown");
  el.source = "**bold** text";
  const done = rendered(el);
  document.body.append(el);
  expect(el.shadowRoot?.querySelector(".pending")?.textContent).toBe("**bold** text");
  await done;
  expect(el.shadowRoot?.querySelector("strong")?.textContent).toBe("bold");
  el.remove();
});

test("outside images go through the signer, each URL once, never one request per image", {
  timeout: 60_000,
}, async () => {
  const signer = vi.fn(async (urls: string[]) => urls.map((u) => `/p/${new URL(u).host}`));
  const root = await show((el) => {
    el.source =
      '![a](https://a.example/1.png) ![b](https://b.example/2.png)\n\n<picture><source srcset="https://c.example/3.png 2x"><img src="https://a.example/1.png"></picture>';
    el.signer = signer;
  });
  const srcs = [...root.querySelectorAll("img")].map((i) => i.getAttribute("src"));
  expect(srcs).toEqual(["/p/a.example", "/p/b.example", "/p/a.example"]);
  expect(root.querySelector("source")?.getAttribute("srcset")).toBe("/p/c.example 2x");
  // the images, then the picture sources: two requests for any number of images
  expect(signer.mock.calls.flatMap(([urls]) => urls).sort()).toEqual([
    "https://a.example/1.png",
    "https://b.example/2.png",
    "https://c.example/3.png",
  ]);
  expect(signer.mock.calls.length).toBeLessThanOrEqual(2);
});

test("code blocks get a copy button and alerts the page's words", { timeout: 60_000 }, async () => {
  const root = await show((el) => {
    el.source = "> [!WARNING]\n> Careful.\n\n```sh\necho hi\n```";
    el.labels = { copy: "Kopieren", warning: "Warnung" };
  });
  expect(root.querySelector(".code button.copy")?.textContent).toBe("Kopieren");
  expect(root.querySelector(".markdown-alert-title")?.textContent).toBe("Warnung");
});

test("a code block the browser can't copy is offered in a sheet", { timeout: 60_000 }, async () => {
  const root = await show((el) => {
    el.source = "```sh\necho hi\n```";
    el.labels = { copy: "Kopieren", copyTitle: "Code kopieren", copyHint: "Hier kopieren." };
  });
  const button = root.querySelector<HTMLButtonElement>(".code button.copy");
  button?.click();
  await new Promise((r) => setTimeout(r, 0));
  const sheet = root.querySelector("piperun-dialog.copy-sheet");
  expect(sheet?.getAttribute("label")).toBe("Code kopieren");
  expect(sheet?.querySelector("textarea")?.value).toBe("echo hi\n");
  expect(button?.textContent).toBe("Kopieren");
});

test("a link to a heading finds it in the shadow root", { timeout: 60_000 }, async () => {
  const root = await show((el) => {
    el.source = "# Top\n\n[down](#far-below)\n\n## Far below";
  });
  const target = root.getElementById("user-content-far-below");
  expect(target).not.toBeNull();
  const seen = vi.fn();
  if (target) target.scrollIntoView = seen;
  root.querySelector<HTMLAnchorElement>("a[href='#far-below']")?.click();
  expect(seen).toHaveBeenCalled();
  expect(location.hash).toBe("#far-below");
});

test("images for one color scheme follow the page's theme", { timeout: 60_000 }, async () => {
  document.documentElement.dataset.theme = "dark";
  const root = await show((el) => {
    el.source =
      '![d](https://x.example/d.png#gh-dark-mode-only) ![l](https://x.example/l.png#gh-light-mode-only)\n\n<picture><source media="(prefers-color-scheme: dark)" srcset="https://x.example/pd.png"><img src="https://x.example/pl.png"></picture>';
    el.signer = async (urls) => urls.map((u) => `/p/${encodeURIComponent(u)}`);
  });
  const [dark, light] = [...root.querySelectorAll<HTMLImageElement>("img[data-only]")];
  expect(dark?.hidden).toBe(false);
  expect(light?.hidden).toBe(true);
  expect(root.querySelector("source")?.getAttribute("media")).toBe("all");
  delete document.documentElement.dataset.theme;
});

test("inline renders words without a paragraph", { timeout: 60_000 }, async () => {
  const root = await show((el) => {
    el.source = "a `b` c";
    el.inline = true;
  });
  expect(root.querySelector("p")).toBeNull();
  expect(root.querySelector("span.body code")?.textContent).toBe("b");
});

test("labels written before the drawings' words still type, and those words fall back to English", () => {
  // the words an app gave before drawings, contents and footnotes had any
  const words: MarkdownLabels = {
    copy: "Kopieren",
    copied: "Kopiert",
    note: "Hinweis",
    tip: "Tipp",
    important: "Wichtig",
    warning: "Warnung",
    caution: "Vorsicht",
  };
  const el = document.createElement("piperun-markdown");
  el.labels = words;
  expect(el.labels.copy).toBe("Kopieren");
  expect(el.labels.source).toBe("Source");
  expect(el.labels.footnotes).toBe("Footnotes");
});
