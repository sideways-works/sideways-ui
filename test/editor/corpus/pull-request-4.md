Adds piperun-select, a custom select apps use in place of the native one, and releases it as 0.8.0.

- Options come from the caller's option and optgroup children, so apps rename the element and keep their markup. data-icon and data-description add an icon and a second line; disabled options and groups are passed over.
- Form-associated: value under name, required with the browser's own message (or required-message), setCustomValidity, reset back to the value attribute or the option marked selected, disabled fieldsets, input then change on a pick.
- WAI-ARIA select-only combobox: focus stays on the trigger, aria-activedescendant names the active option; arrows, Home/End, PageUp/PageDown, typeahead, Enter, Space, Escape, Tab and Alt+Up.
- searchable puts a filter field (role combobox, aria-autocomplete list) over the list; the focus moves into it as the list opens.
- Fine pointers: a manual popover in the top layer, placed in JS, flipped and clamped to the viewport. Coarse pointers, or narrower than breakpoint (768, the menu sheet's): a bottom sheet with 56px rows and 16px text, the page held still.
- Looks field (default), button and quiet; the list in the menu look (panel, ink rule, lift). Right to left, forced colours, reduced motion.
- piperun-field labels it; the menu sheet keeps it in its focus order. React: JSX types and a Select form control (value/defaultValue, onChange).
- Showcase: select.html with 200 branches, long names, Hebrew, Japanese, groups and disabled options.

Decisions: a narrow screen alone (under 768px, as the menu sheet) also gets the sheet, not only a coarse pointer. Option direction goes on a bdi around its label, so rows keep the list's alignment. The trigger's third look is called quiet, matching piperun-button's variant.

Checked with Playwright in Chromium and Firefox at 390px and 1280px, light and dark, right to left and forced colours. WebKit does not launch on this machine (missing libicu74 and libflite1).

