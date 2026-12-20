# Configuration

Texyla transfers the Texy! 4.0.1 configuration as JSON. The JSON contains **serializable data only** – no callbacks, custom renderers, or AST passes. The whole transferable configuration is carried: `allowedSyntax` (native syntaxes only), the whole `config`, `htmlPolicy`, `urlPolicy`, and the whole `htmlOutput` (except `imageBasePath`, see below).

## Scope and responsibility

Texyla is an editor for the **basic native Texy! 4 syntax**. It does not support the host application's own extensions or callbacks (custom syntaxes, passes, renderers, closure handlers) and provides no infrastructure for them – the endpoint is self-contained and accepts no executable code.

The configuration is decided by the **host application**: it configures its own Texy instance, Texyla extracts the configuration from it, carries it through the textarea, and the endpoint applies it again to a fresh Texy instance (see “Transfer through the textarea and application at the endpoint” below). Texyla does not invent configuration or add a policy of its own.

The **source text** is what gets stored in the database, and the application generates HTML from it when rendering. The safety of storage and publishing (what a user may store, who the result is shown to, whether the resulting HTML is safe for that context) is the application's concern. The endpoint exists for the preview and **does not guarantee the safety of stored or published HTML**.

Preview/render agreement holds **within the scope of the transferable configuration** described in this document and is covered by tests. Server-only items (`imageBasePath`, closures, custom syntaxes/passes/renderers), which are not transferred, can affect the agreement; so can the server ceiling if a different one applies when the application renders than at the endpoint (see [Security](security.md)).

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
        "typography": true,
        "locale": "cs",
        "locales": { "cs": { "quotes": ["„", "“", "‚", "‘"], "oneLetterWords": "ksvzouiKSVZOUIA" } },
        "hyphenation": false,
        "hyphenationWordLimit": 20,
        "headingTop": 3,
        "headingIds": false,
        "headingIdPrefix": "toc-",
        "headingBalancing": "dynamic",
        "headingMoreMeansHigher": true,
        "mergeLines": true,
        "emoticons": { ":-)": "🙂" }
    },
    "htmlPolicy": {
        "allowedTags": {
            "strong": [],
            "em": [],
            "a": ["href", "title"]
        },
        "allowedClasses": false,
        "allowedStyles": false
    },
    "urlPolicy": {
        "linkPattern": "~https?:|ftp:|mailto:~A",
        "imagePattern": "~https?:~A"
    },
    "htmlOutput": {
        "indent": true,
        "lineWrap": 80,
        "obfuscateEmail": true,
        "linkNoFollow": false
    }
}
```

The `htmlOutput` example is abbreviated; `Config::extract()` always writes every transferred key of every block. Blocks and keys missing from a configuration passed to `Config::apply()` are not filled in from any Texyla default configuration: `allowedSyntax` and `htmlPolicy` are reset to disabled (see below), and missing `config`, `urlPolicy`, and `htmlOutput` keys keep the values of the Texy instance passed in (at the endpoint, the default values of a fresh Texy instance).

Validation is **structural only**: value types and shapes are checked, plus the bounds without which Texy would fail while rendering (for example `headingTop` 1–6). Texyla imposes no policy limits of its own on the transferred configuration – the size of maps and strings is bounded only by the endpoint's request-body limit (see [JSON contract](json-contract.md)). The only exceptions are bounds protecting the server from a client value that would fail while rendering or allocate huge memory: the length of a `urlPolicy` regex, `hyphenationWordLimit` at most 65535 (the PCRE2 quantifier limit), and `baseIndent` at most 100 (Texyla's own endpoint protection inspired by Texy's internal MaxIndent – not an upper bound of Texy, whose MaxIndent limits only further nesting, not the initial value). An invalid item is dropped, reported as a configuration error (`messages.error`, HTTP 422 at the endpoint), and the valid items are still applied; an unknown key is ignored with a warning.

## `allowedSyntax`

**A list of strings** – names of the allowed Texy 4 syntaxes.

```json
"allowedSyntax": ["phrase/strong", "phrase/em", "heading/surrounded"]
```

**Validation:** Every syntax must be present in `Texyla/config/valid-syntax-keys.json`. If it is not:
- In `Config::extract()` it moves to `warnings` (code `unknown-syntax`).
- In `Config::apply()` it moves to `messages.warning` (code `UNKNOWN_SYNTAX`).

**Important:** The default state after `Config::apply()` is **disabled syntax and HTML policy**. You must explicitly allow what you want. The `config` block is not reset — missing keys keep the values from the Texy instance passed in.

**Note:** The `valid-syntax-keys.json` registry is the single source of truth for both PHP and TypeScript. It contains all native Texy 4 syntaxes. User syntaxes (outside the registry) are not supported in Texyla – they are ignored with a warning.

## `warnings`

**An array of objects** – warnings from `Config::extract()`. It contains unknown syntaxes (enabled in Texy but not present in `valid-syntax-keys.json`).

```json
"warnings": [
    {
        "code": "unknown-syntax",
        "message": "Syntax \"blog/mention\" is enabled in your Texy configuration, but Texyla does not know it. It was ignored for security reasons.",
        "syntax": "blog/mention"
    }
]
```

**Note:** `warnings` are **output of `extract()` only** (for editor initialization). They are **not sent** in the endpoint request.

## `config`

Texy 4 behaviour settings (`$texy->config`). All serializable properties are transferred:

| Property | Type | Meaning |
|---|---|---|
| `typography` | `bool` | Typographic corrections (quotes, dashes) |
| `locale` | `string` | Texy typographic language (`cs`, `en`, …). Must be a key of the effective `locales` map, otherwise an `INVALID_TEXY_CONFIG_VALUE` error. Unrelated to the editor interface language (`data-lang`). |
| `locales` | `object` | Map of locale → `{quotes: [4 strings], oneLetterWords?: string}`. `quotes` are the opening and closing double, then single quotes; `oneLetterWords` are one-letter words that may not end a line. The map must contain the effective `locale`. |
| `hyphenation` | `bool` | Break long words with soft hyphens |
| `hyphenationWordLimit` | `int` | Word-length limit for hyphenation, an integer 0–65535 (the upper bound is the PCRE2 quantifier limit Texy builds its pattern from) |
| `headingTop` | `int` | Top heading level (1–6) |
| `headingIds` | `bool` | Generate `id` attributes for headings |
| `headingIdPrefix` | `string` | Prefix for heading `id`s |
| `headingBalancing` | `string` | How heading levels are computed: `"dynamic"` (from the order of heading styles in the document) or `"fixed"` (from the underline character or the number of `#`). It corresponds to the `Dynamic` and `Fixed` cases of the `Texy\HeadingBalancing` enum, which is not backed, so it is transferred as a string. |
| `headingMoreMeansHigher` | `bool` | For surrounded headings, more `####` means a higher heading |
| `mergeLines` | `bool` | Join consecutive lines into paragraphs; `false` makes every newline a line break |
| `emoticons` | `object` | Map of emoticon → replacement (emoji or image), for example `{":-)": "🙂"}`; keys and values are strings |

**Validation:** `headingTop` must be 1–6, `hyphenationWordLimit` 0–65535, and `headingBalancing` only `"dynamic"` or `"fixed"`. `emoticons` keys must not be purely numeric – in a PHP array they would become int keys and Texy would fail while rendering. `locales` is applied before `locale` is validated, regardless of key order in the JSON; a map without the effective `locale` is not applied and is reported as an error. The other values must match their type.

The closure properties of `config` (`linkResolver`, `directiveHandler`, `delimitedBlockHandler`) are not transferred – see “What is not transferred” below.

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

The value for a tag is the list of allowed attributes. The meaning of the values (the same as in Texy 4):

- a list (`["href", "title"]`) – only the listed attributes,
- `true` – any attributes,
- `false`, `""`, or any other string – the tag is allowed, but without attributes.

The server ceiling reads the values the same way, and the result is always the intersection. An empty string in the ceiling therefore does not allow attributes.

Tag and attribute names are compared regardless of case, as in Texy and HTML (`A` and `a` are the same tag). The spelling sent by the client is kept in the result. Class and style names in `allowedClasses` and `allowedStyles`, by contrast, are compared exactly.

For `allowedClasses` and `allowedStyles` the client sends `false`, `true`, or a list of strings; an associative array from the client is accepted and its values are taken. The server ceiling is stricter: there it must be a list, and an associative array is an invalid ceiling (`InvalidArgumentException`).

**Note:** An empty `allowedTags` means “no tags”. `Config::extract()` serializes it as an empty object `{}`; a client-side `[]` is accepted the same as `{}`.

## `urlPolicy`

The URL scheme policy (`$texy->urlPolicy`) as a separate top-level block:

| Property | Type | Meaning |
|---|---|---|
| `linkPattern` | `?string` | Regex of allowed link schemes, for example `"~https?:\|ftp:\|mailto:~A"`. `null` = no restriction. |
| `imagePattern` | `?string` | Regex of allowed image schemes, for example `"~https?:~A"`. `null` = no restriction. |

Relative URLs (without a scheme) always pass, regardless of the pattern – that is how Texy itself behaves.

The pattern has a length limit: at most 1024 bytes, and it must compile, because it runs on the server against every URL. An invalid pattern (wrong type, too long, not compilable) is not applied and is reported as a configuration error in `messages.error`; at the endpoint that means HTTP 422, and HTML may still be available (the same model as other configuration errors, see [JSON contract](json-contract.md)).

`urlPolicy` is **not part of the server ceiling**, and the ceiling cannot enforce or restrict it (see “Application configuration vs. server ceiling” below). It is part of the application configuration transferred for preview fidelity, not a security boundary of the endpoint.

## `htmlOutput`

HTML output settings (`$texy->htmlOutput`). All properties except `imageBasePath` are transferred:

| Property | Type | Meaning |
|---|---|---|
| `indent` | `bool` | Indent the HTML code |
| `preserveSpaces` | `list<string>` | Tags whose content keeps its whitespace verbatim |
| `baseIndent` | `int` | Base indent level, an integer 0–100 (the upper bound is Texyla's own endpoint protection inspired by Texy's MaxIndent, not an upper bound of Texy; it protects against allocating a huge tab string from a client value) |
| `lineWrap` | `int` | HTML line wrap width (excluding indent) |
| `textAlignClasses` | `object` | Map of `left`/`right`/`center`/`justify` → `?string`: classes in place of `style="text-align"`; `null` keeps the style |
| `verticalAlignClasses` | `object` | Map of `top`/`middle`/`bottom` → `?string`: classes in place of `style="vertical-align"`; `null` keeps the style |
| `floatClasses` | `object` | Map of `left`/`right` → `?string`: classes in place of `style="float"` for images and figures; `null` keeps the style |
| `obfuscateEmail` | `bool` | Obfuscate e-mail addresses |
| `imageParagraphTag` | `string` | Element in place of `<p>` for a paragraph holding images only |
| `shortenUrls` | `bool` | Shorten URLs to a more readable form |
| `emoticonClass` | `?string` | CSS class for emoticons |
| `figureTag` | `string` | Element wrapping an image with its caption; `figure` puts the caption in `figcaption`, other elements in `p` |
| `figureClass` | `?string` | Class of every figure; a floated one also gets the class of its float |
| `horizontalRuleClasses` | `object` | Map of rule type → `?string`: default CSS class for horizontal rules |
| `passHtmlComments` | `bool` | Pass HTML comments to the output |
| `imageBaseUrl` | `?string` | Base URL prepended to relative image URLs |
| `linkNoFollow` | `bool` | Always use `rel="nofollow"` for absolute links |
| `linkBaseUrl` | `?string` | Base URL prepended to relative link URLs |
| `phraseTags` | `object` | Map of phrase type → HTML tag, plus `code` for inline code. The keys are `Texy\Nodes\PhraseType` values (`strong`, `emphasis`, `strong-emphasis`, `inserted`, `deleted`, `superscript`, `subscript`, `abbreviation`, `quote`, `span`) and `code`; the values are tag names. |

**Validation:** Structural only – value types, map and list shapes (an object with numeric keys is not a list), tag names, and `baseIndent` 0–100. Integer values must be within JavaScript's safe-integer range so PHP and JS accept the same set of numbers. No policy limits: for example, `imageBaseUrl` and `linkBaseUrl` are not checked against any list of allowed addresses.

`htmlOutput` is **not part of the server ceiling**, and the ceiling cannot enforce or restrict it. Like `urlPolicy`, it is application configuration transferred for preview fidelity, not a security boundary.

## What is not transferred

These items are not in the JSON and never reach the endpoint:

| Item | Why |
|---|---|
| `htmlOutput.imageBasePath` | A path on the server disk from which Texy reads image dimensions. It does not belong in the browser and the endpoint does not need it; for images without stated dimensions, the preview may therefore differ from a render in an application that has the path set. |
| `htmlOutput` renderers (`addRenderer()`, the internal `userRenderers`) | Closures – executable code, not serializable. |
| `config.linkResolver` | A closure resolving links by name. |
| `config.directiveHandler` | A closure handling `{{name ...}}` directives. |
| `config.delimitedBlockHandler` | A closure handling `/--type` delimited blocks. |
| Custom syntaxes (`addInlineSyntax()`, `addBlockSyntax()`) | Outside the native syntax registry; dropped with a warning in `extract()`, ignored with a warning in `apply()`. |
| Custom passes and renderers (`addPass()`, custom AST traversals) | Closures and application infrastructure; Texyla has no transfer mechanism for them. |

If the host application uses them, **the preview may differ from the actual rendering**. That is a deliberate scope boundary (see “Scope and responsibility” above), not a transfer bug.

## Transfer through the textarea and application at the endpoint

1. The application configures a Texy instance by its own rules.
2. `Texyla\Editor::getAttributes()` prepares the `data-texyla-config` attribute on the textarea from it via `Config::extract()` and `Config::toJson()` (see [Public API](api.md)). The textarea is the **one place of configuration** for the editor: it carries the configuration obtained from Texy and, optionally, the byte limit for the counter (`data-texyla-max-bytes`, see [Editor](editor.md)).
3. JavaScript reads the configuration from the textarea, validates its shape, and sends it to the endpoint in the `texyConfig` field of a contract version 2 request for the preview (without `warnings` and without the byte limit; see [JSON contract](json-contract.md)).
4. The endpoint intersects the configuration with the server ceiling (`Config::constrain()`), applies it via `Config::apply()` to a fresh Texy instance, and renders the text.

The client configuration is input, not a security authority: anyone can send the endpoint a different configuration than the one the application put in the textarea. What is admissible on the server is decided by the server ceiling, not by the textarea.

## Application configuration vs. server ceiling

These are two different things and must not be confused:

- The **application configuration** (the blocks above) says what the preview should look like so that it matches the application's render. The application decides it through its Texy instance, and it is transferred through the textarea.
- The **server ceiling** (`texyla-security.json`, or `serverConfig` in the endpoint constructor) says what is admissible on this server and can only narrow the client configuration. See [Security](security.md) for details.

The ceiling is **not extended** by the new blocks: it may contain only `allowedSyntax`, `config`, and `htmlPolicy`, and from the `config` block only the original eight keys (`typography`, `hyphenation`, `headingIds`, `mergeLines`, `locale`, `headingTop`, `headingIdPrefix`, `hyphenationWordLimit`). The new `config` keys (`locales`, `headingBalancing`, `headingMoreMeansHigher`, `emoticons`) and the `urlPolicy` and `htmlOutput` blocks cannot be enforced by the ceiling and are invalid in a ceiling file. The new fields are not a security boundary and there is no enforcement mechanism for them – they serve preview fidelity. The security boundary remains the ceiling over syntax, the original part of `config`, and the HTML policy.

## Sharing configuration between preview and rendering

For agreement within the scope of the transferable configuration, use `Config::extract()` (from your Texy instance) and the same result for rendering:

```php
// In the application
$texy = new Texy\Texy();
$texy->allowedSyntax['phrase/strong'] = true;
// ... further settings

// For the preview (through Editor::getAttributes(), or directly)
$config = Texyla\Config::extract($texy);

// For the actual rendering
$html = (new Texyla\Endpoint())->render($text, $config);
```

The preview and the render then use the same transferable configuration. The agreement is still not an absolute guarantee: the server-only items from the “What is not transferred” section (especially `imageBasePath` and closures) and a possibly different server ceiling at render time can affect the result. If you render directly with your own Texy instance with closures or `imageBasePath`, the preview will not see those effects.

## `valid-syntax-keys.json`

The registry of valid Texy 4 syntaxes. It contains a **flat list of strings** – all native Texy 4 syntaxes.

**Path:** `Texyla/config/valid-syntax-keys.json`

**Use:**
- PHP: `Config::loadValidSyntaxKeys()`
- TS: `getValidSyntaxKeys()` (in `syntax-registry.ts`)

**Maintenance:** When Texy 4 adds a new syntax, add it to the registry. Otherwise Texyla will reject it (in `apply()`) or drop it with a warning (in `extract()`).

## `endpoint-content-type.json`

Defines the Content-Type headers for HTTP communication between the JS and the PHP endpoint.

**Path:** `Texyla/config/endpoint-content-type.json`

```json
{
    "request": "application/json; charset=utf-8",
    "response": "application/json; charset=utf-8"
}
```

**Use:**
- PHP: `Config::loadEndpointContentType()`
- TS: `getEndpointRequestContentType()` / `getEndpointResponseContentType()` (in `endpoint-content-type.ts`)

**Important:** The shipped value is `application/json; charset=utf-8` and the JS client sends it. The endpoint compares the request Content-Type with the `request` value from this file and rejects any other (HTTP 415); the loader does not enforce the exact value, though — it only checks that the keys are present and are strings, otherwise it throws `RuntimeException`.
