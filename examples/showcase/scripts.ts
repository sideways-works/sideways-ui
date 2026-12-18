// The mixed-script sample in each theme and direction: npm run showcase,
// then open scripts.html.
import "./fonts";
import "../../src/index";

const sample = document.querySelector<HTMLTemplateElement>("#sample");
const samples = document.querySelector("#samples");
for (const theme of ["light", "dark"]) {
  for (const dir of ["ltr", "rtl"]) {
    const view = document.createElement("div");
    view.className = "sample";
    view.dataset.theme = theme;
    view.dir = dir;
    const label = document.createElement("p");
    label.className = "note";
    label.textContent = `${theme}, ${dir}`;
    view.append(label, sample?.content.cloneNode(true) ?? "");
    samples?.append(view);
  }
}
