import type { Link, Root as MdRoot } from "mdast";
import { findAndReplace } from "mdast-util-find-and-replace";
import { type Forge, referenceURL } from "./context";

// Items is how a document's item keys, such as API-91, link: the project
// keys that count, and the URL of an item with {key} and {number} in it.
export type Items = { keys: string[]; url: string };

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// remarkItems links each KEY-12 whose key is one of the keys, outside code
// and links, as GitHub's autolinked references do.
export const remarkItems = (o: { items?: Items }) => (tree: MdRoot) => {
  const keys = (o.items?.keys ?? []).filter((k) => /^[A-Za-z][A-Za-z0-9_]*$/.test(k));
  const url = o.items?.url;
  if (!keys.length || !url) return;
  const find = new RegExp(`(?<![\\w/#-])(${keys.map(literal).join("|")})-(\\d+)(?![\\w-])`, "g");
  findAndReplace(tree, [
    find,
    (all: string, key: string, number: string) => {
      const link: Link = {
        type: "link",
        url: url.replace("{key}", encodeURIComponent(key)).replace("{number}", number),
        children: [{ type: "text", value: all }],
      };
      return link;
    },
  ]);
};

// A repository's name has two parts at most forges; where repositories
// sit in groups, as acme/platform/dns, it has more.
const segment = "[\\p{L}\\p{N}_.-]+";

// remarkNestedRefs links each issue (acme/platform/dns#12) and commit
// (acme/platform/dns@1a2b3c4) of a repository named in three parts or
// more, outside code and links, which remark-github, knowing only owner
// and name, would read as a reference to platform/dns.
export const remarkNestedRefs = (o: { forge?: Forge }) => (tree: MdRoot) => {
  const forge = o.forge;
  if (!forge) return;
  const find = new RegExp(
    `(?<![\\p{L}\\p{N}_./@#-])(${segment}(?:/${segment}){2,})(?:#(\\d+)|@([\\da-f]{7,40}))(?![\\p{L}\\p{N}_-])`,
    "gu",
  );
  findAndReplace(
    tree,
    [
      find,
      (all: string, repository: string, no?: string, hash?: string) => {
        const [user = "", ...rest] = repository.split("/");
        const project = rest.join("/");
        const url = no
          ? referenceURL(forge, { type: "issue", user, project, no })
          : referenceURL(forge, { type: "commit", user, project, hash: hash ?? "" });
        if (!url) return false;
        const text = hash ? `${repository}@${hash.slice(0, 7)}` : all;
        const link: Link = { type: "link", url, children: [{ type: "text", value: text }] };
        return link;
      },
    ],
    { ignore: ["link", "linkReference"] },
  );
};
