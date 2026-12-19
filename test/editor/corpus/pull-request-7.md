Replaces #5, which closed when its base branch `feat/prx-adapter` was deleted after #3 merged.

Needs `@sideways-works/prx` 0.3.0 and its bridge (`@sideways-works/prx/bridge`). The peer dependency is now `^0.3.0`, and the dev dependency is the tarball attached to prx's v0.3.0 release, so `npm ci` installs it without a registry token. The lockfile records its sha512 integrity. `initPrx` (#3) and 0.9.0 are merged in from main.

## What it adds

- `piperun-plugin-frame`, defined by `@sideways-works/sideways-ui/prx`:
  it mounts a plugin's untrusted UI in `<iframe sandbox="allow-scripts">`
  (never `allow-same-origin`).
  - `connect(handlers, context)` calls prx's `serve` with the iframe and
    origin `"null"`. Only then does it set the iframe's `src`: the
    `src` attribute (http or https only) with its fragment replaced by
    `#prx-host=<encoded page origin>`.
  - `update(partial)` passes a new context through. A second `connect`
    closes the first, and removing the element closes the bridge.
  - The `height` emit sizes the frame: whole pixels, never under
    `min-height`, width 100%, no border.
  - The `shows` emit toggles the element's `hidden`.
  - Every emit is also dispatched as `prx-height`, `prx-shows`,
    `prx-dirty` or `prx-title` (bubbling, composed, with the value as
    `detail`), and the host's own `emit` handler still hears it.
  - `label` becomes the iframe's `title`.
- `tokenValues(root?)` in the main entry: the values that tokens.css's
  custom properties have on the host page now, for the current theme and
  language. Pass them as the context's `tokens`.
- `initPrxFrame(host, options)` and `applyContext(context, root?)` in
  the prx entry, for the UI inside the frame:
  - `initPrxFrame` sets the adapter as `initPrx(options)` does,
    subscribes with `onContext` before it awaits `host.context()`, and
    puts the context on `document.documentElement`: tokens through
    `style.setProperty` (the CSSOM, which the frame's style policy
    allows), plus `data-theme`, `lang` and `dir`.
  - Each later context is applied the same way. Tokens a later context
    drops are removed.
  - It resolves to `{ context, adapter, stop }`.
- Tests (vitest, happy-dom):
  - reading and applying tokens;
  - `initPrxFrame` with a fake Host: a first context, then a live change,
    then stop;
  - the frame element with a faked `serve`: the exact sandbox value, no
    `src` while `serve` runs, the fragment, height and shows, the
    events, and closing.
- README section "A plugin's own UI in a frame". CHANGELOG entry with
  migration notes for hosts.

## What a host does

- Install `@sideways-works/prx` 0.3.0.
- Import `@sideways-works/sideways-ui/prx` to define the element.
- Create a `piperun-plugin-frame` with `src`, `label` (in the viewer's
  language) and `min-height`, and call `connect(handlers, context)`.
  `handlers` are your call/navigate/toast/confirm with your auth. The
  context carries `tokens: tokenValues()`.
- After a theme or language change, call
  `update({ theme, lang, dir, tokens: tokenValues() })`. The frame's
  root tokens outrank its own theme, so the tokens have to be read again.
- In the plugin's UI: `await initPrxFrame(connect())`.

## Decisions

- The look goes on the frame document's root only, never into the
  adapter's per-page `tokens` and `theme`. prx copies those onto each
  page root when it mounts, and they would go stale on a live change.
- `initPrxFrame` is a separate async function, so `initPrx` keeps its
  synchronous return.
- The element lives in the prx entry, so the main and React bundles
  don't pull in the bridge. For the same reason it has no JSX typing in
  the React entry.

## Checks

Run against the published prx 0.3.0 (release tarball):

- `npm ci` from a clean checkout installs without a token.
- `npm run lint` (Biome, tsc strict, whitespace) passes.
- `npm test` passes: 213 tests in 14 files.
- `npm run build` passes. `dist/prx.js` (8.9 kB) leaves `@sideways-works/prx` and `@sideways-works/prx/bridge` external.
- prx 0.3.0 changes `framePolicyFor(uiOrigin, ...hostOrigins)` to take the UI's own origin first. Nothing here calls it or documents it, so nothing changes.


