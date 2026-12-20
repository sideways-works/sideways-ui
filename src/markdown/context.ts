import type { Items } from "./refs";

// Where a document lives, so its relative links and images resolve and
// its references link to its forge.
export type Forge = {
  kind: "github" | "gitlab" | "bitbucket";
  // url is the forge's address, such as https://github.com.
  url: string;
};

export type MarkdownContext = {
  // repository is the owner and name at the forge, such as acme/tools.
  repository?: string;
  // ref is the commit or branch the document was read at.
  ref?: string;
  // path is the document's own path in the repository.
  path?: string;
  forge?: Forge;
  // files is where the app serves the repository's files at ref, ending
  // in a slash; a relative image or link resolves below it.
  files?: string;
  // wiki is where [[Page]] links lead, ending in a slash; without it they
  // lead to Page.md beside the document.
  wiki?: string;
  // items links item keys such as API-91.
  items?: Items;
};

const hosts: Record<string, Forge["kind"]> = {
  "github.com": "github",
  "gitlab.com": "gitlab",
  "bitbucket.org": "bitbucket",
};

// forgeOf reads a repository's remote URL: its forge and its name there,
// for GitHub, GitLab and Bitbucket, with GitLab's groups (a/b/c) kept.
export function forgeOf(remote: string): Pick<MarkdownContext, "forge" | "repository"> {
  const m = /^(?:https:\/\/|git@|ssh:\/\/git@)([^/:]+)[:/]((?:[^/]+\/)+[^/]+?)(?:\.git)?\/?$/.exec(
    remote.trim(),
  );
  const kind = m && hosts[m[1] ?? ""];
  if (!m || !kind) return {};
  return { forge: { kind, url: `https://${m[1]}` }, repository: m[2] };
}

type Ref =
  | { type: "issue"; user: string; project: string; no: string }
  | { type: "commit"; user: string; project: string; hash: string }
  | { type: "compare"; user: string; project: string; base: string; compare: string }
  | { type: "mention"; user: string };

// referenceURL is where a forge shows an issue, a commit, a range or a
// user; false leaves the reference as text.
export function referenceURL(forge: Forge, v: Ref): string | false {
  const lab = forge.kind === "gitlab" ? "/-" : "";
  if (v.type === "mention") return forge.kind === "bitbucket" ? false : `${forge.url}/${v.user}`;
  const repo = `${forge.url}/${v.user}/${v.project}${lab}`;
  switch (v.type) {
    case "issue":
      return `${repo}/issues/${v.no}`;
    case "commit":
      return `${repo}/${forge.kind === "bitbucket" ? "commits" : "commit"}/${v.hash}`;
    case "compare":
      return forge.kind === "bitbucket" ? false : `${repo}/compare/${v.base}...${v.compare}`;
  }
}

// blobURL is where a forge shows a file of the repository at ref.
export function blobURL(c: MarkdownContext, path: string): string | undefined {
  if (!c.forge || !c.repository || !c.ref) return undefined;
  const at = `${c.forge.url}/${c.repository}`;
  const file = path.split("/").map(encodeURIComponent).join("/");
  switch (c.forge.kind) {
    case "gitlab":
      return `${at}/-/blob/${c.ref}/${file}`;
    case "bitbucket":
      return `${at}/src/${c.ref}/${file}`;
    default:
      return `${at}/blob/${c.ref}/${file}`;
  }
}
