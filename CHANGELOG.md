# Changelog

## Unreleased

### An adapter for prx pages

- New: `@sideways-works/sideways-ui/prx` exports `initPrx({components,
  tokens, theme})`. It maps prx's element kinds to these elements and
  sets the adapter `@sideways-works/prx` draws every page with:
  - buttons (`piperun-button`, busy while their event waits);
  - statuses (`piperun-status`);
  - empty, loading and skeleton states (`piperun-empty`);
  - markdown (`piperun-markdown`);
  - glyphs (`piperun-icon`);
  - sparks and charts (`piperun-spark`, `piperun-chart`);
  - dialogs (`piperun-dialog`);
  - tabs (`piperun-tabs`), drawing the chosen panel alone;
  - fields (`piperun-field`);
  - tables and data tables (`piperun-table`).
- `components` puts the app's own components over these. `tokens` sets
  values for tokens.css's custom properties on each page's root. `theme`
  sets its `data-theme`.
- `@sideways-works/prx` (^0.3.0) is an optional peer dependency: an app
  that draws no prx pages doesn't install it.

Migrating a host:

- Install `@sideways-works/prx` 0.3.0 beside this package.
- Replace your own prx element renderer with `mount` from
  `@sideways-works/prx`, after `initPrx(...)`.
- Give `initPrx` your own components for the kinds whose look is yours,
  `embed` above all: it is the app's to draw in a sandboxed frame.

### A plugin's own UI in a sandboxed frame

- New: `piperun-plugin-frame`, defined by `@sideways-works/sideways-ui/prx`,
  mounts a plugin's own UI in an `<iframe sandbox="allow-scripts">` and
  answers it over `@sideways-works/prx/bridge`. `connect(handlers,
  context)` serves the frame (origin `"null"`) before loading `src` with
  `#prx-host=<the page's origin>`; `update(partial)` tells the UI a new
  context; leaving the page closes the bridge. The frame takes the
  height the UI tells (never under `min-height`), hides while the UI
  shows nothing, and sends `prx-height`, `prx-shows`, `prx-dirty` and
  `prx-title` events. `label` names the frame.
- New: `tokenValues(root?)` in the main entry: the tokens' values as the
  page computes them now, for a context's `tokens`.
- New: `initPrxFrame(host, options)` and `applyContext(context, root?)`
  in `@sideways-works/sideways-ui/prx`: a framed UI takes the host's
  tokens, theme, language and direction on its document, set through the
  CSSOM, and follows each new context live.
- The bridge needs `@sideways-works/prx` 0.3.0, now the peer dependency's
  least version.

Migrating a host:

- Mount each plugin UI you framed yourself with `piperun-plugin-frame`
  and `connect(handlers, context)` in place of your own iframe and
  `serve` call, with `tokens: tokenValues()` in the context.
- On a theme or language change, call `update({ theme, lang, dir,
  tokens: tokenValues() })` on each frame.
- In the plugin's UI, call `initPrxFrame(connect())` in place of applying
  the context's look yourself.
