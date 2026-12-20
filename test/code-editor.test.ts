import { EditorView } from "@codemirror/view";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import "../src/index";
import { languageOf } from "../src/code-editor/engine";
import type { PiperunCodeEditor } from "../src/index";

// happy-dom has no ElementInternals: a stand-in records the form value and
// the validity, as in the editor's tests.
class Internals {
  value: string | null = null;
  flags: Record<string, boolean> = {};
  message = "";
  constructor(private readonly host: HTMLElement) {}
  get form() {
    return this.host.closest("form");
  }
  get labels() {
    const id = this.host.id;
    return [...document.querySelectorAll("label")].filter(
      (l) => (id && l.htmlFor === id) || l.contains(this.host),
    );
  }
  setFormValue(v: string | null) {
    this.value = v;
  }
  setValidity(flags: Record<string, boolean> = {}, message = "") {
    if (Object.values(flags).some(Boolean) && !message) throw new TypeError("empty message");
    this.flags = flags;
    this.message = message;
  }
  get validity() {
    return { ...this.flags, valid: !Object.values(this.flags).some(Boolean) } as ValidityState;
  }
  get validationMessage() {
    return this.message;
  }
  get willValidate() {
    return true;
  }
  checkValidity() {
    return this.validity.valid;
  }
  reportValidity() {
    return this.validity.valid;
  }
}
const internals = new WeakMap<HTMLElement, Internals>();

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "attachInternals", {
    configurable: true,
    value(this: HTMLElement) {
      const i = new Internals(this);
      internals.set(this, i);
      return i;
    },
  });
});
afterAll(() => {
  delete (HTMLElement.prototype as { attachInternals?: unknown }).attachInternals;
});
afterEach(() => {
  document.body.innerHTML = "";
});

const mount = async (html: string) => {
  document.body.innerHTML = html;
  const el = document.querySelector("piperun-code-editor") as PiperunCodeEditor;
  // CodeMirror loads with the first editor
  await expect
    .poll(() => el.shadowRoot?.querySelector(".cm-content"), { timeout: 10_000 })
    .toBeTruthy();
  return el;
};
const content = (el: Element) => el.shadowRoot?.querySelector(".cm-content") as HTMLElement;

describe("piperun-code-editor", () => {
  it("shows its value with line numbers and gives it to the form", async () => {
    const el = await mount(
      `<form><piperun-code-editor name="content" path="cmd/main.go" value="package main&#10;&#10;func main() {}"></piperun-code-editor></form>`,
    );
    expect(el.value).toBe("package main\n\nfunc main() {}");
    expect(el.shadowRoot?.querySelectorAll(".cm-gutterElement").length).toBeGreaterThan(2);
    expect(internals.get(el)?.value).toBe("package main\n\nfunc main() {}");
    expect(el.type).toBe("textarea");
  });

  it("finds the language from the file's name", () => {
    expect(languageOf("cmd/main.go")?.name).toBe("Go");
    expect(languageOf("web/src/App.tsx")?.name).toBe("TSX");
    expect(languageOf("Dockerfile")?.name).toBe("Dockerfile");
    expect(languageOf("notes.unknownext")).toBeNull();
  });

  it("sends input on every edit, but not for a value set by code", async () => {
    const el = await mount(`<piperun-code-editor value="a"></piperun-code-editor>`);
    const seen: string[] = [];
    el.addEventListener("input", () => seen.push(el.value));
    el.value = "ab";
    expect(seen).toEqual([]);
    const view = EditorView.findFromDOM(content(el)) as EditorView;
    view.dispatch({ changes: { from: 2, insert: "c" } });
    expect(seen).toEqual(["abc"]);
  });

  it("returns to its starting value on reset, with nothing to undo", async () => {
    const el = await mount(
      `<form><piperun-code-editor name="c" value="start"></piperun-code-editor></form>`,
    );
    el.value = "changed";
    expect(internals.get(el)?.value).toBe("changed");
    // what the form's reset calls (happy-dom's forms don't)
    (el as unknown as { formResetCallback(): void }).formResetCallback();
    expect(el.value).toBe("start");
    expect(content(el).textContent).toBe("start");
    expect(internals.get(el)?.value).toBe("start");
    expect(EditorView.findFromDOM(content(el))?.state.field).toBeTruthy();
  });

  it("follows its value attribute until it is edited", async () => {
    const el = await mount(`<piperun-code-editor value="one"></piperun-code-editor>`);
    el.setAttribute("value", "two");
    expect(el.value).toBe("two");
    el.value = "mine";
    el.setAttribute("value", "three");
    expect(el.value).toBe("mine");
  });

  it("is missing a value when required and empty, in the page's words if given", async () => {
    const el = await mount(
      `<piperun-code-editor required required-message="Write the file's text."></piperun-code-editor>`,
    );
    expect(el.validity?.valueMissing).toBe(true);
    expect(el.validationMessage).toBe("Write the file's text.");
    el.value = "x";
    expect(el.checkValidity()).toBe(true);
    el.setCustomValidity("Too long.");
    expect(el.validationMessage).toBe("Too long.");
  });

  it("names its text from its label and says what a field says of it, left to right", async () => {
    const el = await mount(
      `<label for="c">main.go</label><piperun-code-editor id="c" aria-description="Saved as you go." aria-invalid="true"></piperun-code-editor>`,
    );
    await Promise.resolve();
    const c = content(el);
    expect(c.getAttribute("aria-label")).toBe("main.go");
    expect(c.getAttribute("aria-description")).toBe("Saved as you go.");
    expect(c.getAttribute("aria-invalid")).toBe("true");
    expect(c.getAttribute("dir")).toBe("ltr");
    expect(c.getAttribute("spellcheck")).toBe("false");
  });

  it("can't be changed while disabled or read only", async () => {
    const el = await mount(`<piperun-code-editor value="x" readonly></piperun-code-editor>`);
    expect(content(el).getAttribute("contenteditable")).toBe("false");
    expect(content(el).getAttribute("aria-readonly")).toBe("true");
    el.removeAttribute("readonly");
    expect(content(el).getAttribute("contenteditable")).toBe("true");
    el.disabled = true;
    expect(content(el).getAttribute("contenteditable")).toBe("false");
  });

  it("wraps long lines only when asked", async () => {
    const el = await mount(`<piperun-code-editor value="x"></piperun-code-editor>`);
    expect(content(el).classList.contains("cm-lineWrapping")).toBe(false);
    el.wrap = true;
    expect(content(el).classList.contains("cm-lineWrapping")).toBe(true);
  });
});
