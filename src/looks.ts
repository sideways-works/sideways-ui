import type { IconName } from "./icons";

// Look is how a state shows: its class in status.css and its glyph.
export type Look = { cls: string; icon: IconName };

const looks: Record<string, Look> = {
  passed: { cls: "st-pass", icon: "pass" },
  warned: { cls: "st-warn", icon: "warn" },
  failed: { cls: "st-fail", icon: "fail" },
  failing: { cls: "st-failing", icon: "fail" },
  errored: { cls: "st-err", icon: "err" },
  crashed: { cls: "st-lost", icon: "lost" },
  interrupted: { cls: "st-lost", icon: "lost" },
  lost: { cls: "st-lost", icon: "lost" },
  running: { cls: "st-run", icon: "run" },
  expanding: { cls: "st-run", icon: "run" },
  waiting: { cls: "st-wait", icon: "wait" },
  // Taken and working, such as a worker running a job: amber, apart from running's stripes.
  busy: { cls: "st-busy", icon: "busy" },
  asks: { cls: "st-ask", icon: "ask" },
  // Open and waiting on nobody, such as an open pull request.
  open: { cls: "st-open", icon: "open" },
  paused: { cls: "st-paused", icon: "pause" },
  skipped: { cls: "st-skip", icon: "skip" },
  superseded: { cls: "st-skip", icon: "skip" },
  stopped: { cls: "st-paused", icon: "stop" },
  stopping: { cls: "st-run", icon: "stop" },
  unchanged: { cls: "st-skip", icon: "skip" },
  // An item's state group.
  todo: { cls: "st-todo", icon: "issue-open" },
  doing: { cls: "st-doing", icon: "busy" },
  done: { cls: "st-done", icon: "issue-closed" },
  // A pull request's state; an open one is "pull-open" here, "open" being
  // the neutral look for a state nobody has decided on.
  "pull-open": { cls: "st-pull-open", icon: "pull-request" },
  "pull-merged": { cls: "st-pull-merged", icon: "pull-request-merged" },
  "pull-closed": { cls: "st-pull-closed", icon: "pull-request-closed" },
  "pull-draft": { cls: "st-pull-draft", icon: "pull-request-draft" },
};

// The states the status set knows; any other shows as waiting.
export const statuses = Object.keys(looks);

// succeeded is a state that counts as a success: passed, or warned.
export const succeeded = (status: string) => status === "passed" || status === "warned";

export const look = (status: string): Look =>
  (Object.hasOwn(looks, status) ? looks[status] : undefined) ?? { cls: "st-wait", icon: "wait" };
