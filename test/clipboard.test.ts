import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { copyText, offerText } from "../src/clipboard";

// happy-dom has no execCommand: each test puts in the browser's answer.
const doc = document as Document & { execCommand?: (cmd: string) => boolean };
const setClipboard = (writeText?: (t: string) => Promise<void>) =>
  Object.defineProperty(navigator, "clipboard", {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });

afterEach(() => {
  Reflect.deleteProperty(doc, "execCommand");
  Reflect.deleteProperty(window, "isSecureContext");
  setClipboard(undefined);
  document.body.innerHTML = "";
});

describe("copyText", () => {
  it("copies from a hidden, fully selected area without the clipboard API", async () => {
    let selected = "";
    doc.execCommand = vi.fn(() => {
      const a = document.activeElement as HTMLTextAreaElement;
      selected = a.value.slice(a.selectionStart, a.selectionEnd);
      return true;
    });
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    await copyText("git clone x");
    expect(selected).toBe("git clone x");
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("falls back to the area when the API refuses, and rejects when nothing copies", async () => {
    setClipboard(async () => {
      throw new Error("denied");
    });
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    doc.execCommand = vi.fn(() => true);
    await expect(copyText("a")).resolves.toBeUndefined();
    expect(doc.execCommand).toHaveBeenCalledWith("copy");
    doc.execCommand = vi.fn(() => false);
    await expect(copyText("a")).rejects.toThrow();
    setClipboard(undefined);
    await expect(copyText("a")).rejects.toThrow();
  });
});

describe("offerText", () => {
  it("shows the text selected in a sheet, and takes it away on close", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    const dialog = offerText(
      "line one\nline two",
      { title: "Copy the code", hint: "Copy it from the box.", close: "Close" },
      opener,
    );
    const area = dialog.querySelector("textarea") as HTMLTextAreaElement;
    expect(dialog.localName).toBe("piperun-dialog");
    expect(dialog.getAttribute("label")).toBe("Copy the code");
    expect(dialog.hasAttribute("sheet")).toBe(true);
    expect(area.value).toBe("line one\nline two");
    expect(area.readOnly).toBe(true);
    expect(dialog.querySelector("h2")?.textContent).toBe("Copy the code");
    expect(dialog.querySelector("p")?.textContent).toBe("Copy it from the box.");
    await new Promise((r) => requestAnimationFrame(r));
    expect(area.selectionEnd - area.selectionStart).toBe(area.value.length);
    dialog.dispatchEvent(new CustomEvent("piperun-close", { bubbles: true, composed: true }));
    expect(dialog.isConnected).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});
