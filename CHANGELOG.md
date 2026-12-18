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
- `@sideways-works/prx` (^0.2.0) is an optional peer dependency: an app
  that draws no prx pages doesn't install it.

Migrating a host:

- Install `@sideways-works/prx` 0.2.0 beside this package.
- Replace your own prx element renderer with `mount` from
  `@sideways-works/prx`, after `initPrx(...)`.
- Give `initPrx` your own components for the kinds whose look is yours,
  `embed` above all: it is the app's to draw in a sandboxed frame.
