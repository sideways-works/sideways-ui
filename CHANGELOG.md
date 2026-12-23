# Changelog

## Unreleased

- New `piperun-terminal` (and `Terminal` in `./react`): a terminal
  screen on xterm.js 6 (with its fit and web-links addons), loaded with
  the first one shown. A log by itself (focus, keyboard scrolling, Tab
  moves on); with `live`, a console that sends what is typed as
  `piperun-terminal-data`, left with Escape then Tab, and on a touch
  screen a row of Esc, Tab, Ctrl and the arrows named by `labels`. Sends
  its size as `piperun-terminal-resize`. Left to right in any page;
  links open in a new tab (http and https only).
- New tokens for it: `--term-cursor`, `--term-selection` and the sixteen
  ANSI colours `--term-black` to `--term-bright-white`, on `--term`.
- An app with its own xterm.js terminal can use `Terminal` instead: its
  ref is the element (`write`), `onData` gets what is typed, `onResize`
  gets `{ cols, rows }`, and the app's own @xterm dependencies and
  `xterm.css` import can go.

## 0.28.0

- New `piperun-switch` (and `Switch` in `./react`): a switch for a
  setting that takes effect at once, named by its words, with a `hint`
  line, in its form as a checkbox (`name`, `value`, `checked`, `required`,
  reset), turned by a press, Space or Enter, mirrored in right to left.
- `piperun-field` takes `required` and `required-label`: the app's word
  (else a star) after the label, and `aria-required` on the control.
  `piperun-select` and `piperun-date-picker` pass an `aria-required` on
  them to their trigger. The field counts `piperun-switch` as a control.
- New `piperun-fieldset`: a group of fields in an ink rule with its
  `legend` set in the rule and a `hint` under it, a group for readers;
  `columns="2"` sets the fields two across where it is wide enough.
- `piperun-table` shows more on a phone's cards: `keys="all"` keeps every
  column on them (no More), header cells marked `key` name the keys when
  the attribute doesn't, and `card-columns="2"` sets the cells two across
  under their names (the first cell, `data-wide` cells, actions and More
  across the card).

- `piperun-nav-tabs` keeps the current tab in view after the first look:
  it watches each tab's size and the page's fonts, so tabs that take their
  final width late (a web font, an icon, a count) or a row that resizes
  bring the current tab back clear of the fades. Once the reader scrolls
  the row themselves it stays where they put it, until another tab
  becomes current. Its row already scrolled sideways only (overflow-y
  hidden, overscroll-behavior-x contain, since 0.15.0); a browser test now
  holds it to that. Apps that kept the current tab in view themselves (a
  hook on the row's shadow `nav`) can drop that.

- `piperun-select` sets each option's description (`data-description`)
  in the direction of its own words (`dir="auto"`), so a Hebrew
  description in an English list, or an English one in a Hebrew list,
  reads in order; it still lines up where the list starts. The notes on
  `piperun-app-shell`'s More rows (`data-note`) keep their words'
  direction the same way. The editor's suggestions already did.
- The optional peer dependency on `@sideways-works/prx` is
  `^0.3.0 || ^0.4.0 || ^0.5.0`, so an app on prx 0.5 installs without npm
  stopping on ERESOLVE. The adapter (`initPrx`, `initPrxFrame`,
  `piperun-plugin-frame`) is built and tested against prx's v0.5.1
  release. Nothing to change in apps.

## 0.27.0

- The phone menu's account is a disclosure when the app gives a profile:
  `piperun-menu-sheet` takes a `profile` slot and `account-label`, and
  `piperun-app-shell` a `menu-profile` slot and `account-label`
  (`menuProfile` and `labels.account` on `AppShell`). The profile (avatar,
  name, handle) is a button with a chevron and `aria-expanded`, named
  "<account-label>, <the profile's words>"; the account's entries open in
  place under it with a short ease (none under reduced motion) and close
  on a second press, on Escape from inside the account, and when the menu
  closes. Shut, the places follow straight after the profile. Without a
  profile (signed out) the account shows as before. The bar's account is
  unchanged.

## 0.26.0

- `piperun-app-shell` no longer shows the phone menu's New row when
  `menu-new` is empty: the row's own display rule beat `hidden`, so a
  toggle with no words stood in the menu. Apps that hid
  `[part=new-row]` themselves can drop that.
- `AppShell` takes `barIcons`: each entry's `icon` (or `mark`) before its
  label in the bar too, at 16 pixels. Off by default, so the bar looks as
  it did; icons mark the phone menu's rows either way.
- `piperun-menu-sheet` and `piperun-app-shell` take `account-first`
  (`accountFirst` on `AppShell`): the account opens the phone menu, above
  the places, closed by a rule, and comes first in the focus order.
- The phone menu's account no longer sits under an empty band and a
  second rule after the last row, nor at the bottom of the screen: it
  starts right under the last row's rule, and any room left is below it.
  After a primary action it keeps a rule above it. The sheet's slots no
  longer have a flex gap between them; the primary action has its own
  margin. New's choices, open, end in a rule as the rows do.

## 0.25.0

- `copyText` copies over plain http on an iPhone too: without the
  clipboard API (or when it refuses) it copies from a hidden text area
  selected as Safari accepts. `offerText(text, labels, opener)` shows text
  that can't be copied in a sheet, selected, for the reader to copy.
- `piperun-markdown`'s Copy button offers the code in that sheet when the
  browser can't copy it. New optional labels: `copyTitle`, `copyHint`,
  `close`.

## 0.24.0

- `piperun-editor`'s suggestions show a suggestion's `detail` as a muted
  note of its own after its `label`, instead of the label alone (or the
  detail where there was no label). The label is now set in the text's
  colour, and a long label wraps beside the value, the note kept at
  the row's end.

## 0.23.0

- `piperun-date-picker`: a date field in the house look, in place of
  `input type="date"`. A month's calendar under the field on a desktop
  and a sheet on a phone; `min` and `max`; the week starting on the
  language's first day; month and weekday names from `Intl` in the
  page's language and the host's words through `labels`; right to left;
  every key of the WAI-ARIA date picker dialog. A form control with
  `required`, range validity and reset, counted by `piperun-field`.
  `DatePicker` in `./react` wraps it. See "Date picker" in the README.

## 0.22.0

- `piperun-code-editor`: a source code editor (CodeMirror) with line
  numbers, the language's colours from the file name in `path`, undo,
  bracket matching, Tab to indent (Escape, then Tab, leaves it) and
  `wrap`. It is a form control like a textarea, counted by
  `piperun-field`, and `CodeEditor` in `./react` wraps it. CodeMirror
  loads with the first editor shown. See "Source code editor" in the
  README.
- Tokens: `--syn-key`, `--syn-string`, `--syn-number`, `--syn-literal`,
  `--syn-comment` and `--syn-ref`, code's colours in light and dark.

## 0.21.1

- In `piperun-editor`'s rich mode, a table's headers break only at
  spaces (in Chinese and Japanese too) and its cells only between words
  or after a slash, never inside a word ("Clien t" at a phone's width).
  A table wider than the editor scrolls sideways in its own box and
  never widens the editor or the page.

## 0.21.0

- A sheet (`piperun-dialog sheet`, `piperun-select`'s on a phone) drags
  down to close in iOS Safari too: the touches that drag it are held
  from the browser, which took them for a scroll of the sheet and
  cancelled the drag. It drags from its handle (now 44 pixels tall to
  press) and from its title band (the dialog's heading given first, the
  select's head), and a finger pulling its content down while it is at
  its top drags it, as native sheets do; controls, editors, content
  scrolled away from its top and sideways swipes keep their gestures.
  A flick down closes it as well as a drag past a quarter of its
  height; it then slides out before closing, or closes at once under
  reduced motion. A dialog with `no-close` doesn't drag.

## 0.20.1

- On a touch screen, `piperun-editor`'s toolbar floats above the keyboard
  in the top layer, so it keeps its place inside a `piperun-dialog`
  sheet, while the sheet is dragged, and in any box with a transform or
  that scrolls; before, a sheet's `translate` moved it off the screen.
  An app that kept a sheet holding an editor from moving (`translate:
  none` on its `dialog` part) can drop that rule, so the sheet follows
  the finger again.

## 0.20.0

- `piperun-markdown` links the references of a repository named in three
  parts or more, as groups give it (`acme/platform/dns#12`,
  `acme/platform/dns@1a2b3c4`), to that repository; it linked
  `platform/dns` before. In a document whose `context.repository` is
  nested, `#12` now links into that repository, not its group.
  `forgeOf` keeps a GitLab remote's groups.
- `piperun-editor` completes `owner/name#` with the numbers of the named
  repository, nested ones too, when the app gives a
  `repositoryReferences(repository, query, signal)` provider; without
  one, a named repository gets no list rather than the wrong numbers.
- In the editor's completion list a number or a key stays on one line,
  and the title beside it wraps.
- A `piperun-select` whose value is in another direction than the page
  (a path in a Hebrew page) and wraps in the closed select lines up at
  the select's start, as the rest of the page does; it lined up at the
  value's own start before.

## 0.19.0

- `piperun-tooltip` shows a control's name or a short note beside it:
  when a mouse rests on it where the screen can hover, at once on
  keyboard focus, and after a long press on a touch screen (which then
  isn't a tap). Escape hides it before anything around it closes. It is
  drawn above everything, placed inside the window and mirrored right to
  left. A control with no name takes the text as its name. See
  "Tooltips" in the README.
- `piperun-skeleton` holds the place of something still loading: lines
  of text at the text's own size, or a box. It shows only after 400 ms,
  says nothing to assistive technology and stands still for reduced
  motion. See "Skeletons" in the README.
- Apps that drew their own tooltips (an `::after` with `attr(data-tip)`)
  or skeletons can use these.

## 0.18.0

- A heading's permalink in `piperun-markdown` now follows the heading's
  words inside the text's box, where it was in the gutter before the
  heading (outside a card's edge on a phone). It shows on hover or
  keyboard focus; on a screen that can't hover it stays out of sight but
  keeps its place, so a link to the heading still lands on it. It goes
  to the left of the words in right-to-left text. Apps that moved it
  with their own stylesheet in the element's shadow root can drop it.
- `piperun-editor`'s toolbar fades its start as soon as arrow keys scroll
  it, in Safari too (WebKit tells of the scroll a frame later).

## 0.17.1

- `piperun-markdown` reads the page's colour and face tokens only when a
  document has a block to draw, and then once: it reads them again only
  after the theme changes or the element moves. A page of many comments
  no longer makes the browser work out its styles for each one, each
  time it renders. Nothing changes in apps.

## 0.17.0

- `piperun-editor`'s toolbar no longer widens the editor, or the page, to
  hold every button. On a narrow screen its formatting buttons scroll
  sideways on their own and fade out at an end with more past it, and
  the switch to the source stays whole at the end. Arrow keys along the
  buttons scroll them so the focused one stays clear of the fade.
  Apps that clipped or padded the editor to hide a cut toolbar can drop
  that.

## 0.16.0

- `piperun-file-icon` draws a `wrench` for the files that pin a tool's
  version: `.tool-versions`, `mise.toml` and `.mise.toml`, `.nvmrc`,
  `.node-version`, `.python-version`, `.ruby-version`, `.go-version`,
  `.java-version`, `.terraform-version`, `rust-toolchain` and
  `rust-toolchain.toml`. Until now they drew the plain file (or, for the
  TOML ones, TOML's logo).
- `.editorconfig`, `.prettierrc`, `.browserslistrc` and `.gitkeep` draw
  the code file icon in place of the plain file.
- New icon: `wrench`.
- Apps that drew these themselves, beside `piperun-file-icon`, can leave
  them to it.

## 0.15.0

- `piperun-app-shell`, the app's top bar and phone menu, for every app to
  share. The page gives every word, link, badge and control in slots:
  the brand, an optional switcher, the entries, a status, actions, New,
  the account, and the phone menu's rows, New choices, primary action and
  account. From its `breakpoint` (900 unless set) the bar shows the
  entries that fit and puts the rest under More from the end, keeping the
  current one; when even that doesn't fit it folds into the burger rather
  than squeeze, and unfolds when the window widens or its words shorten.
  Under More a plain click on an entry's row clicks the entry, so the
  app's router takes it. The phone menu has 48px rows with
  20px icons, the current one marked in the gutter, and New as a row
  that opens its choices as buttons, or as a list when the words don't
  fit. It sticks to the top (`sticky="wide"` only while unfolded, or
  `none`), keeps `--bar-h` on the page's root, keeps clear of the safe
  areas and mirrors right to left. See "App shell" in the README.
- `piperun-nav-tabs`, a row of tabs that are links to pages, which scrolls
  sideways with fading ends, keeps the current tab in view and, with
  `sticky`, sticks under the bar and keeps `--tabs-h` on the page's root.
- `AppShell` in `@sideways-works/sideways-ui/react` draws the shell from a
  list of entries, New's links and the parts, through the app's link
  component.
- `fitBar`, the rule the shell fits its entries by, is exported.
- `piperun-menu-toggle` and `piperun-menu-sheet` find each other inside
  a shadow root as well as in the page, so an element can hold both in
  its own shadow root. The sheet takes its first focus and moves Tab
  through what slots hand on to it, and through the shadow root its
  toggle is in.
- Nothing has to change in apps that keep their own top bar. An app
  moves to the shell by putting `piperun-app-shell` (or `AppShell`) in
  place of its header and phone menu: see "App shell" in the README. It
  keeps `--bar-h` on the root at the bar's height, and `piperun-nav-tabs` with
  `sticky` keeps `--tabs-h`.

## 0.14.2

- New icons: `heart` and `heart-filled` (reactions), `scale` (a
  licence), `move` (a folder with an arrow; it mirrors in right to left
  text), `folder-plus` and `repo-plus`, from Lucide.
- `piperun-file-icon` and `fileIcon` know Bazel: `BUILD`, `BUILD.bazel`,
  `WORKSPACE`, `MODULE.bazel`, `.bazelrc`, `.bazelversion` and files
  ending in `.bzl`, `.bazel` or `.star` draw the Bazel logo (from Simple
  Icons) in Starlark's colour, and `MODULE.bazel.lock` the lock. A file
  named `build` in lower case stays a plain file. `.dockerignore` draws
  the Docker logo and `.npmrc` the npm logo.
- `piperun-editor` sets each line in the direction of its own words:
  a Hebrew line in an English page runs right to left against the right
  edge, and an English line in a Hebrew page left to right. A line with
  no letters follows the page.
- `piperun-editor`'s completion list (@ people, # issues, / blocks) stays
  inside the editor's card in either direction and is never wider than
  it, so it fits a 390px phone. A long name wraps instead of running
  past the edge, and each name reads in its own direction.
- `piperun-editor` holds its toolbar's place while the toolbar floats
  above a phone's keyboard. The content below no longer moves up when
  the editor takes the focus and back down when it leaves, which made a
  tap on a button below the editor land 53px off.
- `initPrx` draws a prx markdown field (`input: "markdown"`, prx 0.4.1's
  `Markdown()`) as `piperun-editor` and a field of several lines
  (`"multiline"`) as a textarea. Both came out as one-line inputs. The
  form sends the editor's markdown with the other fields. `editorLabels`
  in its options gives the editor's words in the page's language.
- `piperun-field` names `piperun-editor` as it does its other controls,
  and its hint, its error and the invalid mark reach the editor's text.
- Every prop the JSX types offer can now be set by React 19, which sets a
  prop as a property when the element has one. `type`, `port` and `side`
  on `piperun-flow-handle`, `direction` on `piperun-flow`, and `form` on
  `piperun-search`, `piperun-select` and `piperun-editor` were getters
  alone, so React threw "has only a getter". `form` now takes the id of a
  form elsewhere in the page, as the attribute does, and still reads as
  the form. A test sets each typed prop through React.
- A prop taken away in React, which sets the property to `undefined`,
  takes its attribute away. Before, most elements wrote the attribute as
  the word "undefined" (an icon named "undefined", a status "undefined"),
  and a flag such as `disabled` that had been `false` came back on.
  `piperun-chart` threw on its next draw when `x` or `lines` went; it
  goes back to its default for each of its properties now.
- JSX takes `form` on `piperun-search`.
- Nothing has to change in apps. An app can now pass `form`, `type`,
  `side` and `direction` as JSX props where it set them through a ref,
  give `initPrx` its editor words in `editorLabels`, and drop any CSS or
  workaround it kept for the editor's toolbar shift or list width.

## 0.14.1

- A `piperun-button type="submit"` submits its form on Enter. Browsers
  submit a form on Enter only through a native submit button, so a form
  of two or more fields whose only submit was a `piperun-button` ignored
  Enter. Now Enter in one of the form's single line fields submits it
  through its first submit `piperun-button`, unless that one is disabled
  or busy. Enter in a textarea, a select or `piperun-editor`, the Enter
  that ends an IME composition, Enter with Control, Alt or Meta, and
  Enter a handler already cancelled don't submit. A form with a native
  submit button is left to the browser. It works in every document the
  element is in, a plugin's frame included, and with two copies of the
  package in one page.
- In a frame sandboxed without `allow-forms`, as `piperun-plugin-frame`
  makes, Chromium and Firefox drop a form's submission before its submit
  event, so a click on a submit `piperun-button` and Enter in
  `piperun-search` did nothing there. Both now check the form and send
  the submit event themselves when the browser didn't.
- The submit event's `submitter` stays null: `requestSubmit` takes only a
  native submit button.
- JSX takes `form` on `piperun-button`, the id of the form it submits or
  resets from outside it.
- Nothing to change in apps. A page that worked around it with a hidden
  native submit button can drop it.

## 0.14.0

### Flow canvas

- A new entry, `@sideways-works/sideways-ui/flow` (`dist/flow.js`, about
  51 kB gzip, and a 19 kB layout chunk that loads on the first layout).
  The main module doesn't change. Built on `@xyflow/system` for pan, zoom,
  drag and links, and on `@dagrejs/dagre` for layout.
- `piperun-flow`: a canvas of nodes the host draws (its children with
  `data-id`) and links given as JSON (`edges`). Pan, pinch and wheel zoom,
  fit, a start view, zoom controls, link labels, selection by click,
  Shift or Control click and Shift and a drag, dragging and moving by
  keys. Every edit is an event with a plain JSON detail
  (`piperun-flow-select`, `-move`, `-connect`, `-delete`, `-layout`,
  `-open`, `-viewport`, `-change`); `move` and `layout` can be cancelled.
  `refuse(link)` says why a link can't be made. Positions are logical, so
  a right-to-left page mirrors the flow. `top-inset` keeps room for a
  toolbar over the canvas; `fitView({ minZoom })`; `reveal(id, { zoom })`
  centres a node at a zoom. Pan and zoom don't animate for a reader who
  asks for reduced motion.
- `piperun-flow-handle`: a node's port. A press within 44 px of it on a
  touch screen (24 px with a mouse), at any zoom, starts a link; a press
  on a card is the card's.
- `piperun-flow-list`: the flow as a tree, for keyboards and screen
  readers. Every edit works from the keyboard, linking to a chosen input
  included.
- `piperun-flow-panel`: docked on a wide screen, a sheet from the bottom
  on a phone.
- Not yet: a minimap, node resizing, animated and coloured links,
  double-click zoom, badges in the list and re-placing an auto-placed node
  after its size changes. Each comes in a pull request of its own.

### For apps

1. Pin 0.14.0.
2. Load the canvas where it is drawn, before its first render, so React
   sets `edges` and `refuse` as properties:
   `await import("@sideways-works/sideways-ui/flow")` in a lazy route.
3. Draw each node as a child of `<piperun-flow>` with `data-id` and, once
   placed, `data-x` and `data-y`; put `<piperun-flow-handle>` elements in
   it for its ports. Write positions back from `piperun-flow-move` and
   `piperun-flow-layout`; apply `connect` and `delete` to your data.
4. Read node sizes from `piperun-flow-change` if your own layout needs
   them.
5. Pass `labels` in the reader's language to the canvas (the list uses
   them too): `flowLabels` lists every key with its English words.
6. Show `<piperun-flow-list>` beside the canvas: keyboard editing works
   through it.

## 0.13.1

- The optional peer dependency on `@sideways-works/prx` is
  `^0.3.0 || ^0.4.0`, so an app on prx 0.4 installs without npm looking
  for 0.3. `initPrx`, `initPrxFrame` and `piperun-plugin-frame` work the
  same with both; the tests and the build run against the tarball on
  prx's v0.4.0 release.
- Nothing to change in apps. An app that moves to prx 0.4 follows prx's
  own changelog (its `PageClient` takes a `transport`; why a page ended is
  in `state.ended?.code`).

## 0.13.0

### Markdown editor

- `piperun-editor`: a markdown editor that shows the written page as it is
  typed, with the markup back wherever the cursor is, and the markdown one
  switch away (Ctrl or Cmd and `/`). The reader's choice is kept per
  `mode-key` and sent as `modechange`. Headings, emphasis, links, images,
  lists, task lists (ticked with a click or Ctrl/Cmd+Enter), tables
  (edited cell by cell in a grid), code blocks with highlighting, quotes,
  alerts and footnotes. Math and diagrams are drawn by `piperun-markdown`
  once the cursor leaves the block.
- Lossless: the value is the markdown exactly as loaded until something is
  edited, line breaks included (CRLF, mixed, a byte order mark, no final
  newline). Every edit changes only the characters it needs. Tested on the
  353 READMEs of the package's dependencies and on issue and pull request
  texts.
- `@`, `#123` and `KEY-12` completion through the app's async `providers`;
  slash commands; keyboard shortcuts; undo that covers every change,
  table cells and uploads included.
- Pasted HTML becomes markdown through GitHub's allowlist, parsed as text
  and never put in the page. Pasted, dropped or picked files go through
  the app's `upload`.
- A form control like a textarea: `name`, `value`, `required`,
  `disabled`, `readonly`, reset, `input` and `change`. React:
  `MarkdownEditor` with `value` and `onChange(markdown)`.
- Phones: 16px text, the toolbar just above the keyboard, the browser's
  own selection handles. Each line takes its own direction.
- Built on CodeMirror 6, in a chunk of its own that loads with the first
  editor on a page (154 kB gzip). The main module grows by 5 kB gzip.
- Icons: bold, italic, strikethrough, heading, list-bullet, list-ordered,
  list-task, quote, code-block, image, table, math, undo, redo, source.

### For apps

1. Pin 0.13.0 (it includes 0.12.1).
2. Swap each markdown textarea (issue and pull request descriptions,
   comments, reviews, Pages, the wiki) for `<MarkdownEditor>` in React or
   `<piperun-editor>`. Keep the same `name`, and use `value` with
   `onChange(markdown)` in place of `e.target.value`.
3. Pass `labels` in the reader's language: `editorLabels` lists every key
   with its English words. Pass `markdownLabels`, `context` and `signer`
   as you do for `piperun-markdown`, so previews resolve the repository's
   images and links.
4. Pass `providers` for people (`@`), issues and pull requests (`#`) and
   item keys (`KEY-12`); each gets the typed query and an `AbortSignal`.
5. Pass `upload`, which stores a file and resolves to its `url`. Without
   it, files aren't taken and the image button is hidden.
6. Set `mode-key` to the reader's id so the rich/source choice is kept per
   reader, and save `onModeChange` in their settings if it should follow
   them between devices (then pass it back as `mode`).
7. Drop any app-side Write and Preview tabs for these fields: the editor
   is both.

## 0.12.1

- `MarkdownLabels`: the 14 words added in 0.12.0 (`source`, `diagram`,
  `chart`, `map`, `model`, `music`, `notDrawn`, `triangles`, `turn`,
  `contents`, `footnotes`, `backToReference`, `lines`, `line`) are
  optional again, so labels written for 0.11 still type-check. A word an
  app doesn't give is said in English. Nothing to change in apps.

## 0.12.0

### Markdown: drawn blocks

- Fenced `plantuml` (`puml`), `wavedrom`, `vega`, `vega-lite`, `nomnoml`,
  `abc`, `bpmn`, `geojson`, `topojson` and ASCII `stl` blocks are drawn,
  besides `mermaid`. Each kind's engine loads only when a block of it is on
  the page. WaveDrom, Vega and Nomnoml run in a module worker of their own
  whose network APIs throw, one block at a time, stopped after 15 seconds;
  PlantUML, Mermaid, ABC, BPMN, maps and models draw on the page. Each kind
  has a source size limit.
- Every drawing is sanitized SVG in a shadow root of its own: SVG only, no
  script, handlers, foreign HTML or animation, and no reference outside the
  drawing but inline raster images. Mermaid's output now goes through it.
- A drawing is named by its title and its kind and described by the words
  it shows, has a Source switch that shows its code, and takes its colours
  from the tokens; a change of theme draws it again. A block that doesn't
  draw stays as its code, with a line saying so.
- Maps draw their shapes on a plain ground and load no tiles, unless the
  app gives `tiles`, a URL template for its own tile server.
- `renderers` draws any other fence language with the app's function,
  whose SVG is sanitized and themed the same way. Graphviz (`dot`) and D2
  are drawn this way: both are EPL-2.0 (D2 through its ELK layout), which
  the package does not carry. Without a renderer they stay highlighted code.
- `csv` and `tsv` blocks are tables, first row as the head, number columns
  aligned at the end, with a Source switch.

### Markdown: text

- `[[Page]]`, `[[Page|words]]`, `[[Page#Heading]]` and `[[#Heading]]`
  are links: to `context.wiki` when set, else to `Page.md` beside the
  document. `[[toc]]` alone in a paragraph is a table of contents.
- `outline` lists the document's headings, for an app's own menu.
- `context.items` links item keys such as `API-91`.
- `snippets`: a permalink to lines of a file at a commit, alone in a
  paragraph, shows those lines with line numbers, as on GitHub.
- A code span that is only a colour gets a chip, as on GitHub.
- `breaks` turns every line break into a break, as in comments.
- New `labels`: `source`, `diagram`, `chart`, `map`, `model`, `music`,
  `notDrawn`, `triangles`, `turn`, `contents`, `footnotes`,
  `backToReference`, `lines`, `line`. The footnotes section and its back
  links were English only.

### For apps

- Translate the new labels into the app's languages.
- Allow `worker-src 'self'` in the page's CSP. The workers are files beside
  the module in dist/assets/, so an app that copies dist/ to serve it (as
  to plugin frames) copies them too.
- A drawn kind's source is no longer highlighted.
- `<piperun-markdown>` keeps its API (`source`, `context`, `signer`,
  `labels`, `inline`); everything above is additive. It is also the
  entry point for drawing a single block: give it the fence as `source`.

## 0.11.0

### Dialogs and sheets

- `piperun-dialog` has a close button by default: an X, 44px square, at
  the top end (the top left right to left), last in the focus order and
  named by `close-label` ("Close" unless set). `no-close` leaves it out,
  for a dialog that must be answered with its own buttons.
- A tap on the shade around the dialog closes it. It counts only when the
  press starts and ends on the shade outside the dialog's box, so a text
  selection dragged out of a field, or a tap on a select's own sheet inside,
  doesn't. `no-scrim-close` keeps the dialog open, for content that can't
  be shown again.
- `sheet` opens the dialog from the bottom of a touch screen, or of a
  screen narrower than `breakpoint` (768 unless set): full width, at most
  85% of the screen high, with a handle that closes it when dragged down
  past a quarter of its height and springs back short of that. On a touch
  screen a sheet opens on its heading, so the keyboard waits until the
  reader asks for it.
- The dialog keeps clear of the screen's safe areas: centred inside them,
  and as a sheet padded by the home indicator's inset and the side insets.
- The dialog opens on what is marked `autofocus`, else its first control,
  else its close button, in every browser. Firefox focused the dialog
  itself, as it doesn't look into the content a shadow root shows.
- `piperun-select`'s sheet has a close button beside its name (named by
  `close-label`) and a drag handle, and its shade closes it only for a tap
  that starts and ends there. The anchored list on a wide screen keeps
  closing on a press outside, Escape and Tab, as a select's does.

### Select

- When the option a select shows is replaced, as when a list is drawn
  again or a stand-in option for a value is taken away, it keeps showing
  that value if the new options have it. A value set from code that has no
  option now is held until one arrives, as before. It fell back to the
  first option.
- `value`, `selectedIndex` and `selectedOptions` read options changed in
  the same task at once.
- New options no longer move a select nobody has picked on: it keeps the
  option it shows, as a select does, unless `value` or `selected` names
  another.
- The React `Select` writes a controlled `value` to the select even when
  it shows it already, so the select holds it when its option goes away
  later.
- `tone` fills the trigger with a state's colour (`doing`, `done`,
  `pull-open`, `pull-merged`, `pull-closed`), hovered at 85% with 15% ink.

### Tabs

- The tab row scrolls sideways only, never up or down; with tabs wider
  than the row, an end with more tabs past it fades out, and the selected
  tab is scrolled clear of the fade by moving the row alone. The scrollbar
  is hidden.
- The row's line is drawn under the tabs (an inset shadow) rather than
  as a border the tabs overlap by 2px, and the selected tab's underline is
  in `--accent`.

### Colours that mean something

- New tokens, in light and dark: `--accent` (the logo's violet: 5.5:1 on
  the light page, `--grape` at 6.8:1 on the dark one), `--accent-on-bar`,
  `--state-doing`, `--state-done`, `--pull-open`, `--pull-merged`,
  `--pull-closed`, `--on-state` and `--state-edge`.
- The focus ring is `--accent` with the page's own ground as its halo,
  in both themes (it was ink with a cream halo).
- Every filled status look has a 2px ink edge on the light page, where
  the fills are under 3:1 against the ground; none on the dark page.
- New looks: `.st-todo`, `.st-doing`, `.st-done`, `.st-pull-open`,
  `.st-pull-draft`, `.st-pull-merged` and `.st-pull-closed`, and
  `piperun-status` statuses of the same names with their glyphs.
- `.label-chip`: a label as a 24% tint of its colour (`--label`), edged in
  it, with the text in ink.
- `piperun-file-icon` draws folders in `--accent`.

### QR codes

- New: `piperun-qr` draws a QR code of its `value`, dark on white with its
  quiet zone, named by `label`; `qrCode(text, { level, border })` returns
  the modules. The encoder draws the same codes as Project Nayuki's
  library.

### prx pages

- `initPrx({ closeLabel })` names the close button of every dialog it
  draws, in the page's language. Closing one by its X or its shade tells
  prx as Escape did.

### Fonts

- The bundled Noto Sans Hebrew no longer names a name record its subset
  dropped, which Firefox reported ("STAT: Invalid nameID 17") before
  discarding the table. Only that reference changed; the sizing is the
  same.

Migrating an app:

- The look changes where an app sets nothing: the focus ring is violet
  with a halo of the page's ground, the selected tab's underline violet,
  folders violet, filled status chips edged in ink on the light page, and
  every dialog has an X and closes on a tap on its shade. To keep the old
  look, set `--accent: var(--fg)`, `--ring: var(--fg)`, `--ring-halo:
  #fff4e2` and `--state-edge: transparent` after the tokens (`--ring`
  and `--ring-halo` again under `[data-theme="dark"]`, as they are set
  there), and `no-close` or `no-scrim-close` on dialogs.
- Dialogs now show an X: remove the app's own close button from each
  `piperun-dialog`, or set `no-close` where the dialog must be answered.
  Give `close-label` the app's word for Close in the reader's language, on
  every dialog and on every `piperun-select`.
- A tap on the shade now closes every dialog: remove the app's own shade
  handling, and set `no-scrim-close` where losing the content would hurt
  (a token shown once, a long form).
- Replace an app-made sheet (its handle, its `[data-sheet]` rules, its
  safe-area padding, and its focus on the heading) with `sheet`. Remove
  the padding that kept a heading clear of the app's X: a heading that is
  the dialog's first child keeps clear of the library's.
- Tests that expected a dialog's own element to hold the focus in Firefox
  will now find its first control.
- Remove workarounds that remounted a select (a changing `key`) to keep
  its value when its options changed.
- Remove the app's own `--accent`, `--accent-on-bar`, `--ring`,
  `--ring-halo`, `--state-*`, `--pull-*`, `--on-state` and `--state-edge`
  declarations, or keep them only where the app's values differ.
- Remove app rules that edge filled status chips in ink, that fill
  `piperun-status` for a pull request's state (use the `pull-*` statuses),
  that fill a select's trigger by state (use `tone`), that colour folders,
  and the app's label chip rules (use `.label-chip`).
- Rules that styled `piperun-tabs`'s `tablist` part's bottom border style
  an inset shadow now.
- An app drawing QR codes with its own encoder can use `piperun-qr`.
- An app drawing prx pages passes `closeLabel` to `initPrx`.

## 0.10.0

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

## 0.9.0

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
