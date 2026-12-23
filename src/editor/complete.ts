import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { type Extension, Facet } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { inCode } from "./commands";

// Suggestion is what a provider offers for what was typed: value is what
// goes into the text (a login, an issue number, an item key), label the
// words the list shows beside it (a person's name, an issue's title), and
// detail a muted note after those (a role, a state, a repository).
export type Suggestion = { value: string; label?: string; detail?: string };

// Option is a list entry with the suggestion's label as its name, drawn
// between the value and the detail.
type Option = Completion & { name?: string };

// words are a suggestion's label and detail as the list shows them.
const words = (s: Suggestion): Pick<Option, "name" | "detail"> => ({
  name: s.label || undefined,
  detail: s.detail || undefined,
});

export type Provider = (query: string, signal: AbortSignal) => Promise<Suggestion[]>;

// RepositoryProvider looks up the issues and pull requests of a repository
// the text names, as in acme/platform/dns#12.
export type RepositoryProvider = (
  repository: string,
  query: string,
  signal: AbortSignal,
) => Promise<Suggestion[]>;

// Providers are the app's lookups: people for @, issues and pull requests
// for # (and for owner/name# with repositoryReferences), project items for
// KEY-12. Each is asked as the reader types.
export type Providers = {
  mentions?: Provider;
  references?: Provider;
  repositoryReferences?: RepositoryProvider;
  keys?: Provider;
};

export const providers = Facet.define<Providers, Providers>({
  combine: (v) => Object.assign({}, ...v),
});

export type SlashCommand = {
  name: string;
  label: string;
  // keywords are other words that find it, such as h1 for a heading.
  keywords?: string;
  run: (view: EditorView) => void;
};

export const slashCommands = Facet.define<SlashCommand[], SlashCommand[]>({
  combine: (v) => v.flat(),
});

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();

// after says whether the text before from lets a reference start there:
// the line's start, a space or an opening bracket, not inside a word or address.
const after = (ctx: CompletionContext, from: number) => {
  const prev = ctx.state.sliceDoc(from - 1, from);
  return from === ctx.state.doc.lineAt(from).from || /[\s([{>"'“‘]/.test(prev);
};

async function ask(
  ctx: CompletionContext,
  provider: Provider | undefined,
  query: string,
): Promise<Suggestion[] | null> {
  if (!provider) return null;
  const abort = new AbortController();
  ctx.addEventListener("abort", () => abort.abort(), { onDocChange: true });
  try {
    const found = await provider(query, abort.signal);
    return ctx.aborted ? null : found;
  } catch {
    return null;
  }
}

export async function references(ctx: CompletionContext): Promise<CompletionResult | null> {
  if (inCode(ctx.state, ctx.pos)) return null;
  const p = ctx.state.facet(providers);
  const mention = ctx.matchBefore(/@[\p{L}\p{N}_.-]*/u);
  if (mention && after(ctx, mention.from)) {
    const found = await ask(ctx, p.mentions, mention.text.slice(1));
    if (!found) return null;
    return {
      from: mention.from,
      filter: false,
      options: found.map(
        (s): Option => ({
          label: `@${s.value}`,
          ...words(s),
          apply: `@${s.value} `,
          type: "mention",
        }),
      ),
    };
  }
  const named = ctx.matchBefore(/(?:[\p{L}\p{N}_.-]+\/)+[\p{L}\p{N}_.-]+#[\p{L}\p{N}_-]*/u);
  if (named && after(ctx, named.from)) {
    const hash = named.text.lastIndexOf("#");
    const repository = named.text.slice(0, hash);
    const lookup = p.repositoryReferences;
    const found = await ask(
      ctx,
      lookup && ((query, signal) => lookup(repository, query, signal)),
      named.text.slice(hash + 1),
    );
    if (!found) return null;
    return {
      from: named.from,
      filter: false,
      options: found.map(
        (s): Option => ({
          label: `#${s.value}`,
          ...words(s),
          apply: `${repository}#${s.value}`,
          type: "reference",
        }),
      ),
    };
  }
  const issue = ctx.matchBefore(/#[\p{L}\p{N}_-]*/u);
  if (issue && after(ctx, issue.from)) {
    const found = await ask(ctx, p.references, issue.text.slice(1));
    if (!found) return null;
    return {
      from: issue.from,
      filter: false,
      options: found.map(
        (s): Option => ({
          label: `#${s.value}`,
          ...words(s),
          apply: `#${s.value}`,
          type: "reference",
        }),
      ),
    };
  }
  const key = ctx.matchBefore(/[A-Z][A-Z0-9]{1,9}-\d*/);
  if (key && after(ctx, key.from)) {
    const found = await ask(ctx, p.keys, key.text);
    if (!found) return null;
    return {
      from: key.from,
      filter: false,
      options: found.map(
        (s): Option => ({
          label: s.value,
          ...words(s),
          apply: s.value,
          type: "key",
        }),
      ),
    };
  }
  return null;
}

// slash lists the commands after a / at the start of a line or after a space.
export function slash(ctx: CompletionContext): CompletionResult | null {
  const typed = ctx.matchBefore(/\/[\p{L}\p{N}-]*/u);
  if (!typed || !after(ctx, typed.from) || inCode(ctx.state, ctx.pos)) return null;
  const q = fold(typed.text.slice(1));
  const all = ctx.state.facet(slashCommands);
  const found = all.filter((c) =>
    fold(`${c.label} ${c.keywords ?? ""} ${c.name}`)
      .split(/\s+/)
      .some((w) => w.startsWith(q)),
  );
  if (!found.length) return null;
  return {
    from: typed.from,
    filter: false,
    options: found.map(
      (c, i): Completion => ({
        label: c.label,
        type: "command",
        boost: -i,
        apply: (view, _completion, from, to) => {
          view.dispatch({ changes: { from, to }, userEvent: "delete" });
          c.run(view);
        },
      }),
    ),
  };
}

function name(c: Completion): Node | null {
  const text = (c as Option).name;
  if (!text) return null;
  const el = document.createElement("span");
  el.className = "cm-md-name";
  el.textContent = text;
  return el;
}

export function completion(): Extension {
  return autocompletion({
    override: [slash, references],
    icons: false,
    activateOnTypingDelay: 150,
    tooltipClass: () => "cm-md-complete",
    optionClass: (c) => (c.type ? `cm-md-${c.type}` : ""),
    // the label goes between the value (50) and the muted detail (80)
    addToOptions: [{ render: name, position: 60 }],
  });
}
