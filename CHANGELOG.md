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

## 0.8.0

### Added

- `piperun-select`: a select drawn in the house look from the caller's
  `option` and `optgroup` children, with an icon (`data-icon`) and a second
  line (`data-description`) per option, disabled options and groups, and a
  `searchable` variant with a filter field for long lists. It is
  form-associated: it sends its value under `name`, supports `required`,
  `setCustomValidity()`, validity and `form.reset()`, follows a disabled
  `fieldset`, and sends `input` and `change` when the reader picks, as a
  select does. It follows the WAI-ARIA select-only combobox: the focus
  stays on the trigger, the active option is announced through
  `aria-activedescendant`, and the arrows, Home, End, PageUp, PageDown,
  typeahead, Enter, Space, Escape and Tab work as they do there. On a fine
  pointer the list opens in the top layer, anchored to the trigger, flipped
  and kept inside the viewport; on a touch screen or below 768px it is a
  sheet from the bottom with 56px rows and 16px text. Looks `field`,
  `button` and `quiet`; right to left, forced colours and reduced motion.
- `Select` in `@sideways-works/sideways-ui/react`: `piperun-select` as a
  React form control, controlled with `value` or uncontrolled with
  `defaultValue`, with `onChange` and `onInput`.
- `piperun-field` labels a `piperun-select` as it does a select, and the
  menu sheet keeps one in its focus order.
- Every release's package is attached to its GitHub release, so it installs
  without a registry token.

### Replacing native select in an app

1. Pin `"@sideways-works/sideways-ui": "0.8.0"`.
2. Rename the element and keep the children: `<select>` becomes
   `<piperun-select>`, and its `option` and `optgroup` children stay as
   they are. In React, use `Select` from
   `@sideways-works/sideways-ui/react` in place of `select`: `value`,
   `defaultValue`, `name`, `required`, `disabled` and
   `onChange={(e) => set(e.target.value)}` keep working. With the bare
   element in JSX, listen with lower-case `onchange` and `oninput`.
3. Drop the classes that drew the native select (border, padding, height,
   background, the chevron image, `appearance-none`, `cursor-pointer`).
   The default look is the field's; pass `look="button"` for one that
   sits with buttons (a top bar's language or theme switch) and
   `look="quiet"` for one in a bar or a menu. Width still comes from the
   page (`w-full`, `w-64`, a grid cell).
4. Keep the label. `<label for>` with an `id`, a wrapping `label`,
   `aria-label` and a `piperun-field` around it all name it. A placeholder
   option such as `<option value="">Choose one</option>` still works; or
   drop it and set `placeholder="Choose one"`, which leaves the value empty
   until the reader picks.
5. Add `searchable` to long lists (branches, organisations, people,
   languages), with `filter-label` and `empty-label` from the app's
   translations, as every word the element shows comes from the app.
6. Branch, tag and other identifier lists: add `mono` and drop the `mono`
   class and `dir="ltr"` from the old select. Give options in another
   language their `lang` (and `dir` for right-to-left scripts).
7. Tests that used `selectOptions()` or set `select.value` and dispatched
   `change` set the element's `value` property instead, or drive it with
   the keyboard (focus, ArrowDown, Enter). Setting `value` from code sends
   no event, as on a select. Query it by its role `combobox` and its
   options by the role `option`.
