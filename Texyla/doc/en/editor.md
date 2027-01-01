# Editor, toolbar and preview

The JavaScript part of Texyla. Layers: `index` (public API) → `library` (instance registry)
→ `instance` (a single instance) → `toolbar`, `actions`, `selection`, `preview`, `theme`.

## Initialization

```html
<script src="/texyla/texyla.js"></script>
```

`/texyla` is the public URL path matching the default target of the
`vendor/bin/texyla publish` command, which writes `texyla.js` and `themes/`
into `public/texyla/` (see [Publishing](publish.md)). When publishing
elsewhere, adjust the path to the actual location.

After loading, the script initializes all `<textarea data-texyla-config="…">` elements
on the page by itself. Dynamically added editors must be initialized manually:

```javascript
const editor = Texyla.init(document.querySelector('#new-editor'));
```

`init()` is synchronous and returns the existing instance for the same textarea.

## Textarea attributes

| Attribute | Meaning |
|---|---|
| `data-texyla` | Marker for the theme CSS. PHP sends it; the instance adds it if missing. |
| `data-texyla-config` | JSON configuration of Texy (output of `Config::toJson()`). |
| `data-texyla-toolbar` | Optional JSON toolbar map. When present, it completely replaces the map bundled in the JavaScript; without the attribute, the bundled map is used. |
| `data-endpoint` | URL of the AJAX endpoint for the preview. A missing attribute and an empty value (`data-endpoint=""`) both mean a missing endpoint, and the preview does not work. |
| `data-theme` | Theme name. The package contains only `classic` (the default), `light`, and `modern`; a custom theme must have a matching directory in the published assets (see below). |
| `data-assets-base` | Public URL path to the assets (`themes/`, `lang/`, icons, logo). A missing, empty, or whitespace-only value means the default `texyla`, a path relative to the page URL (more precisely to `document.baseURI`), not to the web root. |
| `data-assets-version` | Optional asset version (`?v=…`) to avoid a stale cache; it is also appended to language packages and `lang/index.json`. |
| `data-lang` | Editor UI language: any 2–3 letter code (e.g. `cs`, `en`, `de`). Without the attribute, the default `en` is used. Unrelated to the Texy typographic `locale`. See “Languages and language packages” below. |
| `data-lang-list` | Optional comma-separated list of languages for the switch button (e.g. `cs,en,de`), in switching order. Without the attribute, the list is taken from the `lang/index.json` created by the publish command. The `$languages` parameter of `getAttributes()` prepares it, or the application writes it itself. |
| `data-lang-switch` | When the attribute is present, the toolbar shows a button for switching the language. The value is not checked: even `data-lang-switch="false"` and `data-lang-switch="0"` turn the button on, because only the presence of the attribute is tested. |
| `data-texyla-max-bytes` | Optional byte-counter limit: the application's database field size in bytes as a positive integer. The `$maxBytes` parameter of `getAttributes()` prepares it, or the application writes it itself. Without the attribute (or with an invalid value) no counter is shown. See “Byte counter” below. |

The attributes are prepared by `Texyla\Editor::getAttributes()`. For the
language, the difference between hand-written HTML and PHP matters: PHP
accepts only a 2–3 letter code, so a value such as `en-US` never gets
through PHP — `getAttributes()` throws an `InvalidArgumentException`;
`en_US` or `english` end the same way. Any valid code, such as `de` or
`xx`, passes through PHP, and JavaScript then tries to load a language
package for it (see below); if that fails, it silently uses English. An
invalid shape in hand-written HTML is replaced with the default English
right away.

The theme name is validated in JavaScript case-insensitively, but then used
exactly as written. `data-theme="Classic"` therefore passes validation, the
wrapper gets the class `texyla-theme-Classic`, and the CSS and icons are
looked up under `themes/Classic/…`, which may not exist on a case-sensitive
server. The system-button icons are looked up under the theme name exactly as
written, so they are not found under `Classic`: the errors button and the
language button stay with the glyph and the language code respectively.
Always use lower case, exactly matching the theme directory name.

## Languages and language packages

Czech (`cs`) and English (`en`) are baked into the editor and work with no
extra file. Slovak (`sk`) ships as a ready-made language package,
`lang/sk.json`. Any other language is added as a language package — a single
`lang/<code>.json` file in the published assets directory, for example
`public/texyla/lang/de.json` with the default publish target. The editor
loads it from `<data-assets-base>/lang/<code>.json`; when an asset version
is set, `?v=<version>` is appended to the URL just as for the CSS and the
icons. After editing a package by hand, therefore bump the asset version
(the `$assetsVersion` parameter, the `data-assets-version` attribute),
otherwise the browser may keep using the old cached copy.

Without a `data-lang` attribute, the default language is now **English**
(`en`). The former Czech default no longer applies: a Czech site sets
`data-lang="cs"` explicitly, through the `$language` parameter of
`getAttributes()` in PHP or by hand in the HTML. English is also the
fallback for every other case below.

The language switch button (`data-lang-switch`) cycles through a list of
languages. The list comes from the `data-lang-list` attribute (through the
`$languages` parameter in PHP); without it, the editor takes the list from
`lang/index.json`, which the publish command generates. A manually added
file without publish is not found by the switch button on its own — list
its code in `data-lang-list`, for example `data-lang-list="cs,en,de"`. The
language from `data-lang` itself works without the list; the list is only
needed for the switch button. The baked-in `cs` and `en` are always part
of the list, even when neither the attribute nor the index names them.
With a language other than `cs`/`en`, the toolbar is built only after the
package has loaded, so it never appears half-translated; if loading fails,
it is built in English.

Loaded packages are kept in page memory keyed by source
(`data-assets-base` + `data-assets-version` + language), each at most
256 KiB. There is no overall cache ceiling yet: in a long-running SPA
that repeatedly creates editors with many different sources, the cache
can grow gradually. This is a known item for 2.1 (for example an LRU);
ordinary pages are not affected.

### Package format

```json
{
  "format": 1,
  "language": "de",
  "name": "Deutsch",
  "texyla": "2.0",
  "strings": {
    "button.bold": "Fett",
    "button.bold.title": "Fettschrift (**Text**)",
    "counter.remaining": "Noch {remaining} B von {max} B",
    "message.REQUEST_TOO_LARGE": "Die Anfrage ist zu groß."
  }
}
```

- `format` — the package format version; the current one is `1`. A package
  with a higher `format` than the editor knows is rejected and English is
  used.
- `language` — the language code; it must match both the file name and the
  requested code from `data-lang`, otherwise the package is rejected.
- `name` — the name of the language in the language itself (e.g. `Deutsch`).
- `texyla` — the optional Texyla version the package was made for. It is
  informative only; the editor does not check it.
- `strings` — a flat map of key → translated string. The keys are the same
  as in the editor's English dictionary (`button.*` buttons, `dialog.*`
  dialogs, `message.*` messages, and more).

A package does not have to be complete: a missing key is filled in from
English, so a partial translation is usable, and new keys of a newer editor
version come out in English until the package adds them. Extra keys the
editor does not know are ignored. Keep the placeholders in the strings
(`{remaining}`, `{max}`) exactly as in the English original of the same
key — the names are not translated, but their order in the text can follow
the language. A string with an unknown placeholder is discarded and
English is used for that key.

When a package cannot be loaded — the file is missing, the network fails,
the JSON is invalid, or `format`/`language` do not match — the editor
silently continues in English, with no error for the user, and
`getLanguage()` reports `en`, not the requested code. The same applies to
switching to such a language at runtime.

The package ships flags for Czech, English, and Slovak. In every theme,
the switch button looks for `themes/<theme>/flags/<code>.svg`; when the
image is missing, the text code (`DE`) remains. You can add your own flag
to the published directory by hand; publish does not delete foreign files
(see [Publishing](publish.md)).

## Byte counter

The textarea is the one place of configuration for the editor: it carries the configuration obtained from Texy (`data-texyla-config`) and, optionally, the byte limit (`data-texyla-max-bytes`). The application passes its database field size as the limit, for example through the `$maxBytes` parameter of `Editor::getAttributes()` (see [Public API](api.md)), or writes the attribute itself:

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,
    '/texyla/texyla-endpoint.php',
    maxBytes: 65535,   // database field size, in bytes
);
```

When a limit is set, the editor shows a counter under the textarea (`.texyla-byte-counter`) with how many bytes are left: in English “{remaining} B left of {max} B”, and once exceeded “{over} B over the {max} B limit”, with the element gaining the `.texyla-byte-counter--over` class. The text is localized by the editor interface language and the numbers are formatted accordingly; the element also carries `data-used` and `data-remaining` attributes with the used and remaining byte counts (negative when exceeded).

- **Actual UTF-8 bytes** of the textarea content are counted (`TextEncoder`), not characters: a Czech letter with a diacritic is 2 B, a CJK character 3 B, an emoji 4 B. What matters is the size in bytes as the database will see it, not the character count.
- The counter is recalculated while typing (the `input` event, including toolbar and dialog edits) and on a programmatic `setValue()`.
- The counter only **warns**. It enforces nothing: it does not block typing, form submission, or the preview, and it does not truncate the text. Enforcing the limit on save is the application's concern.
- Without a limit, no counter is shown at all. An invalid attribute value (non-numeric, zero, negative) simply does not turn the counter on; initialization does not fail because of it. The PHP `$maxBytes` parameter below 1, by contrast, throws `InvalidArgumentException`.
- The limit is **not sent to the endpoint**, and the endpoint neither knows nor enforces it; the endpoint's limits are the request body size and the 4 MiB ceiling on the rendered HTML (see [JSON contract](json-contract.md)).
- In preview mode the counter is hidden together with the textarea and the toolbar; after `destroy()` it disappears with the rest of the instance DOM.

## Toolbar

The toolbar is assembled **dynamically** from `Texyla/config/toolbar.json`:
`buttons` define the buttons and their binding to syntaxes (`syntax` = all of them
must be enabled, `syntaxAny` = one is enough), `layout` defines the order.
`getAvailableButtons()` filters them according to `allowedSyntax` from the
configuration.

When the textarea is `readonly` or `disabled` (including a disabled ancestor `<fieldset>`), the toolbar action buttons are disabled and no action or dialog changes the text; the preview and status buttons stay available. Unlocking the textarea re-enables the buttons automatically. Actions respect the `maxlength` attribute like native typing: inserted text is truncated at the limit.

When a button has both rules, only `syntax` decides and `syntaxAny` is
ignored completely. A button with neither `syntax` nor `syntaxAny` is not
bound to any syntax and is always available — provided it has
`enabled: true` and appears in `layout` (for a heading slot, `headingTop`
also matters, see below). An empty `syntax: []` or `syntaxAny: []` array is
not a way to switch a rule off; map validation rejects an empty array, so
the rule must be omitted entirely.

`layout` is an ordered list of items:

| Type | Meaning |
|---|---|
| `button` | Reference to a button by `id`. |
| `separator` | A separator. |
| `label` | A section label (`toolbar.insert`, `toolbar.other`). |
| `submenu` | A submenu with `items` and a `labelKey` for the accessible name. |

In the classic theme the submenu is a separate 15px cell with an arrow right after
the preceding item. If the host button is unavailable, the arrow stays in place so
the submenu items are not lost.

The `vendor/bin/texyla publish` command writes a published copy to
`public/texyla/toolbar.json`. It can be edited without touching JavaScript;
the application must still load it itself and pass it in the
`data-texyla-toolbar` attribute (through PHP as the array `$toolbar`
parameter of `getAttributes()`, or manually as JSON in the HTML). Publishing
the file alone does not switch the editor. Without that attribute, JavaScript
uses the map bundled in the package.

### Limits of editing `toolbar.json`

- **An invalid map breaks initialization, with no fallback.** Invalid JSON
  in `data-texyla-toolbar` and a structurally invalid map (a missing
  required field, a duplicate `id`, a layout reference to an unknown button,
  an empty `layout`, and so on) throw an error and no editor is created. The
  bundled map is not used as a backup. With bulk initialization
  (`initAll()`), the error is stored in `getGlobalErrors()` and the other
  textareas are still initialized; a direct `Texyla.init()` throws the error
  to the caller.
- **Every button must have `icon`, `labelKey`, and `titleKey`.** The keys
  are required even when they end up unused: `icon` must be a non-empty path
  or `null` (no icon), and `labelKey` and `titleKey` must be strings. Only
  `glyph` is optional (missing or `null` = no glyph).
- **Custom translation keys cannot be supplied.** A language package only
  translates the editor's known keys; a new `labelKey` or `titleKey`
  therefore finds no translation: the button label falls back to
  its `id`, the title to the label, the submenu label to the key itself, the
  dialog field label to the field name, and a select option to its value. A
  custom button can thus have its own `id` and glyph, but not its own
  localized text.
- **The `table`, `image`, and `span` IDs are reserved** for the built-in
  dialogs; custom buttons must not use them. The implementation recognizes
  the built-in dialogs by these IDs and assembles their result in code, so
  for buttons with these `id`s, `insert.template` is ignored (`span` does
  not even have one in the map), because the table generates a grid from
  the row and column counts, the image must close the square bracket with
  its alignment, and styled text writes the style into curly braces.
  Editing the template of these three buttons therefore changes nothing;
  the other dialogs use the template from the map.

Headings are four separate cells (slots) with underlined notation
(`###`, `***`, `===`, `---`). They insert raw Texy levels 1–4; the displayed
level is derived from `config.headingTop`:

| `headingTop` | Buttons |
|---:|---|
| 1 | H1 H2 H3 H4 |
| 2 | H2 H3 H4 H5 |
| 3 | H3 H4 H5 H6 |
| 4 | H4 H5 H6 |
| 5 | H5 H6 |
| 6 | H6 |

A `headingTop` value outside the 1–6 range is silently clamped in
JavaScript to the nearest bound (below 1 to 1, above 6 to 6); no error or
warning is produced in the editor. (The endpoint rejects such a
configuration during preview, but the toolbar is displayed with the clamped
value in the meantime.)

The icon and label change with the target level. The heading slot icon is
not taken from the map; it is assembled as
`icons-svg/Text heading <level>.svg` (for example
`icons-svg/Text heading 5.svg`) under the theme directory. If the target
level would exceed 6, the slot is hidden.

Button types:

| Type | State |
|---|---|
| `wrap` | Wraps the selection with a prefix and a suffix. |
| `insert` | Inserts text at the cursor. |
| `dialog` | Opens a dialog with fields and inserts the assembled syntax. |

Whitespace at the selection edges stays outside the markers when wrapping —
a word double-clicked together with the following space gives `//omnis// iste`
after italics, not `//omnis //iste`. The same applies to inline dialogs that
wrap the selection (link, acronym, styled text) and to inserting an image;
block dialogs leave the selection content as is. A whitespace-only selection
inserts the placeholder before the whitespace.

### Dialogs

A dialog is a shared mechanism. The fields are defined in `toolbar.json` under
`dialog.fields`, and the resulting syntax is assembled by `insert.template`:

```json
{
  "id": "link",
  "insert": { "template": "\"{text}\":{url}" },
  "dialog": {
    "id": "link",
    "fields": [
      { "name": "text", "type": "text", "required": true },
      { "name": "url",  "type": "url",  "required": true }
    ]
  }
}
```

Field types: `text`, `url`, `number` (with `min`/`max`), `textarea`, `select` (with
`options`), and `checkbox`.

Labels are taken from the translations by convention — there is no need to write
them into the map:

| What | Key |
|---|---|
| dialog title | `dialog.<button.id>.title`, otherwise the button's `labelKey` translation, otherwise `button.id` |
| field label | `dialog.<field name>` |
| buttons | `dialog.submit`, `dialog.cancel` |
| validation message | `dialog.required` |

The title is therefore derived from the button `id`, **not** from
`dialog.id`. For headings, the button has `id: "h1"` and the dialog
`id: "heading-h1"`, so `dialog.h1.title` is looked up; when that translation
is missing, the button label from `labelKey` is used. Likewise, the newer
dialogs without their own title translation show their button's label.

Behaviour:

- Enter submits the dialog from single-line fields;
  in a `textarea` field, Enter inserts a newline and does not submit — the
  dialog must be submitted with the button. Escape and a click outside the
  dialog cancel; Tab cycles only through the dialog's controls (modal
  behaviour).
- Validation is deliberately narrow, and the form has `novalidate`, so the
  browser performs no validation of its own. Only two things are checked:
  that a required field is not empty (after trimming whitespace) and that a
  number is not `NaN` and not outside the `min`–`max` range. **The URL
  format is not checked** —
  any non-empty text passes in a `url` field. A required `checkbox` is
  exempt from validation: `required: true` on it enforces nothing, and it
  does not even get `aria-required`.
- Validation stops at the first invalid field: only that field gets
  `aria-invalid` and focus; later fields are not marked in that pass, even
  if they are invalid too.
- Both the `text` field and the `content` field are pre-filled with the
  current selection; if the dialog has either of them, the insertion
  replaces the selection, otherwise the text is inserted at the cursor.
  Other fields start empty, a number at `3`, a checkbox checked, and a
  select at its first option.
- After closing, focus returns to where the dialog was invoked from, as
  long as that element is still in the document. The exception is
  `destroy()` of an instance with an open dialog: the dialog closes and
  focus returns to the toolbar button, which is removed immediately after,
  so focus typically ends up on `body`.
- Each instance has its own dialog manager. Two instances can therefore
  have two dialogs open at the same time, and a single Escape closes both,
  because each listens for keys on the document separately.
- The host page must not remove the dialog overlay from the DOM itself. If
  the overlay disappears from outside, closing never completes and the
  dialog promise stays unresolved — the action waiting for the result never
  returns, and a later `destroy()` does not help either.

The table and the image are not assembled from a template but in code
(`dialog-forms.ts`) — the table needs to generate a grid according to the number of
rows and columns, and the image must close the square bracket with its alignment
(`[* url .(description) <]`). Styled text is also assembled in code: Texy writes the style
into curly braces (`.{color:red}`) and a template would mistake them for the
placeholder.

Ready-made dialogs: acronym (`acronym`), link (`link`), quick link
(`quicklink`), wiki link (`wikilink`), Markdown link (`markdown-link`),
reference link (`reference-link`), four underlined headings H1–H4
(`h1`–`h4`), surrounded heading (`heading-surrounded`), table (`table`),
code block (`block-code`), Markdown code block (`fenced-code`), image
(`image`), reference image (`image-reference`), div block (`block-div`),
text block (`block-text`), comment (`block-comment`), and styled text
(`span`). The only dialog that is prepared but disabled is
`block-html` — `block/html` is not in the server ceiling (`texyla-security.json`), so
the endpoint would not render it.

### Icon, glyph, or text

In `toolbar.json`, every button has these layers:

| Field | Meaning |
|---|---|
| `glyph` | Default glyph (e.g. `B`, `▦`, `→`) – independent of the theme. Optional; missing or `null` = none. |
| `icon` | Required key: a path relative to the theme root, e.g. `icons-svg/Text bold.svg`, or `null` = no icon. |
| `labelKey` | Required key of the text label from the translations – used as the button text when there is neither a glyph nor an icon, and always as the submenu item text. |
| `titleKey` | Required key of the title from the translations – the button's accessible name. |

The instance renders **both the icon and the glyph** and leaves the decision to CSS:

```css
/* default: glyphs */       .texyla-toolbar__icon { display: none; }
/* classic: icons */        .texyla-theme-classic .texyla-toolbar__icon  { display: block; }
                            .texyla-theme-classic .texyla-toolbar__glyph { display: none; }
```

When a button has no icon (`icon: null`) or the icon fails to load, it gets
the `data-no-icon="1"` attribute and the theme CSS is expected to show its
glyph (see the theme contract below). A theme therefore does not need a
complete icon set and is still usable. Beware of the combination without a
glyph: a button with an icon but no `glyph` gets `data-no-icon` when the
icon fails, but has nothing to show — it stays empty (the accessible name is
still carried by `aria-label`). The text label is rendered as the button
only when both the icon and the glyph are missing.

The accessible name is carried by the `aria-label` from `titleKey`; both the glyph
and the icon are decoration (`aria-hidden`, and an empty `alt`, respectively).

### Submenu in the toolbar

A `submenu` item in `layout` is rendered as an arrow. The panel opens on hover,
click, touch, or Enter/Space/ArrowDown. Inside the panel, ArrowUp/ArrowDown,
Home/End, Tab, and Escape work.

Closing and focus follow exact rules:

- Focus returns to the arrow **only when the panel is closed with Escape**.
  When it is closed with Tab, focus moves on naturally; when it is closed
  by clicking outside the submenu, choosing an item, or toggling the arrow,
  focus is not moved back programmatically.
- At most one submenu is open at a time **within a single instance**;
  opening another one closes the previous submenu of the same instance.
  Submenus of different instances do not close each other.
- Clicking outside the submenu closes it immediately. Moving the mouse away
  or moving focus out of the submenu closes it only after a 250 ms delay,
  so briefly slipping off with the mouse does not close the panel; moving
  the mouse back cancels the delay.
- `destroy()` closes all submenus of the instance.

The panel has `role="menu"`, the items have `role="menuitem"`, and the trigger has `aria-haspopup` /
`aria-expanded` / `aria-controls`.

The icons in submenu items correspond to the button's `icon`; both the icon
and the glyph are rendered and the theme CSS decides which one is visible.
When the icon is missing or fails to load, the item gets `data-no-icon="1"`
and its `glyph` is expected to be shown; the item's text label is always
visible.

### Errors and about

On the right side of the toolbar there are two status buttons:

- **errors** (warning triangle with an exclamation mark, `icons-svg/Error.svg`; the glyph ⚠ is used in themes without icons) — shown only when the instance has any errors or warnings; clicking opens a list with severity, code, and text. The button carries a badge with the number of errors and warnings in the list, and the count is also in its `aria-label`.
- **about** (the Texyla logo) — version, links to the documentation and to `texyla.krteczek.cz`.

> **Caveat about the documentation links:** the links in the "About Texyla"
> dialog point to `<data-assets-base>/doc/cs/editor.md` and similar Czech
> files — always in Czech, regardless of the UI language. The published
> directory does not contain `doc/` at all (`vendor/bin/texyla publish`
> copies only `texyla.js`, `texyla.png`, `toolbar.json`, `lang/`, the themes, and the
> endpoint), so in a normal installation these links end in a 404. They
> would only work if the application placed a `doc/cs/` directory under the
> assets base manually. The link to the `texyla.krteczek.cz` website is not
> affected.

The language button (`data-lang-switch`) shows a flag in every theme
(`flags/<code>.svg`, e.g. `flags/cs.svg`); when the flag is missing, the
language code (`CS`, `EN`, `DE`, …) remains.

Both use the same dialog mechanism as the actions, so they close the same way
(Escape, a click outside, the button).

## Preview

The preview is below the textarea and is toggled with the `.texyla-preview-btn` button.

- The button switches between editor ↔ preview; in preview mode both the textarea and the toolbar are hidden.
- Without an endpoint (a missing or empty `data-endpoint`), neither the
  editor nor the toolbar is hidden: the editor and toolbar stay visible and
  only a panel with the missing-endpoint error opens below them.
- A request is sent on every switch to the preview, not while typing.
  The preview therefore does not refresh itself — a refresh is always requested.
- While loading, the panel shows “Loading…” and the button stays enabled, so the user can return to the editor at any time; returning cancels the in-flight request. Requests time out after 15 seconds.
- Empty HTML is displayed as “No content”.
- Below the rendered HTML there is a collapsible “Source HTML” (`.texyla-preview-source`), so you can see exactly what the endpoint returned.
- An error is displayed in the panel as `.texyla-error`; **the textarea content remains untouched**. An error is: a missing endpoint, a network error (the endpoint is unreachable), a timeout after 15 seconds, an HTTP error, invalid JSON, an invalid contract (including an unsupported version), and a structured response with `success: false`.
- A structured error response is processed for HTTP statuses other than 422
  as well: when a response with an error status carries a valid contract
  with `success: false`, its first message is shown (localized by code) and
  all messages are written to the error list. Only a response without a
  valid contract, or with `success: true` on an error status, ends up as a
  generic HTTP error.
- A stale response is discarded, and after `destroy()` the preview does not touch the DOM.

A programmatic content change does not refresh the preview:

```javascript
editor.setValue('New content');
editor.refreshPreview();   // explicit request for a new preview
editor.getLanguage();      // current UI language, e.g. 'cs'
editor.setLanguage('en'); // switches the language (toolbar and dialogs are rebuilt)
```

`refreshPreview()` only creates a preview and renders it into the panel; it does not
switch the mode. Calling it while the panel is hidden therefore sends the
request as usual and renders the result (or the error, including a missing
endpoint) into the hidden panel — the user sees it only after switching to
the preview, which sends a new request anyway.

`setLanguage()` has side effects to reckon with:

- It cancels an in-flight preview request and discards the preview mode as
  well: after switching the language, the editor is visible (textarea and
  toolbar) and the preview panel is hidden and empty, even if the preview
  was shown before.
- Switching to a language other than the baked-in `cs`/`en` loads its
  package from `lang/<code>.json`; if that fails, or the code is invalid,
  the editor silently falls back to English and no error occurs for the
  user. The `data-lang` attribute is not updated even on a successful
  switch; it keeps the original value from the HTML, so the current
  language cannot be read from the attribute (`getLanguage()` returns it).
- If rebuilding the toolbar during the switch fails, the instance moves to
  the `failed` state and the error is thrown to the caller. If the
  subsequent cleanup after the failed rebuild also fails, its error covers
  the original rebuild error and the caller sees only the cleanup one.

Edits made through the toolbar and dialogs behave like typing: they fire a
bubbling `input` event on the textarea, so a surrounding form sees it too.
The browser's native undo history (Ctrl+Z), however, is **not guaranteed**:
it works only when the edit goes through
`document.execCommand('insertText')`. When `execCommand` is unavailable,
fails, or empty text is being inserted, the fallback path through
`setRangeText` is used (or a direct rewrite of `value`), and the `input`
event is dispatched manually — on that path, whether the edit is recorded
in the undo history depends on the browser. The manually dispatched event
always has `inputType: 'insertText'` and `data` with the inserted text,
even when the edit replaced a selection or deleted text; the host
application cannot tell the kind of edit from `inputType`. `setValue()`, on
the other hand, does not fire `input` — it is called by the host
application, which already knows about the change.

Communication with the server (`endpoint-client`) is separate from rendering
(`preview`), so both can be tested independently.

## Classes and themes

The instance creates this structure:

```html
<div class="texyla-wrap texyla-theme-classic">
    <div class="texyla-toolbar" role="toolbar">
        <button class="texyla-toolbar__btn" data-button-id="bold" aria-label="Bold">
            <img class="texyla-toolbar__icon" alt="">
            <span class="texyla-toolbar__glyph" aria-hidden="true">B</span>
        </button>
        <span class="texyla-toolbar__separator" aria-hidden="true"></span>
        <button class="texyla-toolbar__btn texyla-toolbar__btn--text">…</button>
    </div>
    <textarea data-texyla="1" …></textarea>
    <div class="texyla-byte-counter" data-used="…" data-remaining="…">… B left of … B</div>
    <button class="texyla-preview-btn">Preview</button>
    <div class="texyla-preview" hidden>
        <div class="texyla-preview-rendered">…</div>
    </div>
</div>
```

The `.texyla-byte-counter` in the structure is present only when `data-texyla-max-bytes` is set.

The theme is applied in two ways:

1. with the `texyla-theme-<name>` class on the wrapper,
2. by loading `CSS` from `<assets-base>/themes/<name>/theme.css`.

The CSS is inserted once per specific URL including the version: absolute
link URLs are compared, so the same file already present statically in the
HTML is not inserted again, and further instances with the same theme and
version add nothing. A different version (`?v=…`), a different assets base,
or a different theme means a different URL, and another `<link>` is
inserted — several versions of the same theme can thus be present on one
page at the same time. The inserted link carries a
`data-texyla-theme="<name>"` attribute.

Icons are loaded from `<assets-base>/themes/<name>/<path from the map>`; all three themes use `icons-svg/`. If `data-theme` is missing or invalid, the JavaScript falls back to `classic`.
The logo in the "about" button and in the dialog is loaded from
`<assets-base>/texyla.png`, outside the theme directory, in every theme.

### Themes in the package

| Theme | Buttons | Note |
|---|---|---|
| `classic` | SVG icons | the look of the original Texyla by Jan Marek; the default theme, the glyph serves as a fallback |
| `light` | SVG icons | a light theme; its own Tabler SVG icons (MIT, see `NOTICE`) and flags, the glyph as a fallback |
| `modern` | SVG icons | its own Tabler SVG icons (MIT, see `NOTICE`) and flags; light and dark mode (`prefers-color-scheme`), icons are inverted in dark mode, the glyph as a fallback |

Every theme needs its `theme.css` and icons in the published directory,
and the editor always loads the `texyla.png` logo from the assets base
with them as well. A button for which the theme has no icon draws the
glyph as a fallback.

A theme only affects appearance, never functionality. A new theme is not
created in the package, but in the application's published directory:

1. create `<assets-base>/themes/my-theme/theme.css` (for example
   `public/texyla/themes/my-theme/theme.css`), plus any icons at the paths
   the toolbar map references,
2. set `data-theme="my-theme"` in exactly that form, including letter case.

A normal publish does not know a custom theme in the target directory: it does
not update it, but it does not delete it either, because it only removes
files recorded in its manifest. Maintaining a custom theme is therefore up
to the application.

### Theme CSS contract

A theme must style every element the instance creates, otherwise those
elements stay unstyled. All rules are written under
`.texyla-theme-<name>`:

- **Wrapper and textarea:** `.texyla-wrap`, `textarea[data-texyla]`, and a
  rule for `[hidden]` that must override the theme's other `display`
  rules — preview mode hides the textarea, the toolbar, and the panel
  precisely through the `hidden` attribute.
- **Toolbar:** `.texyla-toolbar`, `.texyla-toolbar__btn` (including the
  `--text`, `--submenu`, `--errors`, `--about`, and `--language` variants),
  `.texyla-toolbar__icon`, `.texyla-toolbar__glyph` (including `--wide`),
  `.texyla-toolbar__separator`, `.texyla-toolbar__label`,
  `.texyla-toolbar__system`, `.texyla-toolbar__badge` (the error count
  badge), `.texyla-toolbar__logo`, and `.texyla-toolbar__flag`.
- **Submenu:** `.texyla-toolbar__submenu`,
  `.texyla-toolbar__submenu-arrow`, `.texyla-toolbar__menu-panel`,
  `.texyla-toolbar__menu-item`, `.texyla-toolbar__menu-icon`,
  `.texyla-toolbar__menu-glyph`, `.texyla-toolbar__menu-label`.
- **Byte counter:** `.texyla-byte-counter` and its `.texyla-byte-counter--over` variant for an exceeded limit (all three bundled themes style them).
- **Preview:** `.texyla-preview-btn`, `.texyla-preview`,
  `.texyla-preview-rendered`, `.texyla-empty`, `.texyla-error`,
  `.texyla-preview-source-details`, `.texyla-preview-source-label`,
  `.texyla-preview-source`.
- **Dialogs:** `.texyla-dialog-overlay`, `.texyla-dialog`,
  `.texyla-dialog__title`, `.texyla-dialog__form`, `.texyla-dialog__field`,
  `.texyla-dialog__label`, `.texyla-dialog__input` (including
  `[aria-invalid="true"]`), `.texyla-dialog__error`,
  `.texyla-dialog__footer`, `.texyla-dialog__button` (including `--submit`
  and `--cancel`), `.texyla-dialog__content`.
- **The "about" dialog and the error list:** `.texyla-about` and its
  elements (`__head`, `__logo`, `__name`, `__version`, `__tagline`,
  `__heading`, `__links`, `__website`), `.texyla-errors` and its elements
  (`__list`, `__item`, `__item--error`, `__item--warning`, `__head`,
  `__severity`, `__code`, `__message`, `__empty`, `__help`).

The `data-no-icon` fallback is part of the contract too: a toolbar button, a
submenu item, and the system buttons with an icon (errors, language in
classic) get `data-no-icon="1"` when they have no icon or it fails to load.
A theme that draws icons and hides glyphs must therefore have rules that
hide the icon and show the glyph under `[data-no-icon]`, for buttons and
submenu items alike:

```css
.texyla-theme-my-theme .texyla-toolbar__btn[data-no-icon] .texyla-toolbar__icon,
.texyla-theme-my-theme .texyla-toolbar__menu-item[data-no-icon] .texyla-toolbar__menu-icon { display: none; }
.texyla-theme-my-theme .texyla-toolbar__btn[data-no-icon] .texyla-toolbar__glyph,
.texyla-theme-my-theme .texyla-toolbar__menu-item[data-no-icon] .texyla-toolbar__menu-glyph { display: inline-block; }
```

A theme can use custom icons (and hide the glyphs), or have no icons at all
and let the glyphs draw — in that case it must hide the icons across the
board. All three packaged themes draw icons and keep the glyph only as a
fallback.

## Destroy and restoration

`destroy()` cancels an in-flight preview, closes dialogs and submenus,
removes the toolbar, the preview panel, and the wrapper, and returns the
textarea to its original place. Restoring the original state has exact
limits, though:

- Only what the instance itself changed on the textarea is restored: the
  `data-texyla` marker if the instance added it (a marker from PHP stays),
  and the textarea's `hidden` if it was hidden because of the preview (the
  value from before initialization is restored). No other attributes and
  not the textarea content are changed.
- The theme CSS link in `<head>` stays after `destroy()`. It is shared by
  the whole page and the instance does not remove it, not even when it was
  the last one.
- If the host page removed the wrapper from the document in the meantime,
  the textarea stays detached: `destroy()` takes it out of the wrapper but
  has nowhere to return it to, so it does not reappear in the document. The
  page must therefore not move or delete the wrapper itself.
- An error during cleanup in `destroy()` is thrown to the caller only after
  the registry has been updated; the instance is still considered
  destroyed. `destroyAll()`, on the other hand, only logs the errors of
  individual instances to the console and carries on — the caller does not
  learn about them from the return value.

## Errors and warnings

The instance collects errors and warnings (`getErrors()`). The source (`source`)
distinguishes `config`, `endpoint`, `texy`, `instance`, and `external`. Messages from
PHP are reflected in the list at initialization (configuration warnings) and after
every preview request.

Old errors do not disappear from the list by themselves: a successful
preview, switching the language, or fixing the cause does not remove them,
and the badge on the errors button keeps showing their count. Only an
explicit `clearErrors()` clears the list (exact duplicates are not added,
so repeating the same preview does not inflate the count).

Initialization and action errors are hard-coded in Czech even in the English
UI: validation of the configuration and of the toolbar map, an unknown
action type, a missing dialog definition, and a failure to assemble text
from a dialog all have Czech texts with no translation, so they appear in
Czech in the EN UI. Messages with a code that has a `message.<CODE>`
translation are localized instead (for example a missing endpoint, a
network error, or a preview timeout).

The error from bulk initialization (`initAll()`) is in `getGlobalErrors()` and
carries the textarea it concerns in the `element` field, so it is traceable which
one failed. `clearGlobalErrors()` removes them from the API; it is useful when
editors are created and destroyed dynamically, so errors do not keep references
to old textareas.
