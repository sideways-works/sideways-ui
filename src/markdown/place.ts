import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";
import { blobURL, type MarkdownContext } from "./context";

const scheme = /^[a-z][a-z0-9+.-]*:/i;

// resolve is a relative reference's path in the repository, or undefined
// when it leaves the repository; a leading slash starts at its root.
export function resolve(c: MarkdownContext, ref: string): string | undefined {
  const [path = ""] = ref.split(/[?#]/, 1);
  const base = path.startsWith("/") ? [] : (c.path ?? "").split("/").slice(0, -1);
  const out = base.filter(Boolean);
  let parts: string[];
  try {
    parts = decodeURI(path).split("/");
  } catch {
    return undefined;
  }
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (!out.length) return undefined;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

const hostOf = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return "";
  }
};

const fileURL = (c: MarkdownContext, path: string) =>
  c.files ? `${c.files}${path.split("/").map(encodeURIComponent).join("/")}` : undefined;

// relative is a reference that is neither absolute nor within the page.
const relative = (v: string) =>
  v !== "" && !scheme.test(v) && !v.startsWith("//") && !v.startsWith("#");

export type PlaceOptions = {
  context: MarkdownContext;
  proxy?: (url: string) => string | Promise<string>;
};

// rehypePlace points a document's relative links and images at its
// repository through the app, its srcset candidates through the image
// proxy as images go, and marks images meant for one color scheme. A
// document with no repository keeps its relative links as GitHub's
// comments do, but loads no relative image: it would ask the app's own
// paths with the viewer's session.
export function rehypePlace({ context: c, proxy }: PlaceOptions) {
  const placed = !!(c.files || (c.forge && c.repository && c.ref));
  const image = async (v: string): Promise<string | undefined> => {
    if (relative(v)) {
      const path = resolve(c, v);
      return path === undefined ? undefined : fileURL(c, path);
    }
    if (/^https?:/i.test(v)) return proxy ? (await proxy(v)) || undefined : undefined;
    return undefined;
  };
  return async (tree: Root) => {
    const sources: Element[] = [];
    visit(tree, "element", (node: Element) => {
      const p = node.properties;
      if (placed && node.tagName === "a" && typeof p.href === "string" && relative(p.href)) {
        const path = resolve(c, p.href);
        const hash = p.href.includes("#") ? p.href.slice(p.href.indexOf("#")) : "";
        const to = path === undefined ? undefined : (blobURL(c, path) ?? fileURL(c, path));
        if (to) p.href = to + hash;
        else delete p.href;
      }
      if (node.tagName === "img" && typeof p.src === "string") {
        const only = /#gh-(dark|light)-mode-only$/.exec(p.src)?.[1];
        if (only) p.dataOnly = only;
        if (!proxy && /^https?:/i.test(p.src)) {
          // without a proxy an outside image can't load: a link names its host
          const host = hostOf(p.src);
          const alt = typeof p.alt === "string" && p.alt ? `${p.alt} · ` : "";
          node.tagName = "a";
          node.properties = { href: p.src, target: "_blank", rel: ["nofollow", "noopener"] };
          node.children = [{ type: "text", value: `${alt}${host}` }];
          return;
        }
        if (relative(p.src)) {
          const path = resolve(c, p.src);
          const to = path === undefined ? undefined : fileURL(c, path);
          if (to) p.src = to;
          else delete p.src;
        }
      }
      if (node.tagName === "source" && p.srcSet !== undefined) sources.push(node);
    });
    // a candidate whose URL is no image the page may load is dropped
    await Promise.all(
      sources.map(async ({ properties: p }) => {
        const candidates = (
          Array.isArray(p.srcSet) ? p.srcSet.map(String) : String(p.srcSet).split(",")
        )
          .map((s) => s.trim().split(/\s+/))
          .filter(([, ...w]) => w.every((d) => /^\d+(\.\d+)?[wx]$/.test(d)));
        const set = await Promise.all(
          candidates.map(async ([u = "", ...w]) => {
            const to = await image(u);
            return to ? [to, ...w].join(" ") : "";
          }),
        );
        p.srcSet = set.filter(Boolean).join(", ");
        if (!p.srcSet) delete p.srcSet;
      }),
    );
  };
}

// rehypePictures keeps a picture's image its direct child, unwrapping the
// link the image plugin puts around it: a browser chooses among a
// picture's sources only for an image right inside it.
export function rehypePictures() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "picture") return;
      node.children = node.children.map((k) => {
        const only = k.type === "element" && k.tagName === "a" ? k.children : [];
        return only.length === 1 && only[0]?.type === "element" ? only[0] : k;
      });
    });
  };
}
