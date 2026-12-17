# Sideways UI

The look piperun and sideproject share, as one npm package: the design
tokens, a status set, a dozen web components and the markdown renderer
every markdown surface uses. The components are plain custom elements, so
they work in any page and in a plugin's sandboxed frame; React apps get
typed JSX and a helper for writing their own elements.

The package is `@sideways-works/sideways-ui`. It used to live in piperun as
`@sideways-works/piperun-ui`, and the versions before 0.4.0 were published
under that name.

```mermaid
flowchart LR
  app[An app's page] -- imports --> js[sideways-ui.js<br/>the elements]
  app -- links --> css[sideways-ui.css<br/>tokens and statuses]
  ext[A plugin's frame] -- loads the same files --> js
  ext --> css
  js --> md["&lt;piperun-markdown&gt;<br/>GitHub's renderer, sanitized"]
  md -. loads when needed .-> lazy[grammars, KaTeX, Mermaid]
  react[React app] -- JSX types, defineReactElement --> js
  vite[An app's Vite build from source] -- markdownBuild --> md
```

## Install it

The package is private on GitHub Packages. Point npm at it in the app's
`.npmrc`, with the token taken from the environment:

```ini
@sideways-works:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

That file holds no secret, only the variable, so commit it as it is. Then:

```sh
export NODE_AUTH_TOKEN=$(gh auth token)   # needs read:packages
npm install @sideways-works/sideways-ui@0.4.0 --save-exact
```

Locally your GitHub token needs `read:packages` (`gh auth refresh -h
github.com -s read:packages`). In CI the job passes a token that can read
packages. Docker builds take it as a BuildKit secret, never a build
argument:

```dockerfile
RUN --mount=type=secret,id=npm_token,env=NODE_AUTH_TOKEN npm ci
```

Pin an exact version and upgrade on purpose.

## Use it

Import the module once, before the first render, and link the stylesheet:

```ts
import "@sideways-works/sideways-ui";
import "@sideways-works/sideways-ui/sideways-ui.css";
```

Importing the module defines every element. A page and a plugin that both
load it don't collide: an element already defined is kept.

| Element | What it is |
| --- | --- |
| `piperun-button` | a native button in the house look, with `variant`, `size="small"` and `pressed` |
| `piperun-field` | a label, a hint and an error around the caller's input |
| `piperun-status` | a state as a colour, a glyph and a word |
| `piperun-table` | the caller's table, read as cards on a phone, its `keys` columns on every card |
| `piperun-tabs`, `piperun-pager`, `piperun-dialog`, `piperun-empty`, `piperun-icon` | what their names say |
| `piperun-chart`, `piperun-spark` | uPlot charts that read at a glance, and sparklines |
| `piperun-markdown` | markdown as GitHub renders it |

Every word an element shows comes from the caller, as attributes or
content. The elements keep their `piperun-` names, their `Piperun*`
classes and their `piperun-*` events, since pages and plugins already use
them.

The module also exports the helpers that go with them: `look` and
`statuses` for the status set, `iconNames`, `copyText`, `forgeOf` and
`fetchSigner` for markdown, and `tokens`, the names of every custom
property in the tokens.

### Markdown

`<piperun-markdown>` is the one markdown renderer, for every surface that
shows markdown. It renders GitHub flavoured markdown with GitHub's own
sanitizing allowlist, alerts, emoji, heading anchors, math, Mermaid
diagrams and highlighted code. `context` places a repository's document so
its relative links and images resolve, and a `signer` sends outside images
through the app's image proxy. The grammars, KaTeX and Mermaid load only
when a document needs them.

An app that builds the package from its sources, through the `source`
export condition, adds the renderer's Vite plugins to its own config:

```ts
import { markdownBuild } from "@sideways-works/sideways-ui/markdown.vite";

export default defineConfig({ plugins: [...markdownBuild()] });
```

An app that imports the built module needs nothing more.

### React

`@sideways-works/sideways-ui/react` types every element for JSX, with its
properties and its events as `on<event-name>`, which React 19 attaches as
listeners:

```tsx
import "@sideways-works/sideways-ui";
import type {} from "@sideways-works/sideways-ui/react";

<piperun-pager page={2} pages={9} onpiperun-page={(e) => go(e.detail.page)} />;
```

It also has what a plugin needs to write its own elements in React:
`defineReactElement(name, Component, options)` renders a component into a
custom element (in a shadow root unless `shadow: false`), `usePiperun()`
returns the host the element was handed (its `fetch`, `navigate`, `lang`
and `day`, empty when sandboxed), `useLang()` the page's language,
`HostLink` a link that moves the page through the host, and `useShows`
tells the host whether the element has anything to show. React and
React DOM are optional peers; only this entry point needs them.

## Tokens and theming

`tokens.css` defines the look as custom properties on `:root`: colours
(`--bg`, `--fg`, `--muted`, `--panel`, `--line`, the status colours such as
`--pass`, `--fail`, `--warn` and `--run`), type (`--type-display`,
`--type-sans`, `--type-mono`), spacing (`--space-1` to `--space-8`), rules
and corners, the focus ring and `--target`, the 44px least height of a
control. `status.css` holds the status looks as `.st-*` classes for
pages. `sideways-ui.css` is both in one file.

Every token name is part of the package's interface: plugins read them, and
`tokens` lists them so a host can pass a page's values into a sandboxed
frame. A version never renames or drops one.

To theme a page, set the properties after the stylesheet, on `:root` or on
any element whose subtree should look different. The elements read them
through their shadow roots. The fonts the type tokens name (Bricolage
Grotesque, Instrument Sans and Martian Mono) come from the app; the package
doesn't ship them.

### Light and dark

The tokens are light by default. `data-theme="dark"` on the root, or on
any ancestor, switches to the dark set and to the dark `color-scheme`.
The app decides when, usually from `prefers-color-scheme` and the
reader's choice. Charts and markdown diagrams follow the nearest
`data-theme`, and the system setting when there is none, and draw again
when it changes.

### Right to left

The elements follow the page's direction. Set `dir="rtl"` on the root or
an ancestor: layouts use logical properties and mirror, the tabs' arrow
keys swap, the pager's buttons change ends and a field's select arrow
moves to the left. Numbers, code and identifiers keep their own direction
inside right to left text.

## Moving from piperun-ui

Rename the import from `@sideways-works/piperun-ui` to
`@sideways-works/sideways-ui`. Nothing else in the code changes: element
names, classes, events, the `piperun` host property and every token stay
as they were.

The built files are now `dist/sideways-ui.js` and `dist/sideways-ui.css`.
For this one version, `@sideways-works/sideways-ui/piperun-ui.css` still
resolves to the new stylesheet, so existing imports keep working. Switch to
`sideways-ui.css`; the alias goes in the next minor version.

## Working on it

```sh
npm install
npm run hooks       # lint and tests before each commit, and the message check
npm run lint        # Biome, tsc and the whitespace check
npm test            # Vitest (happy-dom)
npm run build       # dist/ and markdown.vite.js
```

Commit messages are one conventional subject line (`type(scope)?:
summary`) of at most 72 characters, with nothing after it.

## Releasing

1. Bump `version` in `package.json` and push it to `main`. A visual change
   to an existing element is at least a minor version.
2. Tag it and push the tag: `git tag v0.4.1 && git push origin v0.4.1`.
3. The Concourse pipeline in `ci/pipeline.yml` (team `sideways-works`)
   checks that the tag names the package's version, builds it and
   publishes it to GitHub Packages. A version already published is left as
   it is.
4. Update the pinned version in the apps.

Every push to `main` runs the lint, the tests and the build, and the result
shows on the commit.

## Licence

Apache License 2.0; see `LICENSE` and `NOTICE`.
