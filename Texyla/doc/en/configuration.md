# Configuration

Texyla passes the Texy 4 configuration as JSON. The JSON contains **only serializable data** – no callbacks, custom renderers, or AST traversals.

## Structure

```json
{
    "allowedSyntax": [
        "phrase/strong",
        "phrase/em",
        "heading/surrounded"
    ],
    "warnings": [],
    "config": {
        "locale": "cs",
        "typography": true,
        "hyphenation": false,
        "headingTop": 3,
        "mergeLines": true
    },
    "htmlPolicy": {
        "allowedTags": {
            "strong": [],
            "em": [],
            "a": ["href", "title"]
        },
        "allowedClasses": false,
        "allowedStyles": false
    }
}
```

## `allowedSyntax`

**A list of strings** – the names of the enabled Texy 4 syntaxes.

```json
"allowedSyntax": ["phrase/strong", "phrase/em", "heading/surrounded"]
```

**Validation:** Every syntax must be in `Texyla/config/valid-syntax-keys.json`. If it is not:
- In `Config::extract()` it is moved to `warnings` (code `unknown-syntax`).
- In `Config::apply()` it is moved to `messages.warning` (code `UNKNOWN_SYNTAX`).

**Important:** The default state after `Config::apply()` is **disabled syntaxes and HTML policy**. You must explicitly enable what you want. The `config` block is not reset — missing keys keep the values from the passed Texy instance.

**Note:** The `valid-syntax-keys.json` registry is the single source of truth for both PHP and TypeScript. It contains all native Texy 4 syntaxes. User-defined syntaxes (outside the registry) are not supported in Texyla — they are ignored with a warning.

## `warnings`

**An array of objects** – warnings from `Config::extract()`. It contains unknown syntaxes (enabled in Texy but not in `valid-syntax-keys.json`).

```json
"warnings": [
    {
        "code": "unknown-syntax",
        "message": "Syntax \"blog/mention\" is enabled in your Texy settings, but Texyla does not know it. It was ignored for security reasons.",
        "syntax": "blog/mention"
    }
]
```

**Note:** `warnings` are **only output of `extract()`** (for editor initialization). They are **not sent** in the endpoint request.

## `config`

Settings for the behavior of Texy 4. Supported properties:

| Property | Type | Meaning |
|---|---|---|
| `locale` | `string` | Texy typographic language (`cs`, `en`, …). It must be a key of Texy's `Config::$locales`, otherwise the error `INVALID_TEXY_CONFIG_VALUE` is reported. Unrelated to the editor UI language (`data-lang`). |
| `typography` | `bool` | Typographic adjustments (quotes, dashes) |
| `hyphenation` | `bool` | Hyphenation of long words |
| `hyphenationWordLimit` | `int` | Limit for word hyphenation, an integer from 0 to 1000 |
| `headingTop` | `int` | Highest heading level (1–6) |
| `headingIds` | `bool` | Generate an `id` for headings |
| `headingIdPrefix` | `string` | Prefix for heading `id`s, at most 64 characters |
| `mergeLines` | `bool` | Merge lines into paragraphs |

**Validation:** `headingTop` must be 1–6. The other values must match their type.

## `htmlPolicy`

Security rules for the HTML output.

| Property | Type | Meaning |
|---|---|---|
| `allowedTags` | `bool\|object` | Allowed HTML tags and attributes. `false` = none, `true` = all tags and attributes. |
| `allowedClasses` | `bool\|list` | Allowed CSS classes. `false` = none, `true` = all. |
| `allowedStyles` | `bool\|list` | Allowed inline styles. `false` = none, `true` = all. |

### `allowedTags`

Either `false` (no tags), `true` (all tags and attributes), or an object:

```json
{
    "strong": [],
    "em": [],
    "a": ["href", "title"],
    "code": [],
    "img": ["src", "alt", "width", "height"]
}
```

The value for a tag is a list of allowed attributes. The values mean the same as in Texy 4:

- a list (`["href", "title"]`) – only the listed attributes,
- `true` – any attributes,
- `false`, `""` or any other string – the tag is allowed, but without attributes.

The server ceiling reads the values the same way and the result is always the intersection. An empty string in the ceiling therefore does not allow any attributes.

Tag and attribute names are compared regardless of case, as in Texy and HTML (`A` and `a` are the same tag). The result keeps the spelling the client sent. Class and style names in `allowedClasses` and `allowedStyles`, on the other hand, are compared exactly.

For `allowedClasses` and `allowedStyles` the client sends `false`, `true`, or a list of strings; an associative array from the client is accepted and its values are taken. The server ceiling is stricter: there it must be a list, and an associative array is an invalid ceiling (`InvalidArgumentException`).

**Note:** An empty `allowedTags` means "no tags". The output of `Config::extract()` serializes it as an empty object `{}`; a client's `[]` is accepted the same as `{}`.

## What JSON does not support

The following things **cannot** be transferred via JSON, because they are not serializable:

- **Renderer handlers** (closures) – `$texy->htmlOutput->addRenderer(...)`
- **Custom AST traversals** – `$texy->addPass(...)`
- **Custom syntaxes** – `$texy->addInlineSyntax(...)`, `$texy->addBlockSyntax(...)`

If the host application uses them, **the preview will differ from the actual rendering**. This is a deliberate limitation of the security model – the endpoint is self-contained and does not accept executable code.

## Sharing configuration between preview and rendering

To ensure consistency, use `Config::extract()` (from your Texy instance) and `Config::apply()` (for rendering):

```php
// In the application
$texy = new Texy\Texy();
$texy->allowedSyntax['phrase/strong'] = true;
// ... other settings

// For the preview
$config = Texyla\Config::extract($texy);

// For the actual rendering
$html = (new Texyla\Endpoint())->render($text, $config);
```

This guarantees that both the preview and the actual rendering use the same configuration.

## `valid-syntax-keys.json`

Registry of valid Texy 4 syntaxes. It contains a **flat list of strings** – all native Texy 4 syntaxes.

**Path:** `Texyla/config/valid-syntax-keys.json`

**Usage:**
- PHP: `Config::loadValidSyntaxKeys()`
- TS: `getValidSyntaxKeys()` (in `syntax-registry.ts`)

**Maintenance:** When Texy 4 adds a new syntax, add it to the registry. Otherwise Texyla will reject it (in `apply()`) or filter it out with a warning (in `extract()`).

## `endpoint-content-type.json`

Defines the Content-Type headers for the HTTP communication between the JS client and the PHP endpoint.

**Path:** `Texyla/config/endpoint-content-type.json`

```json
{
    "request": "application/json; charset=utf-8",
    "response": "application/json; charset=utf-8"
}
```

**Usage:**
- PHP: `Config::loadEndpointContentType()`
- TS: `getEndpointRequestContentType()` / `getEndpointResponseContentType()` (in `endpoint-content-type.ts`)

**Important:** The bundled value is `application/json; charset=utf-8` and the JS client sends it. The endpoint compares the request Content-Type against the `request` value from this file and rejects any other (HTTP 415); the loader does not enforce the exact value, though — it only checks that the keys are present and are strings, otherwise it throws a `RuntimeException`.
