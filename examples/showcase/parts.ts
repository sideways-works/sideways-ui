// piperun-switch, piperun-fieldset, piperun-field's required mark and
// piperun-table's cards, in each theme, direction and text size: npm run
// showcase, then open parts.html (?theme=dark&dir=rtl to start so).
import "./fonts";
import "../../src/index";

const root = document.documentElement;
const switches = document.querySelector<HTMLFormElement>(".switches");
const apply = () => {
  if (!switches) return;
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
  root.style.fontSize = `${view.get("text")}%`;
};
switches?.addEventListener("change", apply);
const params = new URLSearchParams(location.search);
for (const name of ["theme", "dir", "text"]) {
  const v = params.get(name);
  const select = switches?.elements.namedItem(name);
  if (v && select instanceof HTMLSelectElement) select.value = v;
}
apply();

const form = document.querySelector<HTMLFormElement>("#switches");
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const sent = document.querySelector("#sent");
  if (sent) sent.textContent = [...new FormData(form).keys()].join(", ") || "nothing";
});
