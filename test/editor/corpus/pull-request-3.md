This adds `initPrx({components, tokens, theme})`, which maps prx's element kinds to Sideways UI's elements and tokens. It is exported as `@sideways-works/sideways-ui/prx`, and `@sideways-works/prx` is its peer dependency. Its counterpart is sideways-works/prx#4.

The devDependency points at the tarball attached to prx's v0.2.0 release, so `npm ci` installs it without a registry token. The lockfile records its sha512 integrity.

## What changes

- `src/prx.ts`, built as its own entry (`vite build --mode prx`) with `@sideways-works/prx` left external. `dist/prx.js` is 3.3 kB.
- Mapping from prx kinds to Sideways UI elements:

| prx kind | Sideways UI element | Notes |
|---|---|---|
| `button` | `piperun-button` | `tone` sets the variant; busy while its event waits |
| `status` | `piperun-status` | |
| `empty`, `loading`, `skeleton` | `piperun-empty` | |
| `markdown` | `piperun-markdown` | inline when unlabelled |
| `glyph` | `piperun-icon` | |
| `spark` | `piperun-spark` | |
| `chart` | `piperun-chart` | lines coloured by status tokens |
| `dialog` | `piperun-dialog` | `piperun-close` sends its action |
| `tabs` | `piperun-tabs` | only the chosen panel is drawn; `piperun-select` sends the choice |
| `field` | `piperun-field` | |
| `table`, `data` | `piperun-table` | wraps prx's plain table, which becomes cards on phones |

- Every other kind draws as prx's plain HTML. The app's `components` override any kind.
- `tokens` sets values for tokens.css's custom properties on each page's root. `theme` sets the root's `data-theme`.
- `initPrx` throws a clear error if the package's elements aren't defined yet, so the app imports `@sideways-works/sideways-ui` first.
- `package.json`:
  - new `./prx` export;
  - `@sideways-works/prx` `^0.2.0` as an optional peer dependency (as react is), and the v0.2.0 release tarball as a devDependency;
  - the build runs the new mode.
- Tests (`test/prx.test.ts`):
  - kinds draw as the elements;
  - unmapped kinds fall back to plain HTML;
  - tokens and theme are applied;
  - only the chosen tab draws, and a choice is sent;
  - a pressed button shows busy;
  - app components override the defaults.
- README section "Drawing prx pages" and a new CHANGELOG.md with migration notes.

## Choices made where the spec left room

- **An `./prx` subpath, not the main entry.** An app that draws no prx pages never loads `@sideways-works/prx`.
- **`initPrx` doesn't import the elements itself.** It checks that they are defined instead. That keeps the elements in one module and avoids a shared chunk between two entries.
- **`embed` isn't mapped.** Drawing a plugin's own element in a sandboxed frame is the host's job (prx#3), so each host passes its own `embed`.
- **The package version isn't bumped and there is no tag.** The CHANGELOG entry is under "Unreleased".

## Migrating a host

- Install `@sideways-works/prx` 0.2.0.
- Call `initPrx(...)` once before the first page mounts.
- Replace your own element renderer with prx's `mount`.
- Pass your own components for kinds whose look is yours, `embed` above all.

## Checks

Run against the published prx 0.2.0 (release tarball), after merging main (0.8.0):

- `npm ci` from a clean checkout installs without a token.
- `npm run lint` (Biome, tsc strict, whitespace) passes.
- `npm test` passes: 201 tests in 12 files.
- `npm run build` passes and emits `dist/prx.js` (3.3 kB, `@sideways-works/prx` external) and `dist/prx.d.ts`.
- `test/prx.test.ts` also passes when it imports the built `dist/prx.js` and `dist/sideways-ui.js` in place of the sources.

