// The commit-msg hook's check: a message is one conventional subject line
// of at most 72 characters, with no body and no trailers. Comment lines and
// trailing blank lines don't count.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const subject = /^(feat|fix|chore|refactor|docs|test|perf|build|ci|style)(\([a-z0-9-]+\))?: .+/;

// problem says what is wrong with a commit message, or "" when nothing is.
export function problem(msg: string): string {
  const lines = msg
    .replace(/\n$/, "")
    .split("\n")
    .filter((l) => !l.startsWith("#"));
  while (lines.length > 1 && lines.at(-1) === "") lines.pop();
  const first = lines[0] ?? "";
  const length = [...first].length;
  if (lines.length !== 1) return `one subject line and nothing else (found ${lines.length} lines)`;
  if (length > 72) return `subject is ${length} characters, at most 72`;
  if (!subject.test(first)) return "subject must be conventional: type(scope)?: summary";
  return "";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = problem(readFileSync(process.argv[2] ?? "", "utf8"));
  if (found) {
    console.error(`commit-msg: ${found}`);
    process.exit(1);
  }
}
