import type { Link, Root as MdRoot } from "mdast";
import { findAndReplace } from "mdast-util-find-and-replace";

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
