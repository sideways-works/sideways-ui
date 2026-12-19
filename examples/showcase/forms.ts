// Forms whose submit is a piperun-button, for the browser tests: each
// submit is logged and kept on the page. ?framed is the same page in a
// frame sandboxed without allow-forms, as a plugin's frame is.
import "./fonts";
import "../../src/index";

const log: string[] = [];
(window as unknown as { formEvents: string[] }).formEvents = log;

document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const by = (e as SubmitEvent).submitter;
  log.push(`${form.id} ${by ? by.id || by.localName : "none"}`);
});

const framed = new URLSearchParams(location.search).has("framed");
const frame = document.querySelector<HTMLIFrameElement>("#framed iframe");
if (framed) document.getElementById("framed")?.remove();
else if (frame) frame.src = "forms.html?framed";
