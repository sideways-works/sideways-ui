// piperun-terminal: a log with colours, a long line and a link, a console
// that echoes what is typed, and one that opens hidden. npm run showcase,
// then open terminal.html (?theme=dark&dir=rtl to start so).
import "./fonts";
import "../../src/index";
import type { PiperunTerminal } from "../../src/index";

const root = document.documentElement;
const switches = document.querySelector<HTMLFormElement>(".switches");
const apply = () => {
  if (!switches) return;
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.dir = String(view.get("dir"));
};
switches?.addEventListener("change", apply);
const params = new URLSearchParams(location.search);
for (const name of ["theme", "dir"]) {
  const v = params.get(name);
  const select = switches?.elements.namedItem(name);
  if (v && select instanceof HTMLSelectElement) select.value = v;
}
apply();

const log = document.querySelector<PiperunTerminal>("#log");
const names = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
if (log) {
  log.writeln("\x1b[1m$ make test\x1b[0m");
  names.forEach((n, i) => {
    log.writeln(`\x1b[3${i}m${n.padEnd(8)}\x1b[0m \x1b[9${i}mbright ${n}\x1b[0m`);
  });
  log.writeln(
    `building ${"a-very-long-path/".repeat(8)}main.go with every flag the build was given, so this line wraps`,
  );
  log.writeln("docs: https://example.com/build/1234?step=test");
  log.writeln("ok  \x1b[32mPASS\x1b[0m  42 tests  \x1b[31mFAIL\x1b[0m 0  עברית בלוג");
  for (let i = 1; i <= 60; i++) log.writeln(`line ${i}`);
}

// The console echoes as a shell would: letters as typed, Enter starts a new prompt.
const con = document.querySelector<PiperunTerminal>("#console");
const sent = document.querySelector("#sent");
const size = document.querySelector("#size");
const seen: string[] = [];
if (con) {
  con.write("$ ");
  con.addEventListener("piperun-terminal-data", (e) => {
    const data = (e as CustomEvent<{ data: string }>).detail.data;
    seen.push(JSON.stringify(data));
    if (sent) sent.textContent = seen.slice(-8).join(" ");
    if (data === "\r") con.write("\r\n$ ");
    else if (data === "\x7f") con.write("\b \b");
    else if (data.charCodeAt(0) >= 32) con.write(data);
  });
  con.addEventListener("piperun-terminal-resize", (e) => {
    const { cols, rows } = (e as CustomEvent<{ cols: number; rows: number }>).detail;
    if (size) size.textContent = `${cols}x${rows}`;
  });
}
document.querySelector<PiperunTerminal>("#later")?.writeln("written before it was shown");
