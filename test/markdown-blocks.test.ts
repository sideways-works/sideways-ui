import { toHtml } from "hast-util-to-html";
import { describe, expect, test, vi } from "vitest";
import "../src/index";
import type { PiperunMarkdown } from "../src/markdown";
import { drawWith } from "../src/markdown/blocks/engines/index";
import { drawnLanguages, kindOf } from "../src/markdown/blocks/kinds";
import { draw as drawBPMN } from "../src/markdown/blocks/page/bpmn";
import { draw as drawMap } from "../src/markdown/blocks/page/map";
import { parse as parseSTL } from "../src/markdown/blocks/page/stl";
import { cleanCSS, sanitizeSVG } from "../src/markdown/blocks/sanitize";
import { defaultTheme as theme } from "../src/markdown/blocks/theme";
import { parseCSV } from "../src/markdown/data";
import { englishLabels } from "../src/markdown/labels";
import { render } from "../src/markdown/render";
import { type Permalink, permalink } from "../src/markdown/snippets";

const html = async (source: string, o: Parameters<typeof render>[1] = {}) =>
  toHtml(await render(source, o));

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

describe("the SVG sanitizer", () => {
  test("keeps the drawing and drops script, handlers and foreign HTML", () => {
    const svg = sanitizeSVG(
      '<?xml version="1.0"?><!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><g onclick="alert(1)"><rect width="5" height="5"/></g><foreignObject><div>x</div></foreignObject><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onmouseover" to="alert(1)"/></svg>',
    );
    const out = svg?.outerHTML ?? "";
    expect(out).toContain("<rect");
    expect(out).not.toMatch(/script|onload|onclick|foreignObject|animate|<set|javascript/i);
  });

  test("keeps references inside the drawing and drops every outside one", () => {
    const svg = sanitizeSVG(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><linearGradient id="g"/></defs><use href="#g"/><use xlink:href="https://evil.example/x.svg#a"/><image href="https://evil.example/t.png"/><image href="data:image/png;base64,iVBORw0KGgo="/><image href="data:image/svg+xml;base64,PHN2Zz4="/><rect fill="url(#g)" style="fill:url(https://evil.example/f)"/><style>@import url(https://evil.example/s.css); .a{background:url('https://evil.example/b.png')} .b{fill:url(#g)}</style><a href="https://evil.example"><text>link</text></a><a href="javascript:alert(1)"><text>js</text></a></svg>`,
    );
    const out = svg?.outerHTML ?? "";
    expect(out).not.toContain("evil.example");
    expect(out).not.toContain("javascript");
    expect(out).not.toContain("svg+xml");
    expect(out).toContain('href="#g"');
    expect(out).toContain("data:image/png;base64");
    expect(out).toContain('fill="url(#g)"');
    expect(out).toContain(".b{fill:url(#g)}");
    expect(svg?.querySelector("a")).toBeNull();
    expect(svg?.querySelectorAll("g text").length).toBe(2);
  });

  test("cleans CSS of imports and outside urls", () => {
    expect(cleanCSS("@import 'x.css';a{b:url(x.png);c:url(#ok);d:image-set('y.png' 1x)}")).toBe(
      "a{b:none;c:url(#ok);d:not-allowed('y.png' 1x)}",
    );
    expect(cleanCSS("a{b:\\75 rl(https://evil.example/x)}")).toBe("a{b:none}");
  });

  test("is nothing for text that holds no SVG", () => {
    expect(sanitizeSVG("<p>not a drawing</p>")).toBeUndefined();
  });
});

describe("kinds", () => {
  test("a fence's language names its kind, by alias too", () => {
    const none = () => false;
    expect(kindOf("puml", none)).toBe("plantuml");
    expect(kindOf("vegalite", none)).toBe("vega-lite");
    expect(kindOf("WaveDrom", none)).toBe("wavedrom");
    expect(kindOf("go", none)).toBeUndefined();
  });

  test("Graphviz and D2 are drawn only by the app's renderer", () => {
    expect(kindOf("dot", () => false)).toBeUndefined();
    expect(kindOf("d2", () => false)).toBeUndefined();
    expect(kindOf("dot", (k) => k === "graphviz")).toBe("graphviz");
    expect(kindOf("dot", (k) => k === "dot")).toBe("dot");
    expect(drawnLanguages.has("dot")).toBe(false);
    expect(drawnLanguages.has("mermaid")).toBe(true);
  });
});

describe("engines", () => {
  test("Nomnoml draws in the theme's ink", { timeout: 30_000 }, async () => {
    const d = await drawWith("nomnoml", "#title: Ships\n[Pirate|eyeCount: Int]->[Marauder]", theme);
    expect(d.svg).toContain("<svg");
    expect(d.svg).toContain(theme.fg);
    expect(d.title).toBe("Ships");
  });

  test("WaveDrom reads WaveJSON as data, never as script", { timeout: 30_000 }, async () => {
    const d = await drawWith(
      "wavedrom",
      "{signal: [{name: 'clk', wave: 'p...'}], head: {text: 'Clock'}}",
      theme,
    );
    expect(d.svg).toContain("<svg");
    expect(d.title).toBe("Clock");
    const ran = vi.fn();
    (globalThis as Record<string, unknown>).ran = ran;
    await expect(drawWith("wavedrom", "{signal: [ran()]}", theme)).rejects.toThrow();
    expect(ran).not.toHaveBeenCalled();
  });

  test("Vega-Lite draws a chart with its description as title", { timeout: 60_000 }, async () => {
    const d = await drawWith(
      "vega-lite",
      JSON.stringify({
        description: "Bars",
        data: { values: [{ a: "A", b: 2 }] },
        mark: "bar",
        encoding: { x: { field: "a", type: "nominal" }, y: { field: "b", type: "quantitative" } },
      }),
      theme,
    );
    expect(d.svg).toContain("<svg");
    expect(d.title).toBe("Bars");
  });

  test("Vega loads no outside data", { timeout: 60_000 }, async () => {
    const asked = vi.spyOn(globalThis, "fetch");
    await expect(
      drawWith(
        "vega-lite",
        JSON.stringify({
          data: { url: "https://evil.example/data.json" },
          mark: "bar",
          encoding: { x: { field: "a", type: "nominal" } },
        }),
        theme,
      ).then((d) => d.svg),
    ).resolves.not.toContain("evil");
    expect(asked).not.toHaveBeenCalledWith(expect.stringContaining("evil"), expect.anything());
    asked.mockRestore();
  });

  test("Vega's expressions are interpreted, not compiled to code", {
    timeout: 60_000,
  }, async () => {
    const made = vi.spyOn(globalThis, "Function");
    await drawWith(
      "vega-lite",
      JSON.stringify({
        data: { values: [{ a: 1 }] },
        transform: [{ calculate: "datum.a * 2", as: "b" }],
        mark: "point",
        encoding: { x: { field: "b", type: "quantitative" } },
      }),
      theme,
    );
    expect(made).not.toHaveBeenCalled();
    made.mockRestore();
  });
});

const bpmn = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="d">
  <bpmn:process id="p" name="Order &lt;script&gt;">
    <bpmn:startEvent id="s" name="Start"><bpmn:messageEventDefinition/></bpmn:startEvent>
    <bpmn:userTask id="t" name="Check the order" />
    <bpmn:exclusiveGateway id="g" name="OK?" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t" />
    <bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="g" name="next" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="dg"><bpmndi:BPMNPlane id="pl" bpmnElement="p">
    <bpmndi:BPMNShape id="s_di" bpmnElement="s"><dc:Bounds x="100" y="100" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="t_di" bpmnElement="t"><dc:Bounds x="200" y="78" width="100" height="80" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="g_di" bpmnElement="g"><dc:Bounds x="350" y="93" width="50" height="50" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="e_di" bpmnElement="e"><dc:Bounds x="450" y="100" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNEdge id="f1_di" bpmnElement="f1"><di:waypoint x="136" y="118" /><di:waypoint x="200" y="118" /></bpmndi:BPMNEdge>
    <bpmndi:BPMNEdge id="f2_di" bpmnElement="f2"><di:waypoint x="300" y="118" /><di:waypoint x="350" y="118" /></bpmndi:BPMNEdge>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

describe("drawn on the page", () => {
  test("BPMN draws from its diagram interchange, names as text", async () => {
    const d = await drawBPMN(bpmn, theme);
    const svg = sanitizeSVG(d.svg);
    expect(d.title).toBe("Order <script>");
    expect(svg?.querySelectorAll("circle").length).toBeGreaterThanOrEqual(2);
    expect(svg?.querySelectorAll("rect[rx='10']").length).toBe(1);
    expect(svg?.textContent).toContain("Check the");
    expect(svg?.querySelector("script")).toBeNull();
  });

  test("BPMN without a diagram doesn't draw", async () => {
    await expect(drawBPMN("<definitions/>", theme)).rejects.toThrow();
    await expect(drawBPMN("<not xml", theme)).rejects.toThrow();
  });

  test("a GeoJSON map draws its shapes over no tiles", async () => {
    const d = await drawMap(
      JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { name: "Berlin" },
            geometry: { type: "Point", coordinates: [13.4, 52.5] },
          },
          {
            type: "Feature",
            properties: { name: "Area" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [13, 52],
                  [14, 52],
                  [14, 53],
                  [13, 52],
                ],
              ],
            },
          },
        ],
      }),
      theme,
      { labels: englishLabels, theme },
    );
    if (!("svg" in d)) throw new Error("expected SVG");
    expect(d.title).toBe("Berlin, Area");
    expect(d.svg).toContain("<circle");
    expect(d.svg).toContain("<path");
    expect(d.svg).not.toContain("<image");
  });

  test("a TopoJSON map reads every object", async () => {
    const topo = {
      type: "Topology",
      arcs: [
        [
          [0, 0],
          [10, 0],
          [0, 10],
          [-10, -10],
        ],
      ],
      objects: { shape: { type: "Polygon", arcs: [[0]], properties: { name: "Triangle" } } },
    };
    const d = await drawMap(JSON.stringify(topo), theme, { labels: englishLabels, theme });
    expect("svg" in d && d.svg).toContain("<path");
  });

  test("a map with the app's tiles lays them under its shapes", async () => {
    const d = await drawMap(JSON.stringify({ type: "Point", coordinates: [0, 0] }), theme, {
      labels: englishLabels,
      theme,
      tiles: "/tiles/{z}/{x}/{y}.png",
    });
    if (!("graphic" in d)) throw new Error("expected a figure");
    const images = [...d.graphic.querySelectorAll("image")].map((i) => i.getAttribute("href"));
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((h) => /^\/tiles\/\d+\/\d+\/\d+\.png$/.test(h ?? ""))).toBe(true);
  });

  test("ASCII STL gives a centred model and its size", () => {
    const m = parseSTL(
      "solid cube\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 2 0 0\nvertex 0 4 0\nendloop\nendfacet\nendsolid cube",
    );
    expect(m.name).toBe("cube");
    expect(m.positions.length).toBe(9);
    expect(m.size).toEqual([2, 4, 0]);
    expect(() => parseSTL("solid empty\nendsolid")).toThrow();
  });
});

describe("render", () => {
  test("wikilinks lead to the wiki, or to the page's file beside the document", async () => {
    expect(
      await html("See [[Getting started]] and [[Setup|the setup]].", { context: { wiki: "/w/" } }),
    ).toBe(
      '<p>See <a href="/w/Getting-started" rel="nofollow noopener noreferrer ugc">Getting started</a> and <a href="/w/Setup" rel="nofollow noopener noreferrer ugc">the setup</a>.</p>',
    );
    expect(await html("[[docs/Setup#First steps]] [[#Top]]")).toBe(
      '<p><a href="docs/Setup.md#first-steps" rel="nofollow noopener noreferrer ugc">docs/Setup#First steps</a> <a href="#top" rel="nofollow noopener noreferrer ugc">#Top</a></p>',
    );
    expect(await html("`[[not a link]]`")).toBe("<p><code>[[not a link]]</code></p>");
  });

  test("[[toc]] lists the headings below the title, nested", async () => {
    const out = await html("# Title\n\n[[toc]]\n\n## One\n\n### One a\n\n## Two", {
      labels: { contents: "Inhalt" },
    });
    expect(out).toContain('<nav class="toc" aria-label="Inhalt">');
    expect(out).toMatch(
      /<ul><li><a href="#one"[^>]*>One<\/a><ul><li><a href="#one-a"[^>]*>One a<\/a><\/li><\/ul><\/li><li><a href="#two"[^>]*>Two<\/a><\/li><\/ul>/,
    );
    expect(out).not.toContain("[[toc]]");
  });

  test("item keys link where the app says, but not inside code", async () => {
    const out = await html("API-91 and `API-92` and NOPE-1 and xAPI-3", {
      context: { items: { keys: ["API"], url: "/p/items/{key}-{number}" } },
    });
    expect(out).toBe(
      '<p><a href="/p/items/API-91" rel="nofollow noopener noreferrer ugc">API-91</a> and <code>API-92</code> and NOPE-1 and xAPI-3</p>',
    );
  });

  test("CSV and TSV blocks are tables with their source behind them", {
    timeout: 60_000,
  }, async () => {
    const out = await html(
      '```csv\nname,count\n"Smith, J",12\nLee,3\n```\n\n```tsv\na\tb\n1\t2\n```',
    );
    expect(out).toContain('<figure class="drawn data" data-kind="CSV">');
    expect(out).toContain("<th>name</th>");
    expect(out).toContain("<td>Smith, J</td>");
    expect(out).toContain('<td class="num">12</td>');
    expect(out).toContain('data-kind="TSV"');
    expect(out).toContain('<div class="source" hidden><pre><code class="language-csv">');
  });

  test("parseCSV reads quotes, doubled quotes and breaks in fields", () => {
    expect(parseCSV('a,"b ""c""",d\r\n"x\ny",2,')).toEqual([
      ["a", 'b "c"', "d"],
      ["x\ny", "2", ""],
    ]);
  });

  test("a colour in a code span gets a chip", async () => {
    const out = await html("`#0969da` `rgb(9, 105, 218)` `#nothex` `red; background:url(x)`");
    expect(out.match(/class="swatch"/g)?.length).toBe(2);
    expect(out).toContain('style="background-color: #0969da"');
    expect(out).not.toContain('url(x)"');
  });

  test("footnotes take the page's words", async () => {
    const out = await html("A[^1]\n\n[^1]: Note.", {
      labels: { footnotes: "Fußnoten", backToReference: "Zurück zu {n}" },
    });
    expect(out).toContain("Fußnoten");
    expect(out).toContain('aria-label="Zurück zu 1"');
  });

  test("breaks makes each line break a break", async () => {
    expect(await html("one\ntwo", { breaks: true })).toBe("<p>one<br>\ntwo</p>");
    expect(await html("one\ntwo")).toBe("<p>one\ntwo</p>");
  });

  test("a permalink alone in a paragraph shows its lines", { timeout: 60_000 }, async () => {
    const context = {
      forge: { kind: "github" as const, url: "https://github.com" },
      repository: "acme/tools",
      ref: "main",
    };
    const url =
      "https://github.com/acme/tools/blob/0123456789abcdef0123456789abcdef01234567/cmd/main.go#L10-L11";
    const load = vi.fn(async (_link: Permalink) => ({ text: "func main() {\n}\n" }));
    const out = await html(`${url}\n\nSee ${url} inline.`, { context, snippet: load });
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0]?.[0]).toMatchObject({ path: "cmd/main.go", start: 10, end: 11 });
    expect(out).toContain('<figure class="snippet">');
    expect(out).toContain("Lines 10 to 11 in 0123456");
    expect(out).toContain('<div class="gutter" aria-hidden="true">10\n11</div>');
  });

  test("permalinks are read for GitHub, GitLab and Bitbucket line forms", () => {
    const at = (kind: "github" | "gitlab" | "bitbucket", href: string) =>
      permalink(href, { forge: { kind, url: "https://f.example" } });
    expect(at("gitlab", "https://f.example/a/b/-/blob/abcdef1/x.go#L3-5")).toMatchObject({
      start: 3,
      end: 5,
    });
    expect(at("bitbucket", "https://f.example/a/b/src/abcdef1/x.go#lines-3:5")).toMatchObject({
      end: 5,
    });
    expect(at("github", "https://f.example/a/b/blob/main/x.go#L3")).toBeUndefined();
    expect(at("github", "https://other.example/a/b/blob/abcdef1/x.go#L3")).toBeUndefined();
  });
});

describe("the element", () => {
  test("a drawn block is a figure named for assistive technology, with a Source switch", {
    timeout: 60_000,
  }, async () => {
    const root = await show((el) => {
      el.source = "```nomnoml\n#title: Ships\n[Pirate]->[Marauder]\n```";
      el.labels = { source: "Quelltext", diagram: "{kind}-Diagramm" };
    });
    const fig = root.querySelector("figure.drawn");
    const graphic = fig?.querySelector<HTMLElement>(".graphic");
    expect(graphic?.getAttribute("role")).toBe("img");
    expect(graphic?.getAttribute("aria-label")).toBe("Ships (Nomnoml-Diagramm)");
    expect(graphic?.shadowRoot?.querySelector("svg")).not.toBeNull();
    const desc = root.getElementById(graphic?.getAttribute("aria-describedby") ?? "");
    expect(desc?.textContent).toContain("Pirate");
    const toggle = fig?.querySelector<HTMLButtonElement>("button.view-source");
    const source = fig?.querySelector<HTMLElement>(".source");
    expect(toggle?.textContent).toBe("Quelltext");
    expect(source?.hidden).toBe(true);
    toggle?.click();
    expect(toggle?.getAttribute("aria-pressed")).toBe("true");
    expect(source?.hidden).toBe(false);
    expect(graphic?.hidden).toBe(true);
    expect(source?.querySelector(".code button.copy")).not.toBeNull();
  });

  test("a block that doesn't draw stays as its code with a line saying so", {
    timeout: 60_000,
  }, async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const root = await show((el) => {
      el.source = "```vega-lite\nnot json\n```";
    });
    expect(root.querySelector("figure.drawn")).toBeNull();
    expect(root.querySelector(".not-drawn")?.textContent).toContain("Vega-Lite");
    expect(root.querySelector("pre code")?.textContent).toBe("not json\n");
    warn.mockRestore();
  });

  test("a block over its kind's size limit isn't drawn", { timeout: 60_000 }, async () => {
    const root = await show((el) => {
      el.source = `\`\`\`nomnoml\n${"[a]->[b]\n".repeat(10_000)}\`\`\``;
    });
    expect(root.querySelector("figure.drawn")).toBeNull();
    expect(root.querySelector(".not-drawn")).not.toBeNull();
  });

  test("the app's renderer draws its kinds, sanitized and themed", {
    timeout: 60_000,
  }, async () => {
    const dot = vi.fn(
      async () =>
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><title>G</title><text>a</text></svg>',
    );
    const root = await show((el) => {
      el.source = "```dot\ndigraph G { a -> b }\n```";
      el.renderers = { graphviz: dot };
    });
    expect(dot).toHaveBeenCalledWith(
      "digraph G { a -> b }\n",
      expect.objectContaining({ language: "graphviz" }),
    );
    const graphic = root.querySelector(".drawn .graphic");
    expect(graphic?.getAttribute("aria-label")).toBe("G (Graphviz diagram)");
    expect(graphic?.shadowRoot?.querySelector("script")).toBeNull();
  });

  test("reads the page's tokens once, only for a drawing, and again on a new theme", {
    timeout: 60_000,
  }, async () => {
    const reads = vi.spyOn(window, "getComputedStyle");
    const el = document.createElement("piperun-markdown");
    const read = () => reads.mock.calls.filter(([at]) => at === el).length;
    const dot = vi.fn(async () => '<svg xmlns="http://www.w3.org/2000/svg"><text>a</text></svg>');
    el.renderers = { graphviz: dot };
    el.source = "# Notes\n\nNothing drawn here.";
    let done = rendered(el);
    document.body.append(el);
    await done;
    expect(read()).toBe(0);
    for (const source of [
      "```dot\ndigraph G { a -> b }\n```",
      "```dot\ndigraph G { b -> c }\n```",
    ]) {
      done = rendered(el);
      el.source = source;
      await done;
    }
    expect(dot).toHaveBeenCalledTimes(2);
    expect(read()).toBe(1);
    done = rendered(el);
    document.documentElement.dataset.theme = "dark";
    await done;
    expect(read()).toBe(2);
    expect(dot).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ theme: expect.objectContaining({ dark: true }) }),
    );
    delete document.documentElement.dataset.theme;
    el.remove();
    reads.mockRestore();
  });

  test("without a renderer a dot block is highlighted code", { timeout: 60_000 }, async () => {
    const root = await show((el) => {
      el.source = "```dot\ndigraph G { a -> b }\n```";
    });
    expect(root.querySelector("figure.drawn")).toBeNull();
    expect(root.querySelector(".not-drawn")).toBeNull();
  });

  test("outline lists the headings", { timeout: 60_000 }, async () => {
    const el = document.createElement("piperun-markdown");
    el.source = "# A\n\n## B c";
    const done = rendered(el);
    document.body.append(el);
    await done;
    expect(el.outline).toEqual([
      { level: 1, text: "A", id: "a" },
      { level: 2, text: "B c", id: "b-c" },
    ]);
  });

  test("a CSV table's Source switch shows the CSV", { timeout: 60_000 }, async () => {
    const root = await show((el) => {
      el.source = "```csv\na,b\n1,2\n```";
    });
    const fig = root.querySelector("figure.data");
    fig?.querySelector<HTMLButtonElement>("button.view-source")?.click();
    expect(fig?.querySelector<HTMLElement>(".source")?.hidden).toBe(false);
    expect(fig?.querySelector<HTMLElement>(".table")?.hidden).toBe(true);
  });
});
