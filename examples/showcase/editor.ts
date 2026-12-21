// piperun-editor on messy data, in each theme, direction and text size:
// npm run showcase, then open editor.html.
import "./fonts";
import "../../src/index";
import type { EditorSuggestion, PiperunEditor } from "../../src/index";
import issue from "../../test/editor/corpus/issue-template.md?raw";

const root = document.documentElement;
const switches = document.querySelector<HTMLFormElement>(".switches");
switches?.addEventListener("change", () => {
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
  root.style.fontSize = `${view.get("text")}%`;
});

const people = [
  "dana-k",
  "sam-o",
  "a-very-long-login-name-that-goes-on-and-on",
  "נועה",
  "山田太郎",
  "ci-bot",
];
// people's names, where they have one, for the logins above
const names = ["Dana Katz", undefined, "A. Very-Long Name", "נועה לוי", "山田太郎", undefined];
const issues = [
  { value: "4312", label: "Pushes over 100 MB fail after the upload finishes", detail: "Open" },
  { value: "4313", label: "שגיאה בעת דחיפה של ענף ארוך", detail: "Closed" },
  {
    value: "4400",
    label: "日本語のファイル名で差分が表示されない",
    detail: "Pull request, merged",
  },
  ...Array.from({ length: 40 }, (_, i) => ({
    value: String(4500 + i),
    label: `Flaky check ${i + 1}`,
  })),
];
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    const t = setTimeout(done, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      fail(new Error("aborted"));
    });
  });
const match = (q: string, s: string) => s.toLowerCase().includes(q.toLowerCase());

const providers = {
  mentions: async (q: string, signal: AbortSignal): Promise<EditorSuggestion[]> => {
    await wait(120, signal);
    return people
      .filter((p) => match(q, p))
      .map((p) => ({
        value: p,
        label: names[people.indexOf(p)],
        detail: p === "dana-k" ? "Maintainer" : undefined,
      }));
  },
  references: async (q: string, signal: AbortSignal): Promise<EditorSuggestion[]> => {
    await wait(120, signal);
    return issues.filter((i) => i.value.startsWith(q) || match(q, i.label)).slice(0, 8);
  },
  // owner/name#: the numbers of the named repository (any name, nested ones too)
  repositoryReferences: async (
    repository: string,
    q: string,
    signal: AbortSignal,
  ): Promise<EditorSuggestion[]> => {
    await wait(120, signal);
    return issues
      .filter((i) => i.value.startsWith(q) || match(q, i.label))
      .slice(0, 8)
      .map((i) => ({ ...i, label: `${i.label} (${repository})` }));
  },
  keys: async (q: string, signal: AbortSignal): Promise<EditorSuggestion[]> => {
    await wait(120, signal);
    return ["PROJ-118", "PROJ-12", "OPS-7"]
      .filter((k) => k.startsWith(q))
      .map((value) => ({ value }));
  },
};

// uploads stay in the page: a second's wait, then the file's own blob URL,
// and every name with "fail" in it fails
const upload = async (file: File) => {
  await new Promise((r) => setTimeout(r, 1000));
  if (/fail/i.test(file.name)) throw new Error("refused");
  return { url: URL.createObjectURL(file) };
};

for (const el of document.querySelectorAll<PiperunEditor>("piperun-editor")) {
  el.providers = providers;
  el.upload = upload;
}

const body = document.querySelector<PiperunEditor>("#body");
if (body) body.setAttribute("value", issue);

const he = document.querySelector<PiperunEditor>("#he");
if (he) {
  he.labels = {
    toolbar: "עיצוב",
    bold: "מודגש",
    italic: "נטוי",
    source: "Markdown",
    help: "Escape ואז Tab כדי לצאת מהעורך.",
  };
  he.value =
    "## כותרת\n\nטקסט **מודגש** עם [קישור](https://example.com) ו־`קוד`, ו-English באמצע.\n\n- [ ] משימה ראשונה\n- [x] משימה שנייה\n\n> [!NOTE]\n> הערה\n";
}

const ja = document.querySelector<PiperunEditor>("#ja");
if (ja)
  ja.value =
    "# 見出し\n\n日本語の**太字**と*斜体*、`コード`。\n\n| 名前 | 値 |\n|---|---|\n| 山田 | 1 |\n";

const form = document.querySelector<HTMLFormElement>("#form");
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const sent = document.querySelector("#sent");
  if (sent) sent.textContent = String(new FormData(form).get("body")).slice(0, 200);
});

document.querySelector("#open-sheet")?.addEventListener("click", () => {
  document.querySelector<HTMLElement & { show(): void }>("#sheet")?.show();
});

// source code: a long line, a Hebrew comment, tabs and a Japanese string
const code = document.querySelector<HTMLElement & { value: string }>("#code");
code?.setAttribute(
  "value",
  'package main\n\nimport (\n\t"fmt"\n\t"net/http"\n)\n\n// שרת קטן שעונה לכל בקשה\nfunc main() {\n\thttp.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintf(w, "こんにちは, %s! This line is long on purpose, to scroll sideways inside the editor", r.URL.Path) })\n\t_ = http.ListenAndServe(":8080", nil)\n}\n',
);
document
  .querySelector("#code-wrap")
  ?.setAttribute(
    "value",
    "# Server\n\nA long paragraph that wraps inside the editor rather than scrolling sideways, because this editor has wrap set.\n",
  );
const codeForm = document.querySelector<HTMLFormElement>("#code-form");
codeForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const sent = document.querySelector("#code-sent");
  if (sent) sent.textContent = String(new FormData(codeForm).get("code")).slice(0, 40);
});
