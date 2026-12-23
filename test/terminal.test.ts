import { describe, expect, it, vi } from "vitest";
import "../src/index";
import { keyData, linkOf, openLink, terminalLabels, withControl } from "../src/terminal/keys";

const shadow = (el: Element) => {
  if (!el.shadowRoot) throw new Error(`${el.localName} has no shadow root`);
  return el.shadowRoot;
};

describe("the terminal's keys", () => {
  it("send what a terminal's keys send, the arrows as the program asked", () => {
    expect(keyData("escape")).toBe("\x1b");
    expect(keyData("tab")).toBe("\t");
    expect(keyData("up")).toBe("\x1b[A");
    expect(keyData("left", true)).toBe("\x1bOD");
  });

  it("turn a letter typed with Control into its control code, and leave the rest", () => {
    expect(withControl("c")).toBe("\x03");
    expect(withControl("C")).toBe("\x03");
    expect(withControl("[")).toBe("\x1b");
    expect(withControl(" ")).toBe("\x00");
    expect(withControl("?")).toBe("\x7f");
    expect(withControl("1")).toBe("1");
    expect(withControl("ls")).toBe("ls");
  });
});

describe("the terminal's links", () => {
  it("open http and https only, without a way back to the page", () => {
    expect(linkOf("https://example.com/a")?.href).toBe("https://example.com/a");
    expect(linkOf("javascript:alert(1)")).toBeNull();
    expect(linkOf("file:///etc/passwd")).toBeNull();
    expect(linkOf("not a url")).toBeNull();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openLink("javascript:alert(1)");
    expect(open).not.toHaveBeenCalled();
    openLink("http://example.com");
    expect(open).toHaveBeenCalledWith("http://example.com/", "_blank", "noopener,noreferrer");
    open.mockRestore();
  });
});

describe("piperun-terminal", () => {
  it("holds what is written until its screen has loaded", () => {
    document.body.innerHTML = `<piperun-terminal label="Log"></piperun-terminal>`;
    const el = document.querySelector("piperun-terminal");
    if (!el) throw new Error("no terminal");
    expect(() => el.writeln("hello")).not.toThrow();
    expect(el.cols).toBe(0);
    // a log has no keys row and no words of its own
    expect(shadow(el).querySelector(".keys")?.children).toHaveLength(0);
  });

  it("gives a console the keys a phone lacks, in the app's words, and sends them", () => {
    document.body.innerHTML = `<piperun-terminal label="Console" live></piperun-terminal>`;
    const el = document.querySelector("piperun-terminal");
    if (!el) throw new Error("no terminal");
    const keys = shadow(el).querySelector(".keys") as HTMLElement;
    expect(keys.getAttribute("role")).toBe("toolbar");
    expect(keys.getAttribute("aria-label")).toBe(terminalLabels.keys);
    el.labels = { keys: "Tasten", control: "Strg", up: "Hoch" };
    expect(keys.getAttribute("aria-label")).toBe("Tasten");
    const button = (key: string) => keys.querySelector(`[data-key="${key}"]`) as HTMLButtonElement;
    expect(button("control").textContent).toBe("Strg");
    expect(button("up").getAttribute("aria-label")).toBe("Hoch");
    expect(button("escape").textContent).toBe("Esc");
    const sent: string[] = [];
    el.addEventListener("piperun-terminal-data", (e) =>
      sent.push((e as CustomEvent<{ data: string }>).detail.data),
    );
    button("up").click();
    button("escape").click();
    expect(sent).toEqual(["\x1b[A", "\x1b"]);
    button("control").click();
    expect(button("control").getAttribute("aria-pressed")).toBe("true");
    el.live = false;
    expect(keys.children).toHaveLength(0);
  });
});
