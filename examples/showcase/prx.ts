// A prx page drawn by initPrx, for the browser tests: a form with a field
// of each kind. Each press is kept on the page with the form's values.
import "./fonts";
import "../../src/index";
import { mount, type Node, type PageClient, type PageState } from "@sideways-works/prx";
import { initPrx } from "../../src/prx";

const presses: { key: string; on: string; values?: Record<string, string> }[] = [];
(window as unknown as { prxPresses: typeof presses }).prxPresses = presses;

const tree: Node = {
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
        text: { v: "Description" },
        hint: { v: "Markdown, with a preview as you write" },
        value: { v: "Hello **world**" },
      },
    },
    {
      k: "root/notes",
      t: "field",
      p: { name: "notes", input: "multiline", text: { v: "Notes" }, value: { v: "one\ntwo" } },
    },
    {
      k: "root/count",
      t: "field",
      p: { name: "count", input: "number", text: { v: "Count" }, value: { v: "3" } },
    },
    { k: "root/title", t: "field", p: { name: "title", text: { v: "Title" }, value: { v: "ci" } } },
    { k: "root/save", t: "button", p: { text: { v: "Save" }, tone: "primary", submit: true } },
  ],
};

const state: PageState = {
  tree,
  cells: {},
  note: "",
  failed: false,
  stale: false,
  going: false,
  local: false,
  pressed: {},
  chosen: {},
};

const client = {
  state,
  subscribe: () => () => {},
  send: () => {},
  press: (key: string, on: string, _arg?: string, values?: Record<string, string>) => {
    presses.push({ key, on, values });
  },
  choose: () => {},
};

initPrx();
const at = document.getElementById("page");
if (at) mount(at, client as unknown as PageClient, { lang: "en" });
