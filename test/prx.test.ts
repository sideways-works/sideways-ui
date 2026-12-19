import { mount, type Node, type PageClient, type PageState } from "@sideways-works/prx";
import { describe, expect, it, vi } from "vitest";
import "../src/index";
import { components, initPrx } from "../src/prx";

const tree: Node = {
  k: "root",
  t: "stack",
  c: [
    { k: "root/ok", t: "status", p: { status: "passed", text: { v: "Passed" } } },
    { k: "root/save", t: "button", p: { text: { v: "Save" }, tone: "primary", on: "@click" } },
    {
      k: "root/tabs",
      t: "tabs",
      p: { value: { v: "one" }, on: "@change" },
      c: [
        {
          k: "root/tabs/one",
          t: "tab",
          p: { text: { v: "One" } },
          c: [{ k: "root/tabs/one/t", t: "text", p: { text: { v: "first" } } }],
        },
        {
          k: "root/tabs/two",
          t: "tab",
          p: { text: { v: "Two" } },
          c: [{ k: "root/tabs/two/t", t: "text", p: { text: { v: "second" } } }],
        },
      ],
    },
    { k: "root/rows", t: "table", p: { columns: [{ v: "Name" }] } },
    { k: "root/p", t: "para", c: [{ k: "root/p/t", t: "text", p: { text: { v: "words" } } }] },
  ],
};

// page is an open page whose events a test hears.
function page(state: Partial<PageState> = {}) {
  return {
    state: {
      tree,
      cells: {},
      note: "",
      failed: false,
      stale: false,
      going: false,
      local: false,
      pressed: {},
      chosen: {},
      ...state,
    },
    subscribe: () => () => {},
    send: vi.fn(),
    press: vi.fn(),
    choose: vi.fn(),
  };
}

describe("initPrx", () => {
  it("draws prx's kinds as Sideways UI's elements, and the rest as plain HTML", () => {
    const adapter = initPrx({ tokens: { "--accent": "#0a6" }, theme: "dark" });
    const c = page();
    const root = document.createElement("div");
    mount(root, c as unknown as PageClient, { lang: "en" });
    expect(root.querySelector("piperun-status")?.getAttribute("status")).toBe("passed");
    const save = root.querySelector("piperun-button") as HTMLElement;
    expect(save.getAttribute("variant")).toBe("primary");
    save.click();
    expect(c.press).toHaveBeenCalledWith("root/save", "@click", undefined);
    expect(root.querySelector("piperun-table table")).not.toBeNull();
    expect(root.querySelector('[data-prx-key="root/p"]')?.localName).toBe("p");
    expect(root.dataset.theme).toBe("dark");
    expect(root.style.getPropertyValue("--accent")).toBe("#0a6");
    expect(adapter.components.status).toBe(components.status);
  });

  it("draws the chosen tab alone, and sends a choice", () => {
    initPrx();
    const c = page();
    const root = document.createElement("div");
    mount(root, c as unknown as PageClient, { lang: "en" });
    const tabs = root.querySelector("piperun-tabs") as HTMLElement;
    expect(tabs.getAttribute("selected")).toBe("one");
    expect(tabs.textContent).toContain("first");
    expect(tabs.textContent).not.toContain("second");
    tabs.dispatchEvent(new CustomEvent("piperun-select", { detail: { value: "two" } }));
    expect(c.choose).toHaveBeenCalledWith("root/tabs", "@change", "two");
  });

  it("names a dialog's close button in the page's words, and tells prx when it closes", () => {
    initPrx({ closeLabel: "Schließen" });
    const dialogTree: Node = {
      k: "root",
      t: "dialog",
      p: { text: { v: "Rename" }, value: { v: true }, on: "@close" },
      c: [{ k: "root/t", t: "text", p: { text: { v: "Sure?" } } }],
    };
    const c = page({ tree: dialogTree });
    const root = document.createElement("div");
    document.body.append(root);
    mount(root, c as unknown as PageClient, { lang: "de" });
    const d = root.querySelector("piperun-dialog") as HTMLElement;
    expect(d.getAttribute("close-label")).toBe("Schließen");
    const x = d.shadowRoot?.querySelector<HTMLButtonElement>("button.close");
    expect(x?.getAttribute("aria-label")).toBe("Schließen");
    x?.click();
    expect(c.press).toHaveBeenCalledWith("root", "@close");
    root.remove();
  });

  it("shows a pressed button busy, and takes the app's own components over its own", () => {
    initPrx({ components: { status: () => document.createElement("my-status") } });
    const root = document.createElement("div");
    mount(root, page({ pressed: { "root/save": 1 } }) as unknown as PageClient, { lang: "en" });
    expect(root.querySelector("piperun-button")?.hasAttribute("busy")).toBe(true);
    expect(root.querySelector("my-status")).not.toBeNull();
    expect(root.querySelector("piperun-status")).toBeNull();
  });
});

describe("initPrx's fields", () => {
  const fields = (value: string): Node => ({
    k: "root",
    t: "form",
    p: { on: "@save" },
    c: [
      {
        k: "root/body",
        t: "field",
        p: {
          name: "body",
          input: "markdown",
          text: { v: "Body" },
          hint: { v: "Markdown" },
          placeholder: { v: "Write" },
          value: { v: value },
          required: true,
        },
      },
      {
        k: "root/notes",
        t: "field",
        p: { name: "notes", input: "multiline", text: { v: "Notes" }, value: { v: "a\nb" } },
      },
      { k: "root/n", t: "field", p: { name: "n", input: "number", text: { v: "Count" } } },
      { k: "root/t", t: "field", p: { name: "t", text: { v: "Title" }, value: { v: "x" } } },
    ],
  });

  it("draws markdown in an editor, several lines in a textarea, and the rest in inputs", () => {
    initPrx({ editorLabels: { bold: "Fett" } });
    const root = document.createElement("div");
    document.body.append(root);
    mount(root, page({ tree: fields("**hi**") }) as unknown as PageClient, { lang: "de" });
    const editor = root.querySelector("piperun-field piperun-editor") as HTMLElement & {
      value: string;
      labels: { bold: string };
    };
    expect(editor.getAttribute("name")).toBe("body");
    expect(editor.getAttribute("value")).toBe("**hi**");
    expect(editor.value).toBe("**hi**");
    expect(editor.hasAttribute("required")).toBe(true);
    expect(editor.getAttribute("placeholder")).toBe("Write");
    expect(editor.labels.bold).toBe("Fett");
    // the field names the editor and describes it with its hint
    expect(editor.getAttribute("aria-label")).toBe("Body");
    const area = editor.shadowRoot?.querySelector("textarea");
    expect(area?.getAttribute("aria-label")).toBe("Body");
    expect(area?.getAttribute("aria-description")).toMatch(/^Markdown\. /);
    const notes = root.querySelector("piperun-field textarea") as HTMLTextAreaElement;
    expect([notes.name, notes.value, notes.defaultValue]).toEqual(["notes", "a\nb", "a\nb"]);
    const inputs = [...root.querySelectorAll("piperun-field input")] as HTMLInputElement[];
    expect(inputs.map((i) => [i.name, i.type, i.value])).toEqual([
      ["n", "number", ""],
      ["t", "text", "x"],
    ]);
    root.remove();
  });
});

describe("a piperun-field around a piperun-editor", () => {
  it("names it, describes it with its error and marks it invalid", () => {
    const field = document.createElement("piperun-field");
    field.setAttribute("label", "Description");
    field.setAttribute("error", "Too long");
    const editor = document.createElement("piperun-editor");
    field.append(editor);
    document.body.append(field);
    const area = editor.shadowRoot?.querySelector("textarea");
    expect((field as HTMLElement & { control: Element | null }).control).toBe(editor);
    expect(area?.getAttribute("aria-label")).toBe("Description");
    expect(area?.getAttribute("aria-description")).toMatch(/^Too long\. /);
    expect(area?.getAttribute("aria-invalid")).toBe("true");
    field.removeAttribute("error");
    expect(area?.hasAttribute("aria-invalid")).toBe(false);
    field.remove();
  });
});
