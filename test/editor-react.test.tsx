import { EditorView } from "@codemirror/view";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import "../src/index";
import type { PiperunEditor } from "../src/index";
import { MarkdownEditor } from "../src/react";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
vi.setConfig({ testTimeout: 30000 });

// happy-dom sends selectionchange from inside the editor's own update; the
// tests set selections through the editor, so the event is dropped.
const dispatch = document.dispatchEvent.bind(document);
document.dispatchEvent = (e: Event) => (e.type === "selectionchange" ? true : dispatch(e));

const seen: string[] = [];
const modes: string[] = [];
const shown = { value: "" };

function Comment() {
  const [body, setBody] = useState("**hi**");
  shown.value = body;
  return (
    <MarkdownEditor
      name="body"
      label="Comment"
      value={body}
      onChange={(v) => {
        seen.push(v);
        setBody(v);
      }}
      onModeChange={(m) => modes.push(m)}
      labels={{ bold: "Fett" }}
      providers={{ mentions: async () => [] }}
    />
  );
}

function Reset({ value }: { value: string }) {
  return <MarkdownEditor value={value} />;
}

async function render(node: React.ReactNode) {
  const into = document.createElement("div");
  document.body.append(into);
  const root = createRoot(into);
  await act(async () => root.render(node));
  const el = into.querySelector("piperun-editor") as PiperunEditor;
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector(".cm-editor")).toBeTruthy(), {
    timeout: 20000,
  });
  const view = EditorView.findFromDOM(el.shadowRoot?.querySelector(".cm-editor") as HTMLElement);
  if (!view) throw new Error("no editor");
  return { el, root, view };
}

describe("MarkdownEditor", () => {
  it("is controlled: value in, onChange with the markdown out", async () => {
    seen.length = 0;
    const { el, root, view } = await render(<Comment />);
    expect(el.value).toBe("**hi**");
    expect(el.labels.bold).toBe("Fett");
    expect(el.providers.mentions).toBeTypeOf("function");
    await act(async () => {
      view.dispatch({ changes: { from: 6, insert: " there" } });
    });
    expect(seen).toEqual(["**hi** there"]);
    expect(shown.value).toBe("**hi** there");
    await act(async () => el.toggleMode());
    expect(modes).toEqual(["source"]);
    await act(async () => root.unmount());
  });

  it("applies a new app value as the one change that differs", async () => {
    const { el, root, view } = await render(<Reset value="one two" />);
    view.dispatch({ selection: { anchor: 1 } });
    await act(async () => root.render(<Reset value="one two three" />));
    expect(el.value).toBe("one two three");
    expect(view.state.selection.main.head).toBe(1);
    await act(async () => root.unmount());
  });
});
