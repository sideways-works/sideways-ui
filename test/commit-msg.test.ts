import { describe, expect, it } from "vitest";
import { problem } from "../tools/commit-msg.ts";

describe("the commit-msg hook", () => {
  it.each([
    ["fix(cli): a bug\n", ""],
    ["feat: a thing", ""],
    ["docs(book): a page\n\n\n", ""],
    ["fix: a bug\n# Please enter the commit message\n#\n", ""],
    ["fix: a bug\n\nA body.\n", "one subject line and nothing else (found 3 lines)"],
    ["fix: a bug\nCo-Authored-By: x\n", "one subject line and nothing else (found 2 lines)"],
    [`fix: ${"é".repeat(68)}\n`, "subject is 73 characters, at most 72"],
    [`fix: ${"é".repeat(67)}\n`, ""],
    ["Fix the bug\n", "subject must be conventional: type(scope)?: summary"],
    ["fix(Cli): x\n", "subject must be conventional: type(scope)?: summary"],
    ["", "subject must be conventional: type(scope)?: summary"],
  ])("%j", (msg, want) => {
    expect(problem(msg)).toBe(want);
  });
});
