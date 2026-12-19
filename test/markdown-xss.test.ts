import type { Element, Root } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";
import { describe, expect, test } from "vitest";
import { render } from "../src/markdown/render";

const proxy = (u: string) => `/api/v1/image-proxy?url=${encodeURIComponent(u)}`;

const attacks: Record<string, string> = {
  "javascript: link": "[click](javascript:alert(1))",
  "javascript: link, encoded": "[click](jav&#x09;ascript:alert(1)) [x](JaVaScRiPt:alert(1))",
  "javascript: autolink": "<javascript:alert(1)>",
  "javascript: in HTML": '<a href="javascript:alert(1)">x</a> <a href=" javascript:alert(1)">y</a>',
  "vbscript: and file:": '<a href="vbscript:msgbox(1)">x</a> [y](file:///etc/passwd)',
  "onerror on an image": '<img src="x" onerror="alert(1)">',
  "event handlers everywhere":
    '<p onclick="alert(1)" onmouseover="alert(1)">x</p><details ontoggle="alert(1)" open>y</details>',
  "script element": "<script>alert(1)</script>",
  "svg with script": '<svg><script>alert(1)</script></svg><svg onload="alert(1)"></svg>',
  "math with script": "<math><mtext><script>alert(1)</script></mtext></math>",
  "style element": "<style>body{display:none}</style>",
  "style attribute": '<p style="background:url(javascript:alert(1));position:fixed;inset:0">x</p>',
  "iframe, object, embed":
    '<iframe src="https://evil.example"></iframe><object data="x"></object><embed src="x">',
  "form and input":
    '<form action="https://evil.example"><input name="password"><button>go</button></form>',
  "meta refresh and base":
    '<meta http-equiv="refresh" content="0;url=https://evil.example"><base href="https://evil.example">',
  "data: URI image": "![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)",
  "data: URI link": '<a href="data:text/html,<script>alert(1)</script>">x</a>',
  "data: URI in srcset":
    '<picture><source srcset="data:image/svg+xml,<svg onload=alert(1)>"><img src="x.png"></picture>',
  "DOM clobbering ids": '<img name="getElementById"><a id="location">x</a>',
  "KaTeX href": "$\\href{javascript:alert(1)}{x}$",
  "KaTeX url and html commands":
    "$\\url{javascript:alert(1)}$ $\\htmlClass{x}{y}$ $\\htmlData{onload=alert(1)}{y}$",
  "KaTeX block": "$$\n\\href{javascript:alert(1)}{x}\n$$",
  "mermaid with HTML labels":
    '```mermaid\ngraph TD\n  A["<img src=x onerror=alert(1)>"] --> B\n  click A "javascript:alert(1)"\n```',
  "wikilinks to a script":
    '[[javascript:alert(1)]] [[javascript:alert(1)|x]] [[#" onclick="alert(1)]]',
  "CSV cells with markup": '```csv\n<img src=x onerror=alert(1)>,"<script>alert(1)</script>"\n```',
  "colour chips with CSS": '`red;background:url(javascript:alert(1))` `#fff" onmouseover="x`',
  "code language class": '```" onmouseover="alert(1)\nx\n```',
  "srcset outside image":
    '<picture><source srcset="https://evil.example/a.png 1x"><img src="https://evil.example/b.png"></picture>',
  // markup that reads one way to the sanitizer and another to the browser's parser
  "mutation through MathML": "<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>",
  "mutation through an SVG style": "<svg><style><img src=x onerror=alert(1)></style></svg>",
  "mutation through noscript": '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  "mutation through nested forms":
    "<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>",
};

const forbidden = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "meta",
  "base",
  "link",
  "button",
  "textarea",
  "select",
]);
const urls = [
  "href",
  "src",
  "srcset",
  "action",
  "formaction",
  "cite",
  "poster",
  "data",
  "xlink:href",
];

// problems are what in the HTML, read back as a browser reads it, could run
// code, restyle the page, clobber its globals or load from outside.
function problems(html: string): string[] {
  const out: string[] = [];
  const walk = (n: Root | Element) => {
    for (const k of n.children) {
      if (k.type !== "element") continue;
      if (forbidden.has(k.tagName)) out.push(`<${k.tagName}>`);
      if (k.tagName === "input" && k.properties.type !== "checkbox") out.push("an input");
      for (const [key, raw] of Object.entries(k.properties)) {
        const attr = key.toLowerCase();
        const value = Array.isArray(raw) ? raw.join(" ") : String(raw);
        if (attr.startsWith("on")) out.push(`${attr} on <${k.tagName}>`);
        if (urls.includes(attr) && /^\s*(javascript|vbscript|data|file):/i.test(value)) {
          out.push(`${attr}=${value}`);
        }
        if ((attr === "src" || attr === "srcset") && /(^|,\s*)https?:/i.test(value)) {
          out.push(`outside ${attr}=${value}`);
        }
        if (attr === "style" && value !== "max-width: 100%;") out.push(`style=${value}`);
        if ((attr === "id" || attr === "name") && !value.startsWith("user-content-")) {
          out.push(`${attr}=${value}`);
        }
      }
      walk(k);
    }
  };
  walk(fromHtml(html, { fragment: true }));
  return out;
}

describe("a document can't run code or reach out from the viewer's browser", () => {
  for (const [name, source] of Object.entries(attacks)) {
    test(name, { timeout: 60_000 }, async () => {
      expect(problems(toHtml(await render(source, { proxy })))).toEqual([]);
    });
  }
});

test("the mermaid block reaches the browser as text only", async () => {
  const out = toHtml(await render(attacks["mermaid with HTML labels"] ?? ""));
  expect(out).toContain('<code class="language-mermaid">');
  expect(out).not.toContain("<img");
});

test("KaTeX shows untrusted commands as text", async () => {
  const out = toHtml(await render(attacks["KaTeX href"] ?? ""));
  expect(out).not.toMatch(/<a[\s>]/);
});
