import { readFileSync } from "node:fs";
import { join } from "node:path";
import { toHtml } from "hast-util-to-html";
import { describe, expect, test } from "vitest";
import { forgeOf, type MarkdownContext } from "../src/markdown/context";
import { resolve } from "../src/markdown/place";
import { render } from "../src/markdown/render";

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, "markdown", `${name}.md`), "utf8");
const proxy = (u: string) => `/api/v1/image-proxy?url=${encodeURIComponent(u)}`;

const plugin: MarkdownContext = {
  ...forgeOf("https://github.com/acme/plugins.git"),
  ref: "0123abc",
  path: "steps/go/README.md",
  files: "/api/v1/plugin-installs/go/files/",
};

const html = async (name: string, context?: MarkdownContext) =>
  toHtml(await render(fixture(name), { context, proxy }));

// Each fixture's sanitized HTML, kept beside it: a change to what a
// document renders to shows in review.
describe("fixtures", () => {
  for (const name of [
    "gfm",
    "alerts",
    "html",
    "code",
    "diagrams",
    "emoji",
    "headings",
    "frontmatter",
  ]) {
    test(name, { timeout: 60_000 }, async () => {
      await expect(`${await html(name)}\n`).toMatchFileSnapshot(`markdown/${name}.html`);
    });
  }
  test("context", { timeout: 60_000 }, async () => {
    await expect(`${await html("context", plugin)}\n`).toMatchFileSnapshot("markdown/context.html");
  });
});

test("tables keep their alignment", async () => {
  const out = await html("gfm");
  expect(out).toContain('<th align="center">Center</th>');
  expect(out).toContain('<td align="right">c | d</td>');
});

test("task lists are read-only checkboxes", async () => {
  const out = await html("gfm");
  expect(out).toContain('<input type="checkbox" checked disabled>');
  expect(out).not.toMatch(/<input(?![^>]*disabled)/);
});

test("two spaces at a line's end break it", async () => {
  expect(toHtml(await render("one  \ntwo"))).toBe("<p>one<br>\ntwo</p>");
});

test("autolinks, footnotes and entities", async () => {
  const out = await html("gfm");
  expect(out).toContain('href="http://www.example.com"');
  expect(out).toContain('href="mailto:ops@example.com"');
  expect(out).toContain('id="user-content-fn-note"');
  expect(out).toContain('href="#fn-note"');
  expect(out).toContain("©");
  expect(out).toContain("<br>");
});

test("each alert kind becomes GitHub's alert markup", async () => {
  const out = await html("alerts");
  for (const k of ["note", "tip", "important", "warning", "caution"]) {
    expect(out).toContain(`markdown-alert markdown-alert-${k}`);
  }
  expect(out).toContain("<blockquote>");
});

test("allowed HTML stays and outside images go through the proxy", async () => {
  const out = await html("html");
  for (const tag of [
    "<details>",
    "<summary>",
    "<kbd>",
    "<sub>",
    "<sup>",
    "<picture>",
    "<ins>",
    "<dl>",
  ]) {
    expect(out).toContain(tag);
  }
  expect(out).toContain('<p align="center">');
  expect(out).toMatch(/<img[^>]*width="120"[^>]*height="40"[^>]*align="right"/);
  expect(out).toContain(`srcset="${proxy("https://example.com/dark.png")}"`);
  expect(out).toContain('media="(prefers-color-scheme: dark)"');
  expect(out).toContain('data-only="dark"');
  expect(out).toContain('data-only="light"');
  expect(out).not.toMatch(/\s(src|srcset)="https:/);
});

test("without a proxy an outside image is a link naming its host", async () => {
  const out = toHtml(await render("![Logo](https://cdn.example.com/x.png)"));
  expect(out).not.toContain("<img");
  expect(out).toContain('href="https://cdn.example.com/x.png"');
  expect(out).toContain("Logo · cdn.example.com");
});

test("code is highlighted with GitHub's grammars, unknown languages stay plain", async () => {
  const out = await html("code");
  expect(out).toContain('<code class="language-go"><span class="pl-k">package</span>');
  expect(out).toMatch(/<code class="language-yaml">.*pl-ent/);
  expect(out).toContain('<code class="language-no-such-language">stays plain');
  // a drawn kind's source stays plain behind its drawing
  expect(out).toContain('<code class="language-geojson">{"type"');
  expect(out).toContain('<code class="language-stl">');
});

test("math is MathML, mermaid stays a code block for the browser", async () => {
  const out = await html("diagrams");
  expect(out.match(/<math/g)?.length).toBe(4);
  expect(out).toContain('<annotation encoding="application/x-tex">a^2 + b^2</annotation>');
  expect(out).toContain('<code class="language-mermaid">graph TD');
});

test("emoji shortcodes, never in code", async () => {
  const out = await html("emoji");
  expect(out).toContain("🚀");
  expect(out).toContain("🎉");
  expect(out).toContain("👍");
  expect(out).toContain(":not-an-emoji:");
  expect(out).toContain("<code>:tada:</code>");
});

test("headings get GitHub's slugs, prefixed, with links to themselves", async () => {
  const out = await html("headings");
  expect(out).toContain('id="user-content-install-it"');
  expect(out).toContain('id="user-content-install-it-1"');
  expect(out).toContain('href="#ünïcode--symbols"');
  expect(out).toContain('<a href="#install-it-1"');
});

test("front matter is a table", async () => {
  const out = await html("frontmatter");
  expect(out).toMatch(/^<table><thead><tr><th>title<\/th><th>tags<\/th><th>owner<\/th>/);
});

test("a repository's document links into it and to its forge", async () => {
  const out = await html("context", plugin);
  expect(out).toContain('src="/api/v1/plugin-installs/go/files/steps/go/docs/diagram.png"');
  expect(out).toContain('src="/api/v1/plugin-installs/go/files/assets/logo.svg"');
  expect(out).toContain('alt="outside"');
  expect(out).not.toContain("escape.png");
  expect(out).toContain(
    'href="https://github.com/acme/plugins/blob/0123abc/steps/go/docs/guide.md#setup"',
  );
  expect(out).toContain('href="https://github.com/acme/plugins/issues/12"');
  expect(out).toContain('href="https://github.com/acme/other/issues/3"');
  expect(out).toContain(
    'href="https://github.com/acme/plugins/commit/1234567890abcdef1234567890abcdef12345678"',
  );
  expect(out).toContain('href="https://github.com/octocat"');
  expect(out).toContain('srcset="/api/v1/plugin-installs/go/files/steps/go/docs/dark.png 2x"');
});

test("a GitLab repository's references link the GitLab way", async () => {
  const out = toHtml(
    await render("See #4 and @someone.", {
      context: { ...forgeOf("git@gitlab.com:group/project.git"), ref: "main" },
    }),
  );
  expect(out).toContain('href="https://gitlab.com/group/project/-/issues/4"');
  expect(out).toContain('href="https://gitlab.com/someone"');
});

test("a nested repository's references link to it, not to its group", async () => {
  const forge = { kind: "gitlab" as const, url: "https://forge.example" };
  const out = toHtml(
    await render(
      "See #12, acme/platform/dns#7, acme/platform/dns@1234567890abcdef, acme/web#3 and " +
        "`acme/platform/dns#8`; [acme/platform/dns#9](https://elsewhere.example).",
      { context: { forge, repository: "acme/platform/dns" } },
    ),
  );
  expect(out).toContain('href="https://forge.example/acme/platform/dns/-/issues/12"');
  expect(out).toContain('href="https://forge.example/acme/platform/dns/-/issues/7"');
  expect(out).toContain(">acme/platform/dns#7</a>");
  expect(out).toContain('href="https://forge.example/acme/platform/dns/-/commit/1234567890abcdef"');
  expect(out).toContain(">acme/platform/dns@1234567</a>");
  expect(out).toContain('href="https://forge.example/acme/web/-/issues/3"');
  expect(out).not.toContain("acme/platform/-/issues");
  expect(out).toContain("<code>acme/platform/dns#8</code>");
  expect(out).toContain('href="https://elsewhere.example"');
  expect(out).not.toContain("issues/8");
  expect(out).not.toContain("issues/9");
});

test("a reference from a two-part repository to a nested one links to the nested one", async () => {
  const out = toHtml(
    await render("Fixed by acme/platform/dns#7 and #2.", {
      context: { forge: { kind: "github", url: "https://forge.example" }, repository: "acme/web" },
    }),
  );
  expect(out).toContain('href="https://forge.example/acme/platform/dns/issues/7"');
  expect(out).toContain('href="https://forge.example/acme/web/issues/2"');
  expect(out).not.toContain("platform/dns#7</a>#");
});

test("inline renders a line of words without its paragraph", async () => {
  const out = toHtml(await render("**bold** and `code`", { inline: true }));
  expect(out).toBe("<strong>bold</strong> and <code>code</code>");
});

test("a relative path never leaves the repository", () => {
  const c = { path: "a/b/README.md" };
  expect(resolve(c, "img.png")).toBe("a/b/img.png");
  expect(resolve(c, "../c.png")).toBe("a/c.png");
  expect(resolve(c, "/top.png")).toBe("top.png");
  expect(resolve(c, "../../../x.png")).toBeUndefined();
  expect(resolve(c, "%E0%A4%A.png")).toBeUndefined();
});

test("forgeOf reads https and ssh remotes of the forges it knows", () => {
  expect(forgeOf("https://github.com/a/b")).toEqual({
    forge: { kind: "github", url: "https://github.com" },
    repository: "a/b",
  });
  expect(forgeOf("ssh://git@bitbucket.org/a/b.git").forge?.kind).toBe("bitbucket");
  expect(forgeOf("https://git.example.com/a/b")).toEqual({});
  expect(forgeOf("git@gitlab.com:acme/platform/dns.git").repository).toBe("acme/platform/dns");
});
