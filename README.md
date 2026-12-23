# Sideways UI

Sideways Works' look as one npm package: the design tokens, a status
set, a dozen web components and the markdown renderer every markdown
surface uses. The components are plain custom elements, so
they work in any page and in a plugin's sandboxed frame; React apps get
typed JSX and a helper for writing their own elements.

The package is `@sideways-works/sideways-ui`. It used to be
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

The package is on GitHub Packages, whose npm registry wants a token for
every install. Point npm at it in the app's `.npmrc`, with the token taken
from the environment:

```ini
@sideways-works:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

That file holds no secret, only the variable, so commit it as it is. Then:

```sh
export NODE_AUTH_TOKEN=$(gh auth token)   # needs read:packages
npm install @sideways-works/sideways-ui@0.28.0 --save-exact
```

Locally your GitHub token needs `read:packages` (`gh auth refresh -h
github.com -s read:packages`). In CI the job passes a token that can read
packages. Docker builds take it as a BuildKit secret, never a build
argument:

```dockerfile
RUN --mount=type=secret,id=npm_token,env=NODE_AUTH_TOKEN npm ci
```

Each release also carries its package as a file on the tag's GitHub
release, which installs without a token:

```sh
npm install https://github.com/sideways-works/sideways-ui/releases/download/v0.28.0/sideways-works-sideways-ui-0.28.0.tgz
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
| `piperun-button` | a native button in the house look, with `variant`, `size="small"`, `pressed` and `busy` |
| `piperun-field` | a label, a hint, an error and a required mark around the caller's input |
| `piperun-fieldset` | a group of fields under its name, in an ink rule with the name set in it |
| `piperun-switch` | a switch for a setting that takes effect at once, in a form like a checkbox |
| `piperun-search` | a search and filter field with its label, a magnifier and a clear button |
| `piperun-select` | a select in the house look, in a form like a select, with a filter for long lists |
| `piperun-disclosure` | a native details and summary with a touch-sized row and the house chevron |
| `piperun-status` | a state as a colour, a glyph and a word |
| `piperun-table` | the caller's table, read as cards on a phone, its `keys` columns on every card, one or two across |
| `piperun-dialog` | a modal dialog with a close button, closed by a tap on its shade, and a sheet from the bottom on phones |
| `piperun-tabs` | tabs and their panels, in a row that scrolls sideways when it is too wide |
| `piperun-pager`, `piperun-empty`, `piperun-icon` | what their names say |
| `piperun-qr` | a QR code drawn in the page, dark on white |
| `piperun-tooltip` | a control's name or a short note beside it, on hover, keyboard focus or a long press |
| `piperun-skeleton` | lines or a box holding the place of something still loading |
| `piperun-file-icon` | a file tree entry's icon, in its language's colour |
| `piperun-app-shell` | the app's top bar and phone menu: the brand, the entries with More, a status, New and the account |
| `piperun-nav-tabs` | a row of tabs that are links to pages, sticking under the bar |
| `piperun-menu-sheet`, `piperun-menu-toggle` | the phone menu over the page, and the top bar's button that opens it |
| `piperun-chart`, `piperun-spark` | uPlot charts that read at a glance, and sparklines |
| `piperun-markdown` | markdown as GitHub renders it |
| `piperun-terminal` | a terminal screen: a program's log, or a live console with the keys a phone lacks |

Every word an element shows comes from the caller, as attributes or
content. The elements keep their `piperun-` names, their `Piperun*`
classes and their `piperun-*` events, since pages and plugins already use
them.

The module also exports the helpers that go with them: `look` and
`statuses` for the status set, `iconNames`, `iconAliases`, `flips`,
`fileIcon`, `copyText` and `offerText` (copy, else show the text
selected in a sheet), `qrCode` (a QR code's modules, to draw elsewhere),
`forgeOf` and `fetchSigner` for markdown, `fitBar` (how many of a bar's
entries fit, as the app shell fits them), and `tokens`, the names of every
custom property in the tokens.

### Dialog

```html
<piperun-dialog label="Add an SSH key" close-label="Close" sheet>
  <h2>Add an SSH key</h2>
  <piperun-field label="Title"><input name="title"></piperun-field>
  <piperun-button slot="actions" data-close>Cancel</piperun-button>
  <piperun-button slot="actions" variant="primary" data-close value="add">Add</piperun-button>
</piperun-dialog>
```

A modal dialog over the page. `open` or `show()` opens it. Escape,
`close()`, a button inside with `data-close`, its close button or a tap
on the shade around it close it, and it sends `piperun-close` with the
closing button's `value` (`""` for the others). It keeps its contents
while closed, so the focus goes back to what opened it.

| Attribute | What it does |
| --- | --- |
| `label` | the dialog's name |
| `close-label` | the close button's name, in the page's language ("Close" unless set) |
| `no-close` | leaves the close button out, and the sheet's handle with it, for a dialog that must be answered with its own buttons |
| `no-scrim-close` | a tap on the shade doesn't close it, for content that can't be shown again, such as a new token |
| `sheet` | on a touch screen, or a screen narrower than `breakpoint`, it opens from the bottom of the screen |
| `breakpoint` | the width in pixels below which a `sheet` dialog is a sheet (768 unless set) |
| `wide` | 48rem wide instead of 28rem |

The close button is an X, 44px square, at the top end of the dialog (the
top left right to left), and last in the focus order, after the content
and the actions. A heading that is the dialog's first child keeps clear
of it. A tap on the shade counts only when it starts and ends on the
shade, outside the dialog, so a text selection dragged out of a field, or
a tap on a select's own sheet inside, doesn't close it.

The dialog opens on what is marked `autofocus`, else on its first
control, else on its close button, in every browser. As a sheet it is
full width at the bottom, at most 85% of the screen high, with a handle
at its top: dragged down past a quarter of the sheet's height it closes
it, short of that the sheet springs back. On a touch screen a sheet opens
on its heading instead, so the keyboard doesn't cover the sheet before
the reader asks for it. The dialog and the sheet keep clear of the
screen's safe areas (an iPhone's notch, rounded corners and home
indicator). The parts `dialog`, `body`, `actions`, `close` and `handle`
style its pieces.

### Tabs

```html
<piperun-tabs label="Repository" selected="code">
  <button slot="tab" value="code" icon="code">Code</button>
  <button slot="tab" value="pulls" icon="pull-request">Pull requests</button>
  <section slot="panel" data-tab="code">…</section>
  <section slot="panel" data-tab="pulls">…</section>
</piperun-tabs>
```

The tabs and panels are the caller's; the element gives them their roles,
shows the selected panel, and moves with the arrow keys (mirrored right
to left), Home and End. A choice sends `piperun-select`, which a listener
may cancel to keep the tab. The selected tab is underlined in `--accent`.

The row never wraps and never scrolls up or down. Tabs wider than it
scroll sideways only, with no scrollbar: an end with more tabs past it
fades out, and the selected tab is scrolled clear of the fade by moving
the row alone, never the page.

### QR codes

```html
<piperun-qr label="Scan to add the account" level="M"></piperun-qr>
<script>document.querySelector("piperun-qr").value = otpauthURI;</script>
```

A QR code of its `value`, encoded and drawn in the page, so a secret in it
never goes to an image service. Dark modules on white with a quiet zone of
four modules, in both themes and in forced colours, since many phone
cameras can't read a code drawn light on dark. It is an image named by
`label`; `level` sets the error correction (`L`, `M`, `Q` or `H`, `M`
unless set), and its width is the element's (12rem unless set). Set
`value` as a property: the attribute works too, but leaves the value in
the page's markup. `qrCode(text, { level, border })` returns the modules
(`data[y][x]`, true when dark) to draw a code some other way.

### Buttons in forms

```html
<form>
  <input name="title">
  <input name="labels">
  <piperun-button type="submit" variant="primary">Save</piperun-button>
</form>
```

`type="submit"` submits the button's form (the one around it, or the one
its `form` attribute names), and `type="reset"` resets it. Enter in one
of the form's single line fields submits it as a native default button
would, which browsers don't do for a custom element: the form's first
submit `piperun-button` sends it, unless it is disabled or busy. Enter in
a textarea, a select or an editor, Enter that ends an IME composition,
Enter with Control, Alt or Meta, and Enter a handler already cancelled
are left alone. A form with a native submit button is left to the
browser. The submit event's `submitter` is null: browsers take only a
native button there. In a frame sandboxed without `allow-forms`, as a
plugin's frame is, where Chromium and Firefox drop the submission before
its submit event, the button (and `piperun-search`) checks the form and
sends the event itself.

### Busy buttons

```html
<piperun-button variant="primary" busy busy-label="Saving">Save</piperun-button>
```

Set `busy` on a button while the work it started runs, and take it off
when the work is done.

| Attribute | What it does |
| --- | --- |
| `busy` | busy when present with no value, `""` or `"true"`; not busy when absent or `"false"` |
| `busy-label` | said once by screen readers as busy starts, such as "Saving" |

The `busy` and `busyLabel` properties do the same from code. React 19
writes `busy={true}` as `busy=""`, which counts as busy, and sets the
property once the element is defined.

While busy:

- The inner button has `aria-busy="true"` and `aria-disabled="true"`. It
  isn't disabled, so it keeps the focus and stays in the tab order.
- Clicks, Enter and Space do nothing. A click doesn't reach the page's
  listeners, and a submit or reset button leaves its form alone.
- A small spinner in `currentColor` takes the icon's place, or goes before
  the label when there is no icon. The label stays and the button keeps
  its width. Under `prefers-reduced-motion` the spinner stands still. The
  part `spinner` styles it.
- `busy-label` goes into a polite live region in the element's shadow
  root, outside the button, so it never becomes part of the button's name.
  It is cleared when busy ends, so the next start is announced again.

`disabled` still wins over `busy`: a button that is both is natively
disabled and leaves the tab order, but still shows the spinner. Set
`busy` rather than `aria-busy` on the element: `aria-busy` on the host
says nothing about the button inside it, and React 19 writes
`aria-busy={true}` as `aria-busy=""`, which reads as not busy.

### Search

```html
<form>
  <piperun-search name="q" label="Filter files" clear-label="Clear the filter"
    placeholder="Name or path"></piperun-search>
</form>
```

| Attribute | What it does |
| --- | --- |
| `label` | the field's name, shown above it |
| `label-hidden` | keeps the label for screen readers only |
| `clear-label` | the clear button's name; without it the button is for pointers only, and Escape clears from the keyboard |
| `placeholder`, `autocomplete`, `disabled` | as on an input |
| `name` | the name the value goes into its form under |
| `value` | the starting value, which a form reset returns to |

The `value` property is what the field holds now. The field sends `input`
on each change and `change` when a value is committed, from the element
itself, as an input does. It takes part in its form, and Enter submits the
form. The clear button shows only while there is text, and it is 44px
square. Escape clears a field that holds text and is otherwise left to the
page, so a dialog around it still closes. Clearing sends `input` and
`change` and keeps the focus in the field. `clear()` does the same from
code. On a touch screen the text is at least 16px, so phones don't zoom
into the field.

### Select

```html
<label for="branch">Branch</label>
<piperun-select id="branch" name="branch" searchable mono
  filter-label="Filter branches" empty-label="No branch matches">
  <option value="main" data-icon="branch" data-description="Default">main</option>
  <optgroup label="Tags">
    <option value="v1.2.0" data-icon="tag">v1.2.0</option>
    <option value="v1.1.0" disabled>v1.1.0</option>
  </optgroup>
</piperun-select>
```

Use it wherever a page would use `select`: it takes the same `option` and
`optgroup` children, and only draws them its own way. On an option,
`data-icon` puts an icon from the set below before the label and
`data-description` a second, smaller line under it. `disabled` options
and groups show but can't be picked. An option's `lang` and `dir` go with
its words, so a Hebrew or Japanese name gets its own faces and direction.

| Attribute | What it does |
| --- | --- |
| `name`, `disabled`, `required` | as on a select |
| `value` | the starting value, which a form reset returns to; without it, the option marked `selected`, else the first that can be picked |
| `placeholder` | shown while nothing is picked; with it, nothing is picked until the reader does, so `required` holds the form back |
| `searchable` | a filter field over the list, for long lists such as branches, people or languages |
| `filter-label`, `filter-placeholder` | the filter's name (the select's own unless set) and its placeholder |
| `empty-label` | what the list says when the filter matches nothing |
| `required-message` | the message for a required select left empty; the browser's own unless set |
| `look` | `field` (the default, as an input), `button` (as `piperun-button`) or `quiet` (no box until hovered, for bars and menus) |
| `mono` | sets the labels in the code face, for branches, tags and ids |
| `breakpoint` | below this width in pixels (768 unless set) the list opens as a sheet |
| `close-label` | the name of the sheet's close button, in the page's language ("Close" unless set) |
| `tone` | fills the trigger with a state's colour: `doing`, `done`, `pull-open`, `pull-merged` or `pull-closed`, for a control that changes that state |

It is named as a select is: by a `label` whose `for` names its `id`, a
`label` around it, `aria-label`, `aria-labelledby`, or a `piperun-field`
around it, which also gives it its hint, its error and `aria-invalid`.
The properties `value`, `selectedIndex`, `options` and `selectedOptions`
work as on a select. Setting `value` from code sends nothing; a value whose
option isn't there yet is kept until it arrives, so a list that loads later
still opens on it. When the option it shows is replaced, by a list drawn
again or a stand-in option taken away, it keeps showing that value if the
new options have it, and a value set from code waits for it otherwise. `showPicker()` and `close()` open and close the list.

It takes part in its form under `name`: the form sends its value, `required`
and `setCustomValidity()` hold the form back with the browser's message,
`checkValidity()`, `reportValidity()`, `validity` and `validationMessage`
work as on a select, a reset returns it to its start, and a disabled
`fieldset` disables it. When the reader picks another option it sends
`input` and then `change`, from the element, as a select does.

It is the WAI-ARIA select-only combobox. The focus stays on the trigger,
and the option under the keyboard is announced through
`aria-activedescendant`.

| Key | Closed | Open |
| --- | --- | --- |
| Down, Up, Enter, Space | opens on the selected option | Down and Up move by one; Enter and Space pick |
| Home, End | open on the first or last option | move to the first or last |
| PageDown, PageUp | | move by ten |
| Letters | open on the first option they start | move to the next option they start; the same letter again goes on |
| Alt+Up | | picks |
| Escape | is left to the page | closes without a change |
| Tab | moves on | picks, closes and moves on |

Disabled options are passed over. With `searchable`, the focus goes to the
filter as the list opens: typing filters by label and description, the
arrows and the page keys move, Enter picks and Escape goes back to the
trigger, while Home, End and Space stay in the text.

On a fine pointer the list opens under the trigger in the top layer, so no
`overflow` around it cuts it off. It opens above where there is more room
there, keeps inside the viewport and moves with the page. Its start edge
meets the trigger's, right to left too. On a touch screen, or a screen
narrower than `breakpoint`, the list is a sheet from the bottom of the
screen, as the menu sheet is, with a handle and the select's name at the
top, a close button beside the name, rows 56px high and the text at least
16px, so phones don't zoom. The page holds still while it is open. A tap
on the shade that starts and ends there, the close button, a drag down on
the handle past a quarter of the sheet's height, or Escape closes it. Opening moves nothing on
the page. Long labels wrap. In forced colours the option under the
keyboard takes the system's highlight, and under `prefers-reduced-motion`
the list appears without motion.

The parts `trigger`, `value`, `popup`, `panel`, `head`, `close`, `handle`,
`filter`, `listbox`, `option`, `group-label` and `empty` style its pieces.

### Date picker

```html
<label for="due">Due date</label>
<piperun-date-picker id="due" name="due" min="2026-01-01" placeholder="No due date"></piperun-date-picker>
```

Use it wherever a page would use `input type="date"`: browsers draw that
one their own way, and it never matches the house look. Its value is the
date as `YYYY-MM-DD`, or empty, as a date input's is; anything else set as
`value` makes it empty. The trigger shows the date in the page's language
(`dateStyle: "medium"`), and opens a month's calendar.

| Attribute | What it does |
| --- | --- |
| `name`, `disabled`, `required` | as on a date input |
| `value` | the starting date, which a form reset returns to |
| `min`, `max` | the first and last dates that can be picked (`YYYY-MM-DD`); the days outside show but can't be picked or reached with the keys |
| `placeholder` | shown while there is no date |
| `first-day` | the day weeks start on, `0` (Sunday) to `6` (Saturday); the language's own unless set |
| `required-message` | the message for a required picker left empty; the browser's own unless set (or `labels.required`) |
| `breakpoint` | below this width in pixels (768 unless set) the calendar opens as a sheet |

The language is the closest `lang` around the picker, else the
document's. Month and weekday names, the digits and the order of the
words come from the browser's `Intl` in that language, and the week
starts on that language's first day (Sunday in English, Hebrew, Japanese,
Korean and Portuguese; Monday in German, Spanish, French, Italian, Polish,
Russian and Chinese; a region in the tag, or `-u-fw-`, decides where it
is given). When the document's `lang` changes, the date is shown again in
the new language. The calendar is always Gregorian.

The few words the browser can't supply come from the host, in the page's
language, through the `labels` property (English for anything not
given):

```js
picker.labels = {
  choose: "Datum auswählen",       // the calendar's name when the picker has none
  previous: "Vorheriger Monat",
  next: "Nächster Monat",
  today: "Heute",
  clear: "Leeren",
  close: "Schließen",               // the sheet's close button
  required: "Bitte ein Datum wählen.",
  tooEarly: "Frühestens {date}.",   // {date} is min, in the page's language
  tooLate: "Spätestens {date}.",
};
```

`required`, `tooEarly` and `tooLate` left empty use the browser's own
message. `datePickerLabels` holds the English defaults.

The properties `value`, `valueAsDate` (midnight UTC, as on a date input),
`min`, `max`, `open` and `labels` work as their names say;
`showPicker()` and `close()` open and close the calendar. It takes part
in its form under `name`: the form sends its value, `required`, `min`,
`max` and `setCustomValidity()` hold the form back (`valueMissing`,
`rangeUnderflow`, `rangeOverflow`, `customError`), a reset returns it to
its `value` attribute, and a disabled `fieldset` disables it. When the
reader picks or clears a date it sends `input` and then `change`. It is
named as a select is: a `label`, `aria-label`, `aria-labelledby` or a
`piperun-field` around it, which also gives it its hint, its error and
`aria-invalid`.

It is the WAI-ARIA date picker dialog. The trigger is a combobox that
opens a dialog; its days are a grid, and the focus moves onto the picked
day, or today (kept within `min` and `max`) when there is none. Today is
outlined and the picked day filled.

| Key | Where | What it does |
| --- | --- | --- |
| Enter, Space, Down, Up | trigger | opens the calendar |
| Left, Right | days | a day back or on (mirrored right to left) |
| Up, Down | days | a week back or on |
| Home, End | days | the first or last day of the week |
| PageUp, PageDown | days | a month back or on |
| Shift+PageUp, Shift+PageDown | days | a year back or on |
| Enter, Space | days | picks the day and closes |
| Escape | calendar | closes without a change, the focus back on the trigger |
| Tab | calendar | goes round the month buttons, the day, Today and Clear (and the close button in a sheet) |

Today picks today; Clear empties the value and is there only when the
picker has a value and isn't `required`. On a fine pointer the calendar
opens under the trigger in the top layer (above where there is more room
there), its start edge on the trigger's, and keeps inside the viewport.
On a touch screen, or a screen narrower than `breakpoint`, it is a sheet
from the bottom, as the select's is: a handle and the picker's name at
the top, a close button, days 44px high with the digits at least 16px.
A tap on the shade, the close button, a drag down from the handle or
Escape closes it. In forced colours the picked day takes the system's
highlight, and the days outside the range are `GrayText`.

The parts `trigger`, `value`, `popup`, `panel`, `head`, `close`, `handle`,
`body`, `nav`, `previous`, `next`, `month`, `grid`, `day`, `foot`, `today`
and `clear` style its pieces.

### Switches

```html
<piperun-switch name="native" checked hint="Runs on the host itself">Run natively</piperun-switch>
```

A switch for a setting that takes effect as it changes; a choice sent
with a form stays a checkbox. The words inside name it, and `hint` adds a
muted line under them that describes it. It takes part in its form as a
checkbox does: `value` (`"on"` unless set) goes under `name` while it is
on, `required` holds the form back while it is off, and a reset returns
it to where the `checked` attribute started it. The `checked` property is
where it is now; `toggle(force?)` turns it from code. A press, Space or
Enter turns it and sends `input` then `change`; code sends nothing. The
track sits at the start, its knob at the start while off and at the end,
on a filled track, while on, mirrored in right to left; disabled ones
turn muted and keep their place, and forced colours draw it in the
system's colours. In a `piperun-field` it takes the field's label as its
name.

### Required fields and groups

```html
<piperun-fieldset legend="Where it runs" hint="Every node reaches the service here.">
  <piperun-field label="Host" required required-label="(required)"><input name="host" required></piperun-field>
  <piperun-field label="Port"><input name="port" inputmode="numeric"></piperun-field>
</piperun-fieldset>
```

`required` on `piperun-field` marks it as one to fill in: the app's word
(`required-label`, such as "(required)" in the page's language, else a
star) after the label, and `aria-required` on its control, which
`piperun-select`, `piperun-date-picker` and `piperun-switch` pass on to
their own control. It doesn't make the control required: give the control
`required` too, for the form to hold it back.

`piperun-fieldset` is a group of fields under its name: an ink rule
around them, the `legend` set in the rule, and `hint` under it. Readers
hear a group named by the legend and described by the hint. `columns="2"`
puts the fields two across where the group is at least 40rem wide. The
fields stay the caller's, in the caller's form; the group doesn't disable
them (for that, put them in a `fieldset disabled` of the caller's own
with `display: contents`).

### Tables on a phone

```html
<piperun-table keys="all" card-columns="2" more="More" less="Less">
  <table>…</table>
</piperun-table>
```

Below 640 pixels each row is a card, each cell under its column's name.
`keys` names the columns every card shows (`"1 3"`), or `all`; without
it, the header cells marked `key` are the keys, else the first three. The
rest fold behind each card's More. `card-columns="2"` sets a card's
cells two across, so a card shows more columns in the same height: its
first cell, a cell marked `data-wide`, a cell without a column name
(actions) and More take the whole width.

### Tooltips

```html
<piperun-tooltip text="New group">
  <a href="/new/group"><piperun-icon name="folder-plus"></piperun-icon></a>
</piperun-tooltip>
```

`piperun-tooltip` shows its `text` beside the control it holds, its
first child. The tip shows when a mouse rests on the control for `delay`
milliseconds (400 unless set), only where the screen can hover; at once
when the control takes the focus by keyboard; and after a finger presses
it for half a second, a press that then isn't a tap. It goes when the
pointer or the focus leaves, on Escape (which then closes nothing around
it, such as a dialog), a moment after the finger lifts, or once the
control scrolls out of the window. The tip is drawn above everything, so
no box clips it: under the control from its start edge, over it where
there is more room there, inside the window, and mirrored right to left.

The tip itself is hidden from assistive technology. A control with no
name of its own (no `aria-label`, `aria-labelledby` or words, or for the
package's controls a `label`) takes the text as its name; one whose name
says something else takes it as its `aria-description`. So give an
icon-only control its name through the tooltip or its own label, not
both in different words. `show()` and `hide()` work from code, and
`shown` says whether the tip is showing. The tooltip lays nothing out
itself (`display: contents`), so it can wrap a control in a row or grid.

### Skeletons

```html
<section aria-busy="true">
  <p class="visually-hidden">Loading the issues</p>
  <piperun-skeleton lines="3"></piperun-skeleton>
  <piperun-skeleton shape="block" style="--skeleton-height: 8rem"></piperun-skeleton>
</section>
```

`piperun-skeleton` holds the place of something still loading: `lines`
lines of text (1 unless set, the last one shorter) at the text's own
size and line height, or with `shape="block"` one box as tall as
`--skeleton-height` (4rem unless set; any width and height from the page
work too). It shows only once the wait has lasted `delay` milliseconds
(400 unless set), so a quick answer never flashes, and keeps its room
meanwhile. A light passes over it, right to left in right-to-left pages,
and stands still for a reader who asks for reduced motion; in forced
colours it is drawn in the system's grey. It says nothing to assistive
technology: mark the region `aria-busy` and say it is loading in the
page's own words.

### Disclosure

```html
<piperun-disclosure open>
  <span slot="summary">Build settings</span>
  <p>The content, shown while open.</p>
</piperun-disclosure>
```

It is a native `details` and `summary`, so Enter and Space, screen
readers and find in page work as they always do. The summary row is at
least 44px high. Its marker is the house chevron in every browser, with no
native marker, and it points down while open and mirrors right to left.
`open` follows the state both ways: set it to open or close, and read it
to see what the reader chose. Each change sends `toggle`, a `ToggleEvent`
with `oldState` and `newState`, which doesn't bubble, as on `details`. The
parts `summary` and `body` style the row and the content.

### App shell

```html
<piperun-app-shell label="Main" menu-label="Menu" more-label="More" close-label="Close"
    new-label="New" new-menu-label="Create new" account-label="Account menu" breakpoint="900">
  <a slot="brand" href="/" aria-label="piperun, home">…logo and wordmark…</a>
  <button slot="switcher">mara-k/platform</button>

  <a slot="nav" href="/" aria-current="page">Pipelines</a>
  <a slot="nav" href="/queue" data-label="Queue" data-note="3 waiting">Queue <span class="count">3</span></a>
  <a slot="nav" href="/nodes">Nodes</a>
  <a slot="more" href="/x/grafana"><img src="…" alt="">Grafana</a>

  <a slot="status" href="/nodes"><piperun-status status="passed">4/4</piperun-status></a>
  <button slot="actions" aria-label="Help">?</button>
  <a slot="new" href="/new"><piperun-icon name="repo" size="18"></piperun-icon>New repository</a>
  <div slot="account">…the account's own menu…</div>

  <a slot="menu" href="/" aria-current="page"><piperun-icon name="pipeline" size="20"></piperun-icon>Pipelines</a>
  <a slot="menu" href="/queue"><piperun-icon name="clock" size="20"></piperun-icon>Queue <span>3 waiting</span></a>
  <a slot="menu-new" href="/new" aria-label="New repository"><piperun-icon name="repo" size="20"></piperun-icon>Repository</a>
  <div slot="menu-profile"><img src="/avatar/mara" alt=""><b>mara</b> Mara K</div>
  <div slot="menu-account">…the account's links, the theme, the language, Sign out…</div>
</piperun-app-shell>
<main id="main">…</main>
```

The app's top bar, sticky at the top of the page, and its phone menu.
Every word, link, badge and control is the page's, in slots; the shell
lays them out and draws its own few controls (More, New, the burger, the
X that closes a menu) with the words its attributes give. Put it first in
the page, before the main content.

| Slot | What goes in it | Where it shows |
| --- | --- | --- |
| `brand` | the logo's link | the bar's start |
| `switcher` | what finds and switches the place shown, such as a repository (optional) | beside the brand; on a phone it takes the bar's free room |
| `nav` | the entries, one element each, usually links; the current one has `aria-current="page"` | the bar, from the breakpoint up |
| `more` | entries that always sit under More, such as pages added at runtime | under More, after the entries that didn't fit |
| `status` | a status, such as a crew pill and a queue chip (optional) | after the nav, and beside the burger on a phone |
| `actions` | search, help (optional) | before New, from the breakpoint up |
| `new` | New's links (optional; without them there is no New) | New's menu in the bar |
| `account` | the account's menu, or Sign in | the bar's end, from the breakpoint up |
| `menu` | the phone menu's rows: links or buttons, and `data-heading` elements over a group | the phone menu |
| `menu-new` | New's links as the phone menu shows them, an icon and a short word, `aria-label` the full name (optional; without them there is no New row) | under the New row |
| `menu-primary` | one primary action, such as Sign in | below the rows |
| `menu-profile` | who is signed in: avatar, name, handle, with nothing to press in it (optional; leave it out signed out) | the phone menu's account button |
| `menu-account` | the account's links, the tenant and its switch, the theme and the language, Sign out | the bottom of the phone menu, under `menu-profile` when there is one |

A light-DOM element sits in one slot only, so what shows both in the bar
and in the phone menu (the entries, New, the account) is given twice, once
for each. The React wrapper does that from one list.

From `breakpoint` pixels wide (900 unless set) the bar shows the entries
that fit, in order, and puts the rest under More from the end. The
current entry always keeps its place, and its room is kept for it until
it comes. When even the current entry and More don't fit (a long
account name, a narrow window), the bar folds into the burger until the
window is wide enough again, or what the bar holds changes (shorter words
in another language, an entry fewer) and it fits; it is never squeezed. An entry that
doesn't fit stays where the page put it, lifted out of the row unseen, and
More shows a row for it, named by its `data-label` (else its text) and its
`data-note`. A plain click on that row clicks the entry itself, so the
app's router takes it; a click with a modifier or the middle button opens
the link as links do. The shell measures again when the window, an
entry's words or a badge change, and when fonts load. `fitBar` is the
rule it fits by.

Under the breakpoint, or while folded, the bar keeps the brand, the
switcher and the status, and the burger opens the menu over the page
below the bar (`piperun-menu-sheet`, with its focus and keys): the `menu`
rows, 48px high with their icons at 20px and the current one marked by a
bar in the gutter before it, so nothing in its row moves; then New as a
quiet row that opens its choices under it, as one row of buttons when
every word fits its button and as a list when one doesn't; then
`menu-primary`; then `menu-account`. With the
`account-first` attribute `menu-account` opens the menu instead, above the
rows, and takes the first focus. Following a link in it closes it. With
a `menu-profile` the account is a disclosure: the profile is a button
with a chevron, named by `account-label` and the profile's words
("Account menu, mara Mara K"), and `menu-account` opens in place under
it. See `piperun-menu-sheet` below.

More and New in the bar are menus under their buttons, headed by their
name and an X. They open with a click, or ArrowDown and ArrowUp on the
button at their first or last item; the arrows, Home and End move between
the items; the X or Escape closes them and gives the focus back to the
button; a link followed in them, or a press or the focus outside, closes
them.

The shell gives the slotted entries, rows and choices their box (display,
size, padding, borders), with `!important`: a page's own rules win over a
shadow root's for slotted elements otherwise, a reset such as
`* { padding: 0 }` among them. Leave the box to it and style what is
inside the entry. A badge in an entry reads `var(--shell-fg)` and
`var(--shell-bg)`, which are the bar's colours in the bar and the menu's
under More and in the phone menu, so the same badge reads on both.

| Attribute | |
| --- | --- |
| `label` | names the bar's navigation |
| `menu-label` | names the burger and the phone menu |
| `more-label`, `close-label` | More's word, and the X's name |
| `new-label`, `new-menu-label` | New's word, and its menu's name ("Create new"), which follows the word for a screen reader |
| `account-first` | the phone menu opens on the account, above the places |
| `account-label` | names the phone menu's profile button ("Account menu"), before the profile's words |
| `breakpoint` | the width in pixels from which the bar shows its entries; 900 unless set |
| `sticky` | `always` (the default), `wide` (only while the bar is unfolded) or `none` |
| `open` | the phone menu is open; `show()` and `close()` too, and `close()` closes More and New as well |

`collapsed` is set while the bar is folded (read it as the `collapsed`
property too), and `piperun-collapse` tells the page when that changes,
with `{ collapsed }` as its detail, after the task that changed it. Each
opening and closing of the phone menu sends `toggle`, a `ToggleEvent`.

The shell keeps `--bar-h` on the page's root at the bar's height while it
sticks, and at 0 while it doesn't, so a page can keep what it scrolls to
clear of it (`scroll-padding-top`) and stick rows under it. The bar keeps
clear of an iPhone's notch and rounded corners (`env(safe-area-inset-*)`,
with `viewport-fit=cover` in the page's viewport), and mirrors right to
left: the entries run from the right, More's menu hangs from its button's
right edge, and the current row's mark sits on the right.

### Link tabs

```html
<piperun-nav-tabs label="Repository" sticky>
  <a href="/o/r" aria-current="page"><piperun-icon name="code" size="16"></piperun-icon>Code</a>
  <a href="/o/r/pulls">Pull requests <span class="count">3</span></a>
</piperun-nav-tabs>
```

A row of tabs that are links to pages, in `piperun-tabs`' look, for a
place's own pages under its header; the page marks the current one with
`aria-current="page"`. The row never wraps and never scrolls up or down:
tabs wider than it scroll sideways, an end with more tabs past it fades
out, and the current tab is kept clear of the fade by moving the row
alone, never the page. It stays in view as the tabs take their final
widths (a late font, an icon, a count) and as the row resizes, until the
reader scrolls the row; a new current tab is followed again. `sticky` keeps it under the app shell's bar as the
page scrolls (at `top: var(--bar-h)`) and keeps `--tabs-h` on the page's
root at its height, so `calc(var(--bar-h) + var(--tabs-h))` is where the
page's own sticky parts start.

### Menu sheet

```html
<header>
  <piperun-menu-toggle for="menu" label="Menu"></piperun-menu-toggle>
</header>
<piperun-menu-sheet id="menu" label="Menu">
  <a slot="places" href="/"><piperun-icon name="home" size="24"></piperun-icon>Home</a>
  <a slot="places" href="/repositories"><piperun-icon name="repo" size="24"></piperun-icon>Repositories</a>
  <piperun-button slot="primary" variant="primary" icon="plus">New repository</piperun-button>
  <div slot="account">…</div>
</piperun-menu-sheet>
```

The menu for narrow screens. `piperun-menu-toggle` is the burger in the top
bar, a cross while its sheet is open. It is the button itself, with
`aria-expanded` and `aria-controls` naming the sheet that its `for`
attribute names, and `label` gives its accessible name. The sheet covers
the viewport below the toggle's `header` (or from `top`, in pixels). It
holds the `places` slot, rows 56px high, then the `primary` action, then
`account`: right under the last row's rule, with no rule of its own,
or under a rule after the primary action; any room left is below it. `account-first` puts `account` above the places, closed
by a rule, and first in the focus order. It keeps clear of the safe-area insets and mirrors
right to left.

With something in its `profile` slot (who is signed in: an avatar, the
name and the handle, with nothing in it to press, since it renders inside
a button), the account is a disclosure. The profile is a button in the
sheet (part `account-toggle`) with a chevron at its end and
`aria-expanded`; its accessible name is `account-label`, a comma, then the
profile's words, so mark an avatar's initials `aria-hidden`. Shut, the
`account` slot is hidden and inert, and with `account-first` the places
follow straight after the profile's rule. A press opens the account's
entries in place under it (part `account-items`), pushing what follows
down, in 180 ms (at once under reduced motion); where the account ends
the menu, the menu scrolls to show it. A second press closes it; so does
Escape while the focus is on the profile or in its entries (the focus goes
back to the profile; Escape again closes the menu), and closing the menu,
which opens again with the account shut. `accountOpen` says whether it is
open. Without a profile (signed out) the account shows as it is, with no
button.

When the sheet opens, the focus goes to the first thing in it, in the
order of the slots. The sheet waits for content the app renders as it
opens: a frame, or longer while the slots are still filling, for half a
second at most. Where the reader has already moved the focus inside, it
stays. While the sheet is open, Tab moves between its toggle and what is
inside it, in the same order, and the page doesn't scroll. Escape or the
toggle closes it and puts the focus back on the toggle. Following a link
inside it closes it too.
It opens with a short fade and slide, with no motion under
`prefers-reduced-motion`. `open`, `show()` and `close()` work from code.
Each change sends `toggle`, a `ToggleEvent`, as the disclosure does. From
`breakpoint` pixels wide (768 unless set, on the sheet or the toggle), the
toggle hides and the sheet stays closed, so the page's wide navigation
takes over.

### Icons and file icons

```html
<piperun-icon name="branch" size="16"></piperun-icon>
<piperun-icon name="bell" size="20" label="Notifications"></piperun-icon>
```

`<piperun-icon>` draws one icon from the set below. It is decorative
(hidden from screen readers) unless it has a `label`, which makes it an
image with that name. `size` in pixels (16, 20 or 24) wins over the
`--icon-size` custom property, which wins over the default of 14px. The
icons that point along the line (`chevron`, `sign-in`, `sign-out`,
`reply`, `external-link`, `rollout`, `move`) and `panel-left`, whose panel sits at
the start of the line, mirror in right to left text. Every icon draws in
`currentColor`.

The status and file glyphs are the house set, drawn on a 16px grid. The
rest come from Lucide, with strokes as heavy as the house glyphs' and
square ends, so the two read as one family. A name keeps its meaning when
its drawing changes. An alias draws the same as its name, and
`iconAliases` maps each alias to its name. `iconNames` lists every name
and alias.

| Group | Names (aliases in brackets) |
| --- | --- |
| Status | `pass` (`success`), `fail`, `run`, `wait`, `lost`, `err` (`error`), `warn` (`warning`), `ask` (`approval`), `open`, `pause`, `skip`, `stop`, `busy`, `info` |
| Places | `home`, `repo`, `repo-plus`, `code`, `pull-request`, `pull-request-draft`, `pull-request-merged`, `pull-request-closed`, `issue-open`, `issue-closed`, `project`, `board`, `roadmap`, `cycle`, `milestone`, `inbox`, `bell`, `discover`, `gist`, `workspace`, `agent` |
| Git | `branch`, `tag`, `commit`, `compare`, `history`, `blame`, `merge`, `fork`, `clone` |
| People and access | `people`, `team`, `user`, `org`, `tenant`, `key`, `token`, `secret`, `shield`, `lock`, `unlock`, `sign-in`, `sign-out`, `settings`, `sliders` |
| Actions | `star`, `star-filled`, `heart`, `heart-filled`, `eye`, `plus`, `edit`, `trash`, `copy`, `download`, `upload`, `external-link`, `link`, `refresh`, `filter`, `sort`, `menu`, `panel-left`, `more`, `more-vertical`, `check`, `x`, `search`, `clear`, `chevron`, `comment`, `review`, `approve`, `request-changes`, `reply`, `resolve`, `pin`, `archive`, `folder-plus`, `move`, `wrap` |
| Work | `play`, `worker` (`node`), `pipeline`, `build`, `wrench`, `job`, `step`, `trigger`, `schedule` (`cron`), `queue`, `plan`, `retry`, `rerun`, `cancel`, `drain`, `release` (`upgrade`), `rollout`, `rocket`, `webhook` |
| Isolation and data | `sandbox`, `cache`, `bucket` (`store`), `artifact`, `package`, `service`, `plugin`, `extension`, `database` |
| Operations | `terminal`, `server`, `cpu`, `chart`, `metrics`, `logs`, `trace` (`timeline`), `test-report`, `flaky`, `budget` (`disk`), `graph` (`designer`), `network` (`forward`) |
| Reference and preferences | `book`, `calendar`, `clock`, `globe`, `languages`, `sun`, `moon`, `monitor`, `help`, `scale` |
| Files | `folder`, `folder-open`, `file`, `file-code`, `file-text`, `file-image`, `file-pdf`, `file-archive`, `file-lock`, `file-license`, `symlink`, `submodule` |

`<piperun-status status="busy">` is amber with the `busy` hourglass, for
a worker that is taken; `.st-busy` is its class for pages.

`piperun-button` and the tabs take an icon too. `<piperun-button
icon="plus">New</piperun-button>` puts it before the label. With no label
it is a square icon button, and its `label` attribute, which it then needs,
is its accessible name: `<piperun-button icon="settings"
label="Settings"></piperun-button>`. In `piperun-tabs`, a tab's `icon`
attribute (or `data-icon`, where JSX types a plain button) puts the icon
before the tab's text. A tab with only an icon carries its own
`aria-label`.

`<piperun-file-icon name="cmd/main.go">` picks the icon for a file tree's
entry from its name or path. It tries the whole file name first
(`Dockerfile`, `Makefile`, `go.mod`, `package.json`, `README`, `LICENSE`,
`.gitignore`, `.dockerignore`, `.npmrc`, Bazel's `BUILD`, `WORKSPACE`,
`MODULE.bazel` and `.bazelrc`, lock files such as `package-lock.json`),
then the extension (`.bzl`, `.bazel` and `.star` are Starlark, with the
Bazel logo),
and otherwise draws the plain file. Files that pin a tool's version
(`.tool-versions`, `mise.toml`, `.nvmrc`, `.node-version`,
`.python-version`, `.ruby-version`, `.go-version`, `.java-version`,
`.terraform-version`, `rust-toolchain` and `rust-toolchain.toml`) get the
`wrench`, and a tool's settings (`.editorconfig`, `.prettierrc`,
`.browserslistrc`, `.gitkeep`) the code file icon. `type="dir"` draws a folder (open with
`open`), and `type="symlink"` or `type="submodule"` draw those. `size`
defaults to 16. Languages and tools get their logos, and images, PDFs,
archives and locks get house icons. Each is drawn in its language's colour
from GitHub linguist, moved towards the ink where it would stand less than
3:1 off `--panel`, for light and dark alike (through `light-dark()`, so
the colour follows the page's `color-scheme`). The logos load as a chunk of
their own with the first one shown. `fileIcon(name, type, open)` returns
the same choice, the glyph and the linguist language, for apps that draw
their own.

### Language colours

```ts
import { languageColors } from "@sideways-works/sideways-ui/languages";

languageColors["TypeScript"]; // "#3178c6"
```

`languageColors` has every language GitHub linguist gives a colour, by its
linguist name, for drawing a repository's language bar as GitHub does. It
is an entry of its own and stays out of the elements' module.

### Markdown

`<piperun-markdown>` is the one markdown renderer, for every surface that
shows markdown. It renders GitHub flavoured markdown with GitHub's own
sanitizing allowlist, alerts, emoji, heading anchors, footnotes, math and
highlighted code. `context` places a repository's document so its relative
links and images resolve, and a `signer` sends outside images through the
app's image proxy. The grammars, KaTeX and every drawing engine load only
when a document needs them.

Fenced blocks of these languages are drawn rather than shown as code:

| Fence | Drawn by | Where |
|---|---|---|
| `mermaid` | Mermaid (strict, dagre layout) | page |
| `plantuml`, `puml` | PlantUML's own JavaScript build; no Java, no server | worker |
| `wavedrom` | WaveDrom (WaveJSON read as data) | worker |
| `vega`, `vega-lite` | Vega and Vega-Lite (expressions interpreted, no outside data) | worker |
| `nomnoml` | Nomnoml | worker |
| `abc` | abcjs | page |
| `bpmn` | the package, from the file's diagram interchange | page |
| `geojson`, `topojson` | the package: shapes over no tiles, or the app's `tiles` | page |
| `stl` (ASCII) | the package, with WebGL; drag or arrow keys turn it | page |
| `csv`, `tsv` | a table, rendered with the document | |
| `dot`, `graphviz`, `d2`, any other | the app's `renderers` | the app's choice |

Every drawing is sanitized SVG in a shadow root of its own: no script,
handlers, foreign HTML or animation, and nothing that loads from outside
(only `#` references and inline PNG, JPEG, GIF or WebP). The engines that
need no page run in a module worker whose network APIs throw, one block at
a time, stopped after 15 seconds; each kind has a size limit (64 KiB for
most diagrams, 256 KiB for charts, 1 MiB for BPMN and maps, 2 MiB for STL).
A drawing is named by its own title and its kind (`labels.diagram`, such
as "{kind} diagram") and described by the words it shows; a Source switch
shows its code. Colours come from the tokens where the element is, and a
change of theme draws again. A block that doesn't draw stays as its code,
with a line saying so (`labels.notDrawn`).

Graphviz and D2 are not part of the package: Graphviz is EPL-2.0, and D2's
engine includes ELK, also EPL-2.0, which the package does not carry (as
with Mermaid's ELK layout). An app that carries them gives a renderer; its
SVG is sanitized and themed like the package's own drawings:

```ts
import { instance } from "@viz-js/viz";

const viz = instance();
markdown.renderers = {
  graphviz: async (source, { theme }) =>
    (await viz).renderString(source, {
      format: "svg",
      graphAttributes: { bgcolor: "transparent", fontcolor: theme.fg, color: theme.fg },
      nodeAttributes: { fontcolor: theme.fg, color: theme.fg },
      edgeAttributes: { fontcolor: theme.fg, color: theme.fg },
    }),
};
```

`renderers` keys are fence languages or kinds (`graphviz` covers `dot` and
`gv`), and a renderer may return `{ svg, title }`. The same hook draws a
kind on the app's server, or one a plugin adds.

Beyond GitHub's syntax:

- `[[Page]]`, `[[Page|words]]` and `[[Page#Heading]]` link to
  `context.wiki` (`Page-Name`), or to `Page.md` beside the document.
- `[[toc]]` alone in a paragraph is a table of contents of the headings
  below the title; `outline` lists every heading for the app's own menu.
- `context.items = { keys: ["API"], url: "/p/items/{key}-{number}" }`
  links `API-91`.
- A permalink to lines of a file at a commit, alone in a paragraph, shows
  those lines when the app gives `snippets`, a function that reads them.
- A code span that is only a colour (`#0969da`, `rgb()`, `hsl()`) gets a
  chip, as on GitHub.
- `breaks` makes every line break a break, as in comments.

The words the renderer writes (`Source`, the drawing names, footnotes,
table of contents, snippet headings) are in `labels`, with English
defaults. A code block's Copy button copies through the clipboard API,
else (over plain http, where an iPhone has no clipboard API) from a
hidden text area; when the browser refuses both, a sheet shows the code
selected for the reader to copy, headed by `labels.copyTitle` and
`labels.copyHint`, closed by `labels.close`. A page's CSP needs `worker-src 'self'`, and `'wasm-unsafe-eval'`
in `script-src` for highlighting (as before).

An app that builds the package from its sources, through the `source`
export condition, adds the renderer's Vite plugins to its own config:

```ts
import { markdownBuild } from "@sideways-works/sideways-ui/markdown.vite";

export default defineConfig({ plugins: [...markdownBuild()] });
```

An app that imports the built module needs nothing more.

### Markdown editor

```html
<label for="body">Description</label>
<piperun-editor id="body" name="body" required mode-key="user-42"
  placeholder="Type / for blocks, @ for people, # for issues"></piperun-editor>
```

`piperun-editor` writes markdown the way it reads: headings, emphasis,
links, images, lists, task lists, tables, code blocks, quotes, alerts and
footnotes show as they will on the page, and the markup comes back
wherever the cursor is. Math and diagrams are drawn by `piperun-markdown`
once the cursor leaves the block. The markdown itself is one switch away
(the button at the end of the toolbar, or Ctrl or Cmd and `/`).

The value is the markdown exactly as it was loaded until something is
edited: line breaks, spacing, list markers and escapes stay as written.
An edit changes only the characters it needs. Ticking a task changes one
character, and typing in a table cell changes that cell's text, not the
table's padding. A value set from code changes only the part that
differs, so the cursor and the undo history stay.

| Attribute | What it does |
| --- | --- |
| `name`, `disabled`, `readonly`, `required`, `placeholder` | as on a textarea |
| `value` | the starting value, which a form reset returns to |
| `label` | the text box's name, when no `label` element, `aria-label` or `aria-labelledby` names it |
| `mode` | `rich` (the written page) or `source` (the markdown); without it, the reader's last choice |
| `mode-key` | the key the last choice is kept under in the browser, such as the reader's id |
| `required-message` | the message for a required editor left empty; the browser's own unless set |

| Property | What it is |
| --- | --- |
| `value`, `defaultValue`, `mode` | as the attributes |
| `labels` | the words it shows and says, in the reader's language (`editorLabels` has the English ones and every key) |
| `providers` | `{ mentions, references, keys, repositoryReferences }`: async lookups for `@`, `#` and `KEY-12` completion, each `(query, signal) => Promise<{ value, label?, detail? }[]>`: the list shows `value`, then `label` (a name, a title), then `detail` muted after it (a role, a state); `repositoryReferences(repository, query, signal)` answers `owner/name#` (nested names too) |
| `upload` | `(file) => Promise<{ url, name? }>`: takes a pasted, dropped or picked file; without it, files aren't taken and the image button is hidden |
| `context`, `signer`, `markdownLabels` | passed to the `piperun-markdown` that draws math, diagrams and images |
| `run(command)`, `toggleMode()` | carry out a toolbar command (`"bold"`, `"table"`, …) or switch modes |

It sends `input` on every change, `change` when the focus leaves after one
(or at once, for a change made without the focus, such as a ticked task),
and `modechange` (`detail.mode`) when the reader switches, so the app can
keep the choice with the reader's settings. It takes part in its form
under `name` as a textarea does: `required`, `setCustomValidity()`,
`checkValidity()`, `reportValidity()` and reset all work.

Typing `/` at the start of a line or after a space lists blocks to insert.
Shortcuts (Ctrl on Windows and Linux, Cmd on a Mac): B bold, I italic, E
code, Shift+X strikethrough, K link, Alt+1 to 3 headings, Alt+0 paragraph,
Shift+7, 8 and 9 numbered, bulleted and task lists, Shift+. quote, Alt+C
code block, Enter ticks the task on the cursor's line, Z and Shift+Z undo
and redo. Enter continues a list or a quote and ends it on an empty item.
Tab indents a list item or code and otherwise moves on. Escape, then Tab,
always leaves the editor. Alt+F10 moves to the toolbar, the arrow keys
move along it, and Escape goes back to the text. In a table, Tab and
Shift+Tab move between cells (Tab past the last adds a row), Enter moves
down, and the arrow keys or Escape leave it. A format turned on or off is
said aloud.

Pasted HTML becomes markdown. It is parsed as text and never put in the
page, cut down to GitHub's allowlist, then written as markdown: scripts,
styles, frames, event handlers and `javascript:` links never reach the
text. Shift paste or a paste into code stays plain text. An address
pasted over selected words makes them a link. The editor never runs what
the text holds: HTML shows as its source, and every drawing goes through
the renderer's sanitiser.

On a phone the text is at least 16px, so the page doesn't zoom, and the
toolbar sits just above the keyboard while the editor has the focus,
with its place kept in the card so nothing below moves. Selection is the
browser's own, with its handles. Each line takes the direction of its own
words, so Hebrew and English lines sit side by side, each against its own
edge. The completion lists stay inside the editor's card.

The editor itself (CodeMirror 6) is a chunk of its own that loads with
the first editor on the page. Until it arrives, or if it can't load, the
element is a plain textarea that keeps working.
### Terminal

```html
<piperun-terminal id="log" label="Build log"></piperun-terminal>
<piperun-terminal id="console" label="Console" live></piperun-terminal>
```

`piperun-terminal` is a terminal screen (xterm.js), dark in both themes,
drawn in the `--term-*` tokens: the ground, the words, the cursor, the
selection and the sixteen ANSI colours, each of them but black at least
4.5:1 on the ground (and a colour a program picks is lifted to that
contrast). `write(data)` and `writeln(text)` put a program's output on
it, escape sequences included; `clear()` and `reset()` start it afresh.
Text stays left to right in a right-to-left page. `--terminal-height`
sets its box (`min(70vh, 30rem)`); its size in columns and rows goes out
as `piperun-terminal-resize` (`{ cols, rows }`) as the box changes, and
`cols` and `rows` read it. `scrollback` (5000 lines), `font-size` (13) and
`screen-reader` (xterm.js's mode that reads the output out) are
attributes. Links in the output open in a new tab, http and https only.

By itself it is a log: it takes the focus, scrolls with the arrows, the
page keys, Home and End, and Tab moves on. `live` makes it a console:
what is typed goes out as `piperun-terminal-data` (`{ data }`), for the
app to send to the other end, and Escape, then Tab, leaves it. On a touch
screen a console has a row of the keys a phone's keyboard lacks: Esc,
Tab, Ctrl (held for the next key typed) and the arrows, which keep the
focus and the keyboard in the terminal. Their names come from `labels`
(`keys`, `escape`, `tab`, `control`, `up`, `down`, `left`, `right`;
English `terminalLabels` unless given). The page doesn't zoom in when a
phone's keyboard opens, and the terminal comes back into view above it.

xterm.js loads with the first terminal shown (a lazy chunk of about
350 kB); what is written before then, or while the terminal is hidden,
waits for it. In React, `Terminal` takes `onData(data)` and
`onResize({ cols, rows })`, and its ref is the element:

```tsx
import { Terminal } from "@sideways-works/sideways-ui/react";

const term = useRef<PiperunTerminal>(null);
socket.onmessage = (m) => term.current?.write(new Uint8Array(m.data));
<Terminal ref={term} label={t("console")} live labels={keyWords} onData={(d) => socket.send(d)} onResize={resize} />;
```

### Source code editor

`piperun-code-editor` edits a file's text: line numbers, the colours of
the language its `path`'s file name says (CodeMirror's language data,
loaded per language), undo, bracket matching and Tab to indent; Escape,
then Tab, leaves it. Code stays left to right in a right-to-left page and
scrolls sideways in its own box unless `wrap` is set.

```html
<label for="code">cmd/server/main.go</label>
<piperun-code-editor id="code" name="content" path="cmd/server/main.go" required></piperun-code-editor>
```

It takes part in forms like a textarea (`name`, `value` as the starting
value that reset returns to, `required`, `required-message`, `disabled`,
`readonly`, `form`) and sends `input` on every edit and `change` when the
focus leaves after one. `piperun-field` counts it as its control. The
colours are the `--syn-*` tokens; `--code-editor-min-height` (20rem) and
`--code-editor-max-height` size it. In React, `CodeEditor` from `./react`
is a controlled form control:

```tsx
<CodeEditor path={path} label={name} value={text} onChange={setText} wrap={wrap} />
```

### Flow canvas

`@sideways-works/sideways-ui/flow` is a canvas of nodes and the links
between them, for editors such as a pipeline or workflow designer. It is
an entry of its own (`dist/flow.js`, about 51 kB gzip, and a 19 kB layout
chunk that loads on first layout), so a page that doesn't draw one loads
none of it. It needs only the stylesheet's tokens. Load it before the
first render of the elements, so React sets `edges` and `refuse` as
properties rather than attributes; a lazy route or component that awaits
the import does it:

```ts
await import("@sideways-works/sideways-ui/flow");
```

The host draws the nodes; the canvas owns the view, the selection and the
positions while they change, and asks the host for every edit with an
event whose detail is plain JSON.

```html
<piperun-flow id="flow" label="Release pipeline">
  <article data-id="build" data-x="260" data-y="120" data-label="build"
           data-description="job · 4 steps" class="card">
    <h3>build</h3>
    <piperun-flow-handle type="target"></piperun-flow-handle>
    <piperun-flow-handle type="source"></piperun-flow-handle>
  </article>
</piperun-flow>
<piperun-flow-list for="flow"></piperun-flow-list>
<piperun-flow-panel label="build" close-label="Close">…</piperun-flow-panel>
```

| Element | What it is |
| --- | --- |
| `piperun-flow` | the canvas: pan, zoom, pinch, fit, a start view, zoom controls, links with labels, selection (click, Shift or Control click, Shift and a drag for a box), dragging and keyboard moves |
| `piperun-flow-handle` | a port inside a node: `type` (`source`, the default, or `target`), `port` (its id; none for the node's plain port), `side` (`start`, `end`, `top`, `bottom`), `label`, `disabled`. A press near it on the canvas starts a link: it answers in a square 44 px across on a touch screen (24 px with a mouse) at any zoom, reaching out from its node, the nearest port winning. A press on a card is always the card's, so even a 40 px node keeps its middle to drag |
| `piperun-flow-list` | the flow as a tree for keyboards and screen readers, sharing the selection: `for` names the canvas, or set the `flow` property (kept when the list moves in the page) |
| `piperun-flow-panel` | a panel for what is selected: docked where the host puts it on a wide screen, a modal sheet from the bottom on a touch screen or below `breakpoint` (768) |

**Nodes** are the canvas's children with `data-id`. `data-x` and `data-y`
place one (logical: x counts from the inline start, so a right-to-left
page mirrors the flow); a node without them is placed by the layout and
the canvas sends `piperun-flow-layout` with where. `data-label` names it
(else `aria-label`, else its text), `data-description` describes it in
the list, and `data-draggable`, `data-selectable`, `data-deletable` or
`data-connectable` set to `"false"` turn those off. The canvas positions
each node with inline `position`, `left`, `top` and `translate`, marks the
selected ones with `data-selected` and the dragged ones with
`data-dragging`; give the cards their own width. A press on a field,
`.nodrag` or `[data-nodrag]` never drags. A child with `slot="overlay"`
sits over the canvas, unmoved by pan and zoom.

**Links** are the `edges` property: `{ id, source, target, sourcePort?,
targetPort?, label?, look?: "solid" | "dashed", selectable?, deletable? }`.

**Properties and methods**: `edges`, `nodes` (read only, `FlowNode[]`),
`selection` (`{ nodes, edges }`; setting it sends nothing), `labels` (the
words, English unless given), `refuse` (a function from a link to why it
can't be made, or nothing; the canvas refuses the drop and shows the
reason), `viewport`; `select()`, `moveBy(ids, dx, dy)`, `connect(link)`,
`deleteSelection()`, `open(id)`, `layout({ all })` (dagre; `all` places
every node anew, else only the unplaced ones, around the placed ones so
nothing that was placed moves), `fitView({ nodes, padding, minZoom,
maxZoom })`, `zoomIn()`, `zoomOut()`, `zoomTo(z)`, `setViewport(v)`,
`startView()` and `reveal(id, { zoom })` (pans a node into view; given a
zoom, centres it at that zoom). Pan and zoom animate for 200 ms, and not
at all when the reader asks for reduced motion, whatever `duration` says.

**Attributes**: `label`, `direction` (`row`, the default, or `column`),
`wheel` (`pan`, the default; `zoom`; or `page`, where the wheel scrolls
the page and Control or Command with it zooms; a pinch always zooms),
`min-zoom` (0.2), `max-zoom` (2), `readonly`, `no-controls`, `no-grid`,
`start-key` (a new value shows the next flow from its start view),
`top-inset` (pixels at the top that the start view, `fitView` and
`reveal` keep clear, for a toolbar the host lays over the canvas).

**Events**, all `piperun-flow-*`, bubbling and composed:

| Event | Detail | When |
| --- | --- | --- |
| `select` | `{ nodes, edges }` | the reader changed the selection |
| `move` | `{ nodes: [{ id, x, y }] }` | nodes were dragged or moved by keys; cancel it to put them back |
| `connect` | `{ source, target, sourcePort, targetPort }` | a link was drawn; the host adds it to `edges` |
| `delete` | `{ nodes, edges }` | Delete was pressed; the host removes them |
| `layout` | `{ nodes: [{ id, x, y }], all }` | the layout placed nodes; cancel a tidy to put them back |
| `open` | `{ id }` | a double click or Enter on a node |
| `viewport` | `{ x, y, zoom }` | a pan or zoom ended |
| `change` | `{ nodes: [{ id, width, height }] }` | the canvas drew again: nodes, their sizes, links, words or a selection set from code may have changed. The sizes are unscaled by the zoom; a host that lays nodes out itself reads them here |

The canvas keeps a node where the reader put it until the host writes a
new `data-x` or `data-y`, so a host that stores positions writes them back
from `move` and `layout`, and one that doesn't still works.

**Keyboard**: on the focused canvas the arrow keys move the selected nodes
(Shift for bigger steps) or pan, `+`, `-` and `0` zoom, Control+A selects
all, Delete asks to delete, Enter opens, Escape clears. In the list the
arrow keys move and select, Control and the arrows move without
selecting, Space adds or removes, Right and Left open and close a node's
links, Alt and the arrows move the selected nodes, L starts a link (move
to the target and press Enter, or Escape; a node with several inputs
lists them, and Enter on one ends the link there), Delete asks to delete
and Enter opens. Keyboard editing works through the list, so a page with a
canvas shows the list too.

**Words**: hand `labels` to the canvas in the page's language; the list
uses the canvas's unless given its own. `canvas`, `canvasHelp`,
`controls`, `zoomIn`, `zoomOut`, `fit` (the Fit button's word and name),
`fitLabel` (its title), `fitSelection`, `zoomReset` (`{zoom}`; starts
with the zoom the button shows), `moved` (`{name}`, `{x}`, `{y}`),
`movedMany` (`{count}`), `close`, `list`, `listHelp`, `linkTo`
(`{target}`), `linkPort` (`{port}`), `linkInput` (`{port}`), `linking`
(`{name}`), `linkChoose` (`{name}`), `linked` (`{source}`, `{target}`),
`linkStopped`, `empty`. The panel's X is named by
`close-label`.

`layout()` is also exported for use without a canvas.

**Planned**, each in a pull request of its own:

- a minimap that pans and zooms the canvas;
- resizing a node, with its width and height in the API and the move
  events, and no 20rem cap on a resized node;
- animated links, and a colour for each link;
- double-click to zoom, as an option;
- a badge in the list's rows;
- placing an auto-placed node again when its size changes after it was
  placed (fonts or images loading).

### React

`@sideways-works/sideways-ui/react` types every element for JSX, with its
properties and its events as `on<event-name>`, which React 19 attaches as
listeners:

```tsx
import "@sideways-works/sideways-ui";
import type {} from "@sideways-works/sideways-ui/react";

<piperun-pager page={2} pages={9} onpiperun-page={(e) => go(e.detail.page)} />;
```

`Select` is `piperun-select` as a React form control, to put in place of
`select`. It takes the same children, `value` (controlled: it shows
`value` whatever the reader picks, until `onChange` changes it) or
`defaultValue`, and `onChange` and `onInput` with the select as the
event's `target`, so `e.target.value` is the new value:

```tsx
import { Select } from "@sideways-works/sideways-ui/react";

<Select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>
  {languages.map((l) => <option key={l} value={l} lang={l}>{names[l]}</option>)}
</Select>;
```

`Switch` is `piperun-switch` as a React form control: its words as
children, `checked` (controlled, as `Select`'s `value`) or
`defaultChecked`, and `onChange` and `onInput` with the switch as the
event's `target`, so `e.target.checked` is where it is now.

`DatePicker` is `piperun-date-picker` as a React form control, in place
of `input type="date"`. It takes `value` (`YYYY-MM-DD` or `""`;
controlled, as `Select`'s) or `defaultValue`, `min`, `max`, `labels`, and
`onChange` and `onInput` with the picker as the event's `target`:

```tsx
import { DatePicker } from "@sideways-works/sideways-ui/react";

<DatePicker aria-label={t("Due date")} value={due} min={today}
  labels={dateWords} onChange={(e) => setDue(e.target.value)} />;
```

`MarkdownEditor` is `piperun-editor` as a React form control, in place of
a textarea for markdown. It takes `value` (controlled: an app value that
differs changes only what differs) or `defaultValue`, `onChange` with the
markdown after every edit, `onModeChange`, and `providers`, `upload`,
`labels`, `context`, `signer` and `markdownLabels`:

```tsx
import { MarkdownEditor } from "@sideways-works/sideways-ui/react";

<MarkdownEditor name="body" label={t("Description")} value={body} onChange={setBody}
  labels={editorWords} providers={lookups} upload={uploadFile} mode-key={user.id} />;
```

`AppShell` is `piperun-app-shell` from data. It renders each entry into
the bar and into the phone menu, New into the bar's menu and the phone
menu's row, and each part into its slot, through the app's own link
component, which must pass `slot`, `aria-current` and the `data-*` props
on to its anchor:

```tsx
import { AppShell, type ShellLink } from "@sideways-works/sideways-ui/react";
import { Link as RouterLink } from "react-router";

// A router's plain link: the shell marks the current entry itself.
const Link: ShellLink = ({ href, ...rest }) => <RouterLink to={href} {...rest} />;

<AppShell
  Link={Link}
  labels={{ nav: t("nav.main"), menu: t("nav.menu"), more: t("nav.more"), close: t("close") }}
  breakpoint={1280}
  here={pathname}
  current={currentId}
  brand={<Link href="/" aria-label={t("home")}><Logo />piperun</Link>}
  entries={[
    { id: "pipelines", label: t("nav.pipelines"), href: "/", icon: "pipeline" },
    { id: "queue", label: t("nav.queue"), href: "/queue", icon: "clock",
      badge: <Count n={waiting} />, note: t("nav.waiting", { count: waiting }) },
    ...extensionPages.map((p) => ({ id: p.to, label: p.title, href: p.to, mark: <PageLogo page={p} />, more: true })),
  ]}
  status={<CrewPill />}
  account={<Account />}
  menuProfile={<><Avatar who={me} aria-hidden="true" /><b>{me.name}</b> {me.handle}</>}
  menuAccount={<AccountItems />}
  onCollapse={setFolded}
/>;
```

An entry's `icon` (or its `mark`, such as a page's logo) marks it in the
phone menu, at 20 pixels. The bar shows the entries' words alone unless
`barIcons` is set: then it draws each entry's icon (or mark) before its
label, at 16 pixels, and an entry with neither keeps no room for one.
Rows under More for entries that didn't fit stay words alone. `badge`
follows its label in the bar, and `note`, the badge in
words, stands in for it under More and in the phone menu. `more: true`
keeps an entry under More, and in a group of its own under the More
heading in the phone menu; `where: "menu"` shows an entry only in the
phone menu (Home, Search) and `where: "bar"` only in the bar. `create`
(`{ label, menuLabel, links }`, each link with its `short` word and
`icon` for the phone menu) adds New. `switcher`, `status`, `actions`,
`account`, `menuPrimary`, `menuProfile` and `menuAccount` are rendered
into their slots as they are; `accountFirst` puts the account at the top
of the phone menu. Given `menuProfile`, the profile is the button that
opens `menuAccount` in place under it, named by `labels.account` and the
profile's words; leave it out signed out, and `menuAccount` shows as it
is. A change of `here` closes the menus, as on the browser's
Back; `onCollapse` and `onToggle` hear the bar fold and the menu open.

It also has what a plugin needs to write its own elements in React:
`defineReactElement(name, Component, options)` renders a component into a
custom element (in a shadow root unless `shadow: false`), `usePiperun()`
returns the host the element was handed (its `fetch`, `navigate`, `lang`
and `day`, empty when sandboxed), `useLang()` the page's language,
`HostLink` a link that moves the page through the host, and `useShows`
tells the host whether the element has anything to show.

Events a native element has too are listened to in lower case, so React
attaches them to the element itself: `oninput` and `onchange` on
`piperun-search`, `piperun-select` and `piperun-editor`, and `ontoggle` on `piperun-disclosure` and `piperun-menu-sheet`. React and
React DOM are optional peers; only this entry point needs them.

React 19 sets a prop as a property when the element has one by that name,
and as an attribute otherwise. Every prop the JSX types offer can be set
either way, and taking a prop away (React sets the property to
`undefined`) takes its attribute away too, so the element is back to its
default.

## Tokens and theming

`tokens.css` defines the look as custom properties on `:root`: colours
(`--bg`, `--fg`, `--muted`, `--panel`, `--line`, the status colours such as
`--pass`, `--fail`, `--warn` and `--run`), type (`--type-display`,
`--type-sans`, `--type-mono`), spacing (`--space-1` to `--space-8`), rules
and corners, the focus ring and `--target`, the 44px least height of a
control. `status.css` holds the page looks: the status set as `.st-*`
classes, and the native checkboxes and radio buttons (from `controls.css`,
which it imports). `sideways-ui.css` is all of them in one file.

What a colour means has tokens of its own, in light and dark; pages and
elements name these rather than the palette:

| Token | Light | Dark | For |
| --- | --- | --- | --- |
| `--accent` | `#6a48d7` (5.5:1 on `--bg`, 4.8:1 on `--sel`) | `--grape` (6.8:1) | the focus ring, the selected tab, folders |
| `--accent-on-bar` | `--grape` (6.9:1) | `--grape` (7.2:1) | the accent on the bar |
| `--ring`, `--ring-halo` | `--accent`, `--bg` | the same | the focus ring and its halo |
| `--state-doing`, `--state-done` | `--ask`, `--grape` | the same | an item's state group, filled |
| `--pull-open`, `--pull-merged`, `--pull-closed` | `--pass`, `--grape`, `--fail` | the same | a pull request's state, filled |
| `--on-state` | ink | ink | text on those fills (6.6:1 or more) |
| `--state-edge` | ink | `transparent` | the 2px edge of every filled look |

The fills are under 3:1 against the light page, so on it every filled
look, a status chip's included, is edged in ink; on the dark page they
stand out alone. `status.css` has the looks for them: `.st-todo`,
`.st-doing` and `.st-done` for an item's state group (to do in ink), and
`.st-pull-open`, `.st-pull-draft`, `.st-pull-merged` and `.st-pull-closed`
for a pull request's state (a draft in ink), with `piperun-status`
statuses of the same names (`todo`, `doing`, `done`, `pull-open` and so
on) that add the state's glyph. `.label-chip` is a label in its own
colour: set `--label` to any `#rrggbb`, and the chip is a 24% tint of it
on `--panel`, edged in it, with the text in `--fg` (10.1:1 or more light,
6.9:1 or more dark, whatever the colour).

Every token name is part of the package's interface: plugins read them, and
`tokens` lists them so a host can pass a page's values into a sandboxed
frame. A version never renames or drops one.

To theme a page, set the properties after the stylesheet, on `:root` or on
any element whose subtree should look different. The elements read them
through their shadow roots. The brand faces the type tokens name
(Bricolage Grotesque, Instrument Sans and Martian Mono) come from the app;
the package ships only the faces they fall back to.

### Scripts beyond Latin

The brand faces cover Latin, and Martian Mono Cyrillic too. For the other
scripts each type token falls back to faces sized to its brand face, so a
Russian word, a Hebrew name or a Japanese title in a line keeps the line's
size, weight and height:

| Script | Face | Size it adds |
| --- | --- | --- |
| Cyrillic | Golos Text, bundled | 22 kB, and 17 kB more only for the letters of the rarer Cyrillic languages, such as Kazakh |
| Hebrew | Noto Sans Hebrew, bundled (also for code) | 12 kB |
| Japanese, Korean, Chinese | the system's: Hiragino Sans, Apple SD Gothic Neo and PingFang on Apple systems; Yu Gothic UI, Malgun Gothic, Microsoft YaHei and JhengHei on Windows; Noto Sans CJK elsewhere | nothing |

The bundled files are variable fonts and load only when a page shows
their letters (`unicode-range`); a page in Latin alone loads none. Every
fallback is scaled to its brand face's x-height (`size-adjust`) and given
its ascent, descent and line gap, so it doesn't move the lines. Each weight
from 400 to 700 is a real face, never a synthesized bold.

`tokens.css` imports the faces from `fonts.css`, whose files sit in
`fonts/` beside it; `sideways-ui.css` holds them itself and its files sit
in `dist/fonts/`. An app's Vite build copies the files it needs.

Han letters are shared by Japanese, Korean and Chinese and drawn in each
one's own forms. They take the Japanese forms unless the page's language
is Korean or Chinese (`lang="ko"`, `zh`, `zh-Hant`), which puts its own
faces first. A run in another of these languages inside the page gets its
forms when it carries its `lang` and sets its font from a type token, as
the elements do.

### Checkboxes and radio buttons

Every `input type="checkbox"` and `input type="radio"` on the page takes
the house look from the tokens, the same in every browser and theme: a
1.25rem box (a ring for a radio) in `--fg` on `--bg`, filled with `--fg`
and marked in `--bg` with a tick, a dash for `indeterminate`, or a dot
when on. Disabled ones turn `--muted` and keep their mark, so on, off and
mixed differ by shape, not only by shade. They get the house focus ring.
In forced colours they go back to the system's own controls, which
follow the reader's palette. `accent-color` no longer changes them.

The rules use `:where()`, so they weigh nothing: a page's own rules set
another size or colour. A page whose utility classes sit in a cascade
layer imports `status.css` into a layer below them, as
`@import "@sideways-works/sideways-ui/status.css" layer(components);`. Markdown
task lists use the same look at the size of the text.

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

## Drawing prx pages

`@sideways-works/sideways-ui/prx` is the adapter for
[prx](https://github.com/sideways-works/prx)'s browser client: it maps
prx's element kinds to these elements and tokens. Install
`@sideways-works/prx` beside it (a peer dependency), import the package
and its stylesheet, then set the adapter once, before the first page
mounts:

```ts
import "@sideways-works/sideways-ui";
import "@sideways-works/sideways-ui/sideways-ui.css";
import { initPrx } from "@sideways-works/sideways-ui/prx";

initPrx({
  components: { embed: drawInSandbox },   // the app's own, over these
  tokens: { accent: "#0a6" },             // values for tokens.css's properties
  theme: "auto",
  closeLabel: t("close"),                 // the dialogs' close button, in the page's language
  editorLabels: editorWords,              // a markdown field's editor, in the page's language
});
```

Buttons, statuses, empty and loading states, markdown, icons, sparks,
charts, dialogs, tabs, fields and tables draw as these elements; every
other kind draws as prx's plain HTML until the app gives it a component.
A field draws by its input: a markdown field (prx's `Markdown()`) as
`piperun-editor`, a field of several lines (`Multiline()`) as a
textarea, and any other as an input of that type, each in a
`piperun-field` that names it.
An embedded element (`embed`) is the app's to draw, in its sandboxed
frame.

### A plugin's own UI in a frame

A plugin's own UI (its elements, an editor) is code the host doesn't
trust. The host mounts it with `piperun-plugin-frame`, which runs it in an
`<iframe sandbox="allow-scripts">` (never `allow-same-origin`, so it runs
on an opaque origin) and answers it over prx's bridge
(`@sideways-works/prx/bridge`). The UI reaches the host only through the
handlers it is given, and the host adds the viewer's identity to its
calls, so the UI never holds a credential.

In the host's page:

```ts
import { tokenValues } from "@sideways-works/sideways-ui";
import "@sideways-works/sideways-ui/prx"; // defines piperun-plugin-frame

const frame = document.createElement("piperun-plugin-frame");
frame.src = plugin.uiAddress;       // http(s); its fragment becomes #prx-host=<this page's origin>
frame.label = "Pipeline editor";    // the frame's accessible name, in the viewer's language
frame.minHeight = 240;              // space held from the start, so the page doesn't move
mount.append(frame);
frame.connect(
  {
    call: (route, body, signal) => callPluginRoute(plugin, route, body, signal), // your fetch and auth
    navigate: (href) => router.go(href),
    toast: (message, tone) => toasts.show(message, tone),
    confirm: (message, signal) => dialogs.confirm(message, signal),
    emit: (name, value) => name === "dirty" && guard.set(value), // optional
  },
  {
    plugin: plugin.name,
    props: {},
    caller: { name: viewer.name, role: viewer.role },
    lang: document.documentElement.lang,
    dir: document.documentElement.dir === "rtl" ? "rtl" : "ltr",
    theme: "light",
    tokens: tokenValues(), // the tokens as this page computes them now
  },
);

// after the page changes theme or language, read the tokens again
frame.update({ theme: "dark", tokens: tokenValues() });
```

`connect` starts listening before it loads the frame, so the UI's first
hello is answered; a second `connect` closes the first, and taking the
element out of the page closes the bridge. The element follows what the
UI tells it: `height` sizes the frame (never under `min-height`, width
100%), and `shows` false hides the element until the UI says true again.
Each value also arrives as an event on the element (`prx-height`,
`prx-shows`, `prx-dirty`, `prx-title`, the value as its `detail`), and
your own `emit` handler, if given, hears it too. The frame has no border
or chrome of its own.

`tokenValues()` reads the values the host's page computes for its current
theme and language. The frame sets them on its own root, where they
outrank its theme's, so send them again with every theme change.

In the plugin's UI, inside the frame (a page that loads the package and
its stylesheet like any other):

```ts
import "@sideways-works/sideways-ui";
import "@sideways-works/sideways-ui/sideways-ui.css";
import { connect } from "@sideways-works/prx/bridge";
import { initPrxFrame } from "@sideways-works/sideways-ui/prx";

const host = connect();
const { context, stop } = await initPrxFrame(host);
// the document now has the host's tokens, data-theme, lang and dir, and
// follows each new context the host sends until stop()
host.emit("height", document.documentElement.scrollHeight);
```

`initPrxFrame(host, options)` sets the adapter as `initPrx(options)`
does, then puts the context's tokens on the document's root as custom
properties through the CSSOM (`style.setProperty`, which the frame's
style policy allows where it refuses `style` attributes and `<style>`
elements), with its theme as `data-theme`, and its `lang` and `dir`.
`applyContext(context, root?)` does the same for one context, for a UI
that follows the host its own way.

## Moving from piperun-ui

Rename the import from `@sideways-works/piperun-ui` to
`@sideways-works/sideways-ui`. Nothing else in the code changes: element
names, classes, events, the `piperun` host property and every token stay
as they were.

The built files are now `dist/sideways-ui.js` and `dist/sideways-ui.css`.
Import the stylesheet as `@sideways-works/sideways-ui/sideways-ui.css`.
The `piperun-ui.css` alias that 0.4 kept is gone since 0.5.0.

## Working on it

```sh
npm install
npm run hooks       # lint and tests before each commit, and the message check
npm run lint        # Biome, tsc and the whitespace check
npm test            # Vitest (happy-dom)
npm run build       # dist/ and markdown.vite.js
npm run showcase    # every element, with theme, direction and text size switches
npm run fonts       # fonts.css and fonts/ again, from the fontsource packages
npm run file-icons  # the file icons and language colours again, from their sources
npm run ui-icons    # the interface icons again, from Lucide
```

The showcase at `examples/showcase/` renders the elements from source,
in the brand faces, and `scripts.html` beside it sets Latin, Cyrillic,
Hebrew, Japanese, Korean and Chinese together in both themes and
directions.
The file icons and language colours in `src/generated/` are written by
`tools/file-icons.ts` from pinned versions of Simple Icons, devicon and
GitHub linguist, and the interface icons by `tools/ui-icons.ts` from
Lucide. `tools/fonts.ts` writes `fonts.css` and copies the bundled faces
and their licences into `fonts/` from the pinned fontsource packages.
NOTICE names each source and its licence.

Commit messages are one conventional subject line (`type(scope)?:
summary`) of at most 72 characters, with nothing after it.

## Releasing

1. Bump `version` in `package.json` and push it to `main`. A visual change
   to an existing element is at least a minor version.
2. Tag it and push the tag: `git tag v0.4.1 && git push origin v0.4.1`.
3. The Concourse pipeline in `ci/pipeline.yml` checks that the tag names
   the package's version, builds it and publishes it to GitHub Packages.
   It attaches the same tarball to the tag's GitHub release, as
   `sideways-works-sideways-ui-<version>.tgz`, and creates the release if
   there is none. A version already published is left as it is, and its
   release gets the registry's tarball.
4. Update the pinned version in the apps.

Every push to `main` runs the lint, the tests and the build, and the result
shows on the commit.

## Licence

Apache License 2.0; see `LICENSE` and `NOTICE`.
