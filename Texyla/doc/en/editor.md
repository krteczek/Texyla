# Editor, toolbar and preview

The JavaScript part of Texyla. Layers: `index` (public API) → `library` (instance registry)
→ `instance` (a single instance) → `toolbar`, `actions`, `selection`, `preview`, `theme`.

## Initialization

```html
<script src="assets/texyla.js"></script>
```

`assets` is the public URL path where the application publishes `texyla.js`
and `themes/`; the `vendor/bin/texyla publish` command writes them into `public/texyla/`, so `assets` is `/texyla` (see [Publishing](publish.md)).

After loading, the script initializes all `<textarea data-texyla-config="…">` elements
on the page by itself. Dynamically added editors must be initialized manually:

```javascript
const editor = Texyla.init(document.querySelector('#novy-editor'));
```

`init()` is synchronous and returns the existing instance for the same textarea.

## Textarea attributes

| Attribute | Meaning |
|---|---|
| `data-texyla` | Marker for the theme CSS. PHP sends it; the instance adds it if missing. |
| `data-texyla-config` | JSON configuration of Texy (output of `Config::toJson()`). |
| `data-endpoint` | URL of the AJAX endpoint for the preview. Without it the preview does not work. |
| `data-theme` | Theme name (`default`, `classic`, …). |
| `data-assets-base` | Public URL path to the assets (`themes/`, icons). Default `texyla`. |
| `data-assets-version` | Optional asset version (`?v=…`) to avoid a stale cache. |
| `data-lang` | Editor UI language (`cs`, `en`). Without the attribute, or with an unknown value, the default `cs` is used. Unrelated to the Texy typographic `locale`. |
| `data-lang-switch` | When present, the toolbar shows a button for switching the language. |

The attributes are prepared by `Texyla\Editor::getAttributes()`.

## Toolbar

The toolbar is assembled **dynamically** from `Texyla/config/toolbar.json`:
`buttons` define the buttons and their binding to syntaxes (`syntax` = all of them
must be enabled, `syntaxAny` = one is enough), `layout` defines the order.
`getAvailableButtons()` filters them according to `allowedSyntax` from the
configuration.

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

`php bin/texyla publish` writes a published copy to `public/texyla/toolbar.json`.
It can be edited without touching JavaScript; the application passes it in the
`data-texyla-toolbar` attribute. Without that attribute, JavaScript uses the map
bundled in the package.

Headings are four separate cells (slots) with underlined notation
(`###`, `***`, `===`, `---`). They insert raw Texy levels 1–4; the displayed
level is derived from `config.headingTop`:

| `headingTop` | Buttons |
|---:|---|
| 1 | H1 H2 H3 H4 |
| 2 | H2 H3 H4 H5 |
| 3 | H3 H4 H5 H6 |
| 6 | H6 |

The icon and label change with the target level (`h1.svg`–`h6.svg`). If the
target level would exceed 6, the slot is hidden.

Button types:

| Type | State |
|---|---|
| `wrap` | Wraps the selection with a prefix and a suffix. |
| `insert` | Inserts text at the cursor. |
| `dialog` | Opens a dialog with fields and inserts the assembled syntax. |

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
| dialog title | `dialog.<id>.title` |
| field label | `dialog.<field name>` |
| buttons | `dialog.submit`, `dialog.cancel` |
| validation message | `dialog.required` |

Behaviour:

- Enter submits, Escape and a click outside the dialog cancel; Tab cycles only through the dialog's controls (modal behaviour),
- required fields are validated before insertion and marked with `aria-invalid`,
- after closing, focus returns to where the dialog was invoked from,
- `destroy()` closes an open dialog,
- the `text` text field is pre-filled with the current selection; if the dialog has one, the insertion replaces the selection, otherwise the text is inserted at the cursor.

The table and the image are not assembled from a template but in code
(`dialog-forms.ts`) — the table needs to generate a grid according to the number of
rows and columns, and the image must close the square bracket with its alignment
(`[* url .(popis) <]`). Styled text is also assembled in code: Texy writes the style
into curly braces (`.{color:red}`) and a template would mistake them for the
placeholder.

Ready-made dialogs: acronym, link, four underlined headings H1–H4, surrounded
heading, table, code block, image, and styled text. The only dialog that is prepared but disabled is
`block-html` — `block/html` is not in the server ceiling (`texyla-security.json`), so
the endpoint would not render it.

### Icon, glyph, or text

In `toolbar.json`, every button has three optional layers:

| Field | Meaning |
|---|---|
| `glyph` | Default glyph (e.g. `B`, `▦`, `→`) – independent of the theme. `null` = none. |
| `icon` | Path relative to the theme root, e.g. `icons-svg/Text bold.svg` – optional. |
| `labelKey` | Text label from the translations – used when there is neither a glyph nor an icon. |

The instance renders **both the icon and the glyph** and leaves the decision to CSS:

```css
/* default: glyphs */       .texyla-toolbar__icon { display: none; }
/* classic: icons */        .texyla-theme-classic .texyla-toolbar__icon  { display: block; }
                            .texyla-theme-classic .texyla-toolbar__glyph { display: none; }
```

When a button has no icon (or the icon fails to load), it gets the `data-no-icon`
attribute and its glyph is displayed. A theme therefore does not need a complete
icon set and is still usable.

The accessible name is carried by the `aria-label` from `titleKey`; both the glyph
and the icon are decoration (`aria-hidden`, and an empty `alt`, respectively).

### Submenu in the toolbar

A `submenu` item in `layout` is rendered as an arrow. The panel opens on hover,
click, touch, or Enter/Space/ArrowDown. Inside the panel, ArrowUp/ArrowDown,
Home/End, Tab, and Escape work; focus returns to the arrow after closing. At most
one submenu is open at a time, and `destroy()` closes all of them. The panel has
`role="menu"`, the items have `role="menuitem"`, and the trigger has `aria-haspopup` /
`aria-expanded`.

### Errors and about

On the right side of the toolbar there are two status buttons:

- **errors** (warning triangle with an exclamation mark, `icons-svg/Error.svg`; the glyph ⚠ is used in themes without icons) — shown only when the instance has any errors or warnings; clicking opens a list with severity, code, and text,
- **about** (the Texyla logo) — version, links to the documentation and to `texyla.krteczek.cz`.

The language button (`data-lang-switch`) shows a flag in the classic theme
(`flags/cs.svg`, `flags/en.svg`) and the code `CS`/`EN` in the other themes.

Both use the same dialog mechanism as the actions, so they close the same way
(Escape, a click outside, the button).

## Preview

The preview is below the textarea and is toggled with the `.texyla-preview-btn` button.

- The button switches between editor ↔ preview; in preview mode both the textarea and the toolbar are hidden.
- A request is sent on every switch to the preview, not while typing.
  The preview therefore does not refresh itself — a refresh is always requested.
- While loading, the panel shows “Loading…” and the button stays enabled, so the user can return to the editor at any time; returning cancels the in-flight request. Requests time out after 15 seconds.
- Empty HTML is displayed as “No content”.
- Below the rendered HTML there is a collapsible “Source HTML” (`.texyla-preview-source`), so you can see exactly what the endpoint returned.
- An error (HTTP, invalid JSON, invalid contract, `success: false`)
  is displayed in the panel as `.texyla-error`; **the textarea content remains untouched**.
- A stale response is discarded, and after `destroy()` the preview does not touch the DOM.

A programmatic content change does not refresh the preview:

```javascript
editor.setValue('New content');
editor.refreshPreview();   // explicit request for a new preview
editor.getLanguage();      // current UI language, e.g. 'cs'
editor.setLanguage('en'); // switches the language (toolbar and dialogs are rebuilt)
```

`refreshPreview()` only creates a preview and renders it into the panel; it does not
switch the mode.

Edits made through the toolbar and dialogs behave like typing: they fire a
bubbling `input` event on the textarea (so a surrounding form sees it too)
and can be undone through the browser's native undo history (Ctrl+Z).
`setValue()`, on the other hand, does not fire `input` — it is called by
the host application, which already knows about the change.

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
    <button class="texyla-preview-btn">Preview</button>
    <div class="texyla-preview" hidden>
        <div class="texyla-preview-rendered">…</div>
    </div>
</div>
```

The theme is applied in two ways:

1. with the `texyla-theme-<name>` class on the wrapper,
2. by loading `CSS` from `<assets-base>/themes/<name>/theme.css` (once per page;
   if the same file is already in the HTML statically, nothing is inserted).

Icons are loaded from `<assets-base>/themes/<name>/<path from the map>`; classic uses `icons-svg/`.

### Themes in the package

| Theme | Buttons | Note |
|---|---|---|
| `default` | glyphs | no assets, default |
| `classic` | SVG icons | the look of the original Texyla by Jan Marek; the glyph serves as a fallback |
| `modern` | glyphs | no assets, light and dark mode (`prefers-color-scheme`) |
| `classic1` | — | backup copy, does not change |

A theme only affects appearance, never functionality. A new theme:

1. create `Texyla/themes/moje/theme.css`,
2. set `data-theme="moje"`.

A theme can use custom icons (and hide the glyphs), or have no assets at all and let
the glyphs draw — the two CSS rules described above are enough.

## Errors and warnings

The instance collects errors and warnings (`getErrors()`). The source (`source`)
distinguishes `config`, `endpoint`, `texy`, `instance`, and `external`. Messages from
PHP are reflected in the list at initialization (configuration warnings) and after
every preview request.

The error from bulk initialization (`initAll()`) is in `getGlobalErrors()` and
carries the textarea it concerns in the `element` field, so it is traceable which
one failed. `clearGlobalErrors()` removes them from the API; it is useful when
editors are created and destroyed dynamically, so errors do not keep references
to old textareas.
