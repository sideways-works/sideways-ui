// piperun-select on messy data, in each theme, direction and text size:
// npm run showcase, then open select.html.
import "./fonts";
import "../../src/index";

const root = document.documentElement;
const switches = document.querySelector<HTMLFormElement>(".switches");
switches?.addEventListener("change", () => {
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
  root.style.fontSize = `${view.get("text")}%`;
});

const option = (value: string, label = value, extra: Record<string, string> = {}) => {
  const o = document.createElement("option");
  o.value = value;
  o.textContent = label;
  for (const [k, v] of Object.entries(extra)) o.setAttribute(k, v);
  return o;
};

// 200 branches: the default, some long, some in Hebrew and Japanese, some protected.
const branch = document.querySelector("#branch");
const words = ["fix", "feat", "chore", "docs", "refactor", "deps"];
const topics = [
  "login",
  "merge-queue",
  "pull-request-review-threads-with-suggested-changes-and-batch-apply",
  "סניף-עברית",
  "日本語のブランチ名",
  "ssh-keys",
  "webhooks",
];
branch?.append(option("main", "main", { "data-icon": "branch", "data-description": "Default" }));
for (let i = 1; i < 200; i++) {
  const name = `${words[i % words.length]}/${topics[i % topics.length]}-${i}`;
  const extra: Record<string, string> = { "data-icon": "branch" };
  if (i % 37 === 0) {
    extra.disabled = "";
    extra["data-description"] = "Protected: only maintainers push here";
  }
  branch?.append(option(name, name, extra));
}

// Languages, each named in its own script.
const lang = document.querySelector("#lang");
const languages: [string, string, string?][] = [
  ["en", "English"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["fr", "Français"],
  ["it", "Italiano"],
  ["pt", "Português"],
  ["pl", "Polski"],
  ["ru", "Русский"],
  ["ja", "日本語"],
  ["ko", "한국어"],
  ["zh", "中文"],
  ["he", "עברית", "rtl"],
];
for (const [code, name, dir] of languages) {
  lang?.append(option(code, name, dir ? { lang: code, dir } : { lang: code }));
}

for (const id of ["#clipped", "#bottom"]) {
  const el = document.querySelector(id);
  for (let i = 1; i <= 40; i++) el?.append(option(`m${i}`, `Milestone ${i}`));
}

const log = document.querySelector("#log");
const form = document.querySelector<HTMLFormElement>("#form");
for (const type of ["input", "change"]) {
  form?.addEventListener(type, (e) => {
    const el = e.target as HTMLElement & { name: string; value: string };
    if (log) log.textContent = `${type} ${el.name || "(no name)"} = "${el.value}"`;
  });
}
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (log) log.textContent = `submit ${new URLSearchParams(new FormData(form) as never)}`;
});
form?.addEventListener("reset", () => {
  if (log) log.textContent = "reset";
});

const dialog = document.querySelector("piperun-dialog");
document.querySelector("#open-dialog")?.addEventListener("click", () => dialog?.show());
