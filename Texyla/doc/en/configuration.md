# Configuration

Texyla transfers the Texy! 4.0.1 configuration as JSON. The JSON contains **serializable data only** – no callbacks, custom renderers, or AST passes. The whole transferable configuration is carried: `allowedSyntax` (native syntaxes only), the whole `config` except the `emoticons` map, `htmlPolicy`, `urlPolicy`, and the whole `htmlOutput` (except `imageBasePath`, see below). Emoticons are not transferred at all – they have their own server file, `texyla-emoticons.json` (see “Emoticons” below).

## Scope and responsibility

Texyla is an editor for the **basic native Texy! 4 syntax**. It does not support the host application's own extensions or callbacks (custom syntaxes, passes, renderers, closure handlers) and provides no infrastructure for them – the endpoint is self-contained and accepts no executable code.

The configuration is decided by the **host application**: it configures its own Texy instance, Texyla extracts the configuration from it, carries it through the textarea, and the endpoint applies it again to a fresh Texy instance (see “Transfer through the textarea and application at the endpoint” below). Texyla does not invent configuration or add a policy of its own.

The **source text** is what gets stored in the database, and the application generates HTML from it when rendering. The safety of storage and publishing (what a user may store, who the result is shown to, whether the resulting HTML is safe for that context) is the application's concern. The endpoint exists for the preview and **does not guarantee the safety of stored or published HTML**.

Preview/render agreement holds **within the scope of the transferable configuration** described in this document and is covered by tests. Server-only items (`imageBasePath`, closures, custom syntaxes/passes/renderers), which are not transferred, can affect the agreement; so can the server ceiling if a different one applies when the application renders than at the endpoint (see [Security](security.md)). Emoticons do not threaten the agreement as long as the application uses the same map from the server file through `Config::loadEmoticons()` for its own rendering as the endpoint does (see “Emoticons” below).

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
    },
    "urlPolicy": {
        "linkSchemes": ["http", "https", "ftp", "mailto"],
        "imageSchemes": ["http", "https"]
    },
    "htmlOutput": {
        "indent": true,
        "lineWrap": 80,
        "obfuscateEmail": true,
        "linkNoFollow": false
    }
}
```

The `htmlOutput` example is abbreviated; `Config::extract()` always writes every transferred key of every block. Blocks and keys missing from a configuration passed to `Config::apply()` are not filled in from any Texyla default configuration: `allowedSyntax` and `htmlPolicy` are reset to disabled (see below), and missing `config` and `htmlOutput` keys keep the values of the Texy instance passed in (at the endpoint, the default values of a fresh Texy instance), and `urlPolicy` is reset to “no scheme allowed” (see below).

Validation is **structural only**: value types and shapes are checked, plus the bounds without which Texy would fail while rendering (for example `headingTop` 1–6). Texyla imposes no policy limits of its own on the transferred configuration – the size of maps and strings is bounded only by the endpoint's request-body limit (see [JSON contract](json-contract.md)). The only exceptions are bounds protecting the server from a client value that would fail while rendering or allocate huge memory: `hyphenationWordLimit` at most 65535 (the PCRE2 quantifier limit), and `baseIndent` at most 100 (Texyla's own endpoint protection inspired by Texy's internal MaxIndent – not an upper bound of Texy, whose MaxIndent limits only further nesting, not the initial value). An invalid item is dropped, reported as a configuration error (`messages.error`, HTTP 422 at the endpoint), and the valid items are still applied; an unknown key is ignored with a warning.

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

**An array of objects** – warnings from `Config::extract()`. It contains unknown syntaxes (enabled in Texy but not present in `valid-syntax-keys.json`, code `unknown-syntax` with a `syntax` field) and `urlPolicy` patterns that cannot be converted to a scheme list (code `unsupported-url-policy` with `option` and `params.option` fields, see [`urlPolicy`](#urlpolicy)).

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

**Validation:** `headingTop` must be 1–6, `hyphenationWordLimit` 0–65535, and `headingBalancing` only `"dynamic"` or `"fixed"`. `locales` is applied before `locale` is validated, regardless of key order in the JSON; a map without the effective `locale` is not applied and is reported as an error. The other values must match their type.

The closure properties of `config` (`linkResolver`, `directiveHandler`, `delimitedBlockHandler`) are not transferred – see “What is not transferred” below. Nor is the `emoticons` map transferred, even though it is serializable: it has its own server file (see the next section). The `emoticons` key in the `config` block is therefore not a transferred key – `Config::extract()` does not emit it, and one sent by the client is ignored with a warning as an unknown key.

## Emoticons (`texyla-emoticons.json`)

The emoticon map (`$texy->config->emoticons`, for example `:-)` → 🙂) **is not part of the configuration transfer**: it does not belong in the textarea, is not sent to the endpoint, and the client cannot influence it. Instead it lives in the server file `texyla-emoticons.json`, the **one place of configuration** shared by the preview and the application's rendering – the endpoint loads the map from it for the preview and the application loads the same map through `Config::loadEmoticons()` for its own rendering, so the two cannot diverge. Setting `$texy->config->emoticons` on a Texy instance in the application is not transferred to the preview; the file decides.

The file lives in the same external directory as `texyla-security.json` (the server ceiling) and is looked up the same way: the directory is determined either by the `$configDir` argument of `Config::loadEmoticons(?string $configDir = null)` or – only when the argument is `null` – by the `TEXYLA_CONFIG_DIR` constant; `Endpoint` does not pass the argument, so for it the constant decides. If the file is missing in the determined directory (or no directory is determined), the file bundled with the library, `Texyla/config/texyla-emoticons.json`, is used, with Texy's native map (10 keys: `:-)`, `:-(`, `;-)`, `:-D`, `8-O`, `8-)`, `:-?`, `:-x`, `:-P`, `:-|`). See [Security](security.md) for the lookup details.

**The file shape** is a bare map of emoticon → replacement (emoji or image), with no wrapper:

```json
{
    ":-)": "🙂",
    ":-(": "☹",
    ";-)": "😉",
    "<3": "❤️"
}
```

- Keys and values must be strings. An empty map `{}` is legitimate and means "no emoticons".
- The root must be a JSON object; `[]` instead of an object is invalid – an empty array never merges with an empty map.
- A key must not be a canonical integer (`"0"`, `"1"`, `"-2"`, …), which PHP would turn into an int key in the array and Texy would fail while rendering. Non-canonical numeric keys such as `"08"` or `"+1"` pass.
- An existing but invalid file (bad JSON, `[]` instead of an object, non-string values, a canonical numeric key) is a deployment error: `Config::loadEmoticons()` throws a `RuntimeException` and the endpoint returns HTTP 500. It never silently falls back to the bundled map or to an empty map – as with the ceiling, the policy must never silently change into a different one.

**Use in the application** – get the same map as the endpoint through the public API:

```php
// $texy is the application's instance, configured by its own rules
// (for untrusted input e.g. Texy\Configurator::safeMode($texy, true);)
$texy->config->emoticons = Texyla\Config::loadEmoticons();
// or from a specific directory: Texyla\Config::loadEmoticons(__DIR__ . '/config')
```

If you render through `Endpoint::render()`, you do not need to deal with the map: the endpoint loads it from the file just as for the preview. The optional `$emoticons` parameter of the constructor and of `render()` (default `null` = load from the file) lets you pass the map directly, symmetrically to `$serverConfig`; `[]` means no emoticons. See [Public API](api.md) and [Endpoint](endpoint.md) for details.

Emoticons are not subject to the server ceiling: the ceiling cannot enforce or restrict them, and the `emoticons` key is not admissible in the ceiling (an invalid ceiling). Whether emoticons are replaced at all is still determined by the `emoticon` syntax in `allowedSyntax`, which the ceiling can restrict; the CSS class of the replacements is determined by the transferred `htmlOutput.emoticonClass` key.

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

Native Texy shapes that the contract does not transfer are normalized by `Config::extract()`: a list entry (`['strong', 'em', 'a' => ['href']]`) becomes a map, and the `'*'` key (global attributes allowed on every element) is dissolved into the attributes of the individual tags; the same applies to `allowedTags` copied into the server ceiling. Client input with `'*'` or a list shape is still rejected. Dissolving `'*'` is faithful for the tags listed in the map; modifiers on generated elements outside the map lose the global attributes.

## `urlPolicy`

The URL scheme policy (`$texy->urlPolicy`) as a separate top-level block:

| Property | Type | Meaning |
|---|---|---|
| `linkSchemes` | `list<string>` | Allowed link schemes, for example `["http", "https", "ftp", "mailto"]`. An empty list = no scheme allowed. |
| `imageSchemes` | `list<string>` | Allowed image schemes, for example `["http", "https"]`. An empty list = no scheme allowed. |

Relative URLs (without a scheme) always pass, regardless of the list – that is how Texy itself behaves.

The contract carries **scheme lists, never a pattern** – no client regex runs on the endpoint, so a client cannot burden it with catastrophic backtracking (ReDoS). A list may contain only schemes from the shared registry `Texyla/config/url-schemes.json` (links: `http`, `https`, `ftp`, `ftps`, `mailto`, `tel`, `sms`, `geo`; images: `http`, `https`); a scheme outside the registry (for example `javascript:`) never passes. Duplicates are deduplicated. An invalid value (not a list of strings, a scheme outside the registry) is not applied, the safe default "no scheme" stays in place, and it is reported as a configuration error in `messages.error`; on the endpoint that means HTTP 422 and HTML may still be available (the same model as other configuration errors, see the [JSON contract](json-contract.md)).

An empty list means **everything forbidden**. A pattern is parsed only in `Config::extract()`, on the trusted side of the application: a host instance pattern in the shape `~scheme:|scheme:~A` (including the `https?:` shorthand, meaning http and https) converts to a scheme list. A pattern of any other shape, or naming a scheme outside the registry, does not convert – `extract()` returns an empty list and adds an `unsupported-url-policy` warning to `warnings`, so the host page does not crash and the developer finds out; the application's own rendering is unaffected, only the preview. This is a structural bound in the same category as `baseIndent` at most 100. A `null` pattern ("no restriction" in Texy, including a default `new Texy()`) naturally converts to an empty list, so the preview allows no schemes; to allow schemes, set a scheme list pattern on the instance. A missing `urlPolicy` block in `Config::apply()` resets to "no scheme", just like a missing `allowedSyntax` and `htmlPolicy`.

`urlPolicy` **is part of the server ceiling**: the `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` section in `texyla-security.json` determines which schemes a given server allows, and the client's list is intersected with it. The client may narrow freely and broaden only up to the server ceiling; broadening past it requires editing the file on the server. When the section (or a list within it) is missing, the shipped default schemes of Texy apply (links `http`, `https`, `ftp`, `mailto`; images `http`, `https`), which the shipped ceiling file also carries. A scheme outside the registry in the ceiling file is an invalid ceiling (a hard error, HTTP 500 at the endpoint). Narrowing by the ceiling is reported with the `SERVER_RESTRICTED_URL_POLICY` warning.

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

**Validation:** Structural only – value types, map and list shapes (an object with numeric keys is not a list), tag names, and `baseIndent` 0–100. Strings Texy repeats into the output have byte-length limits: `headingIdPrefix` and generated classes (`emoticonClass`, `figureClass`, the class maps) 128 B, `linkBaseUrl` and `imageBaseUrl` 512 B, locale quotes 64 B, `oneLetterWords` 256 B, tag names 64 B, and at most 64 `locales`. Without them one huge string inside the request-body cap would multiply the response size; the rendered HTML additionally has a fixed 4 MiB ceiling (see [Endpoint](endpoint.md)). Integer values must be within JavaScript's safe-integer range so PHP and JS accept the same set of numbers. No policy limits: for example, `imageBaseUrl` and `linkBaseUrl` are not checked against any list of allowed addresses.

`htmlOutput` is **not part of the server ceiling**, and the ceiling cannot enforce or restrict it. It is application configuration transferred for preview fidelity, not a security boundary.

## What is not transferred

These items are not in the JSON and never reach the endpoint:

| Item | Why |
|---|---|
| `config.emoticons` | The emoticon map has its own server file, `texyla-emoticons.json`, shared by the endpoint and the application (see “Emoticons” above); it is not transferred through the textarea and the client cannot influence it. |
| `htmlOutput.imageBasePath` | A path on the server disk from which Texy reads image dimensions. It does not belong in the browser and the endpoint does not need it; for images without stated dimensions, the preview may therefore differ from a render in an application that has the path set. |
| `htmlOutput` renderers (`addRenderer()`, the internal `userRenderers`) | Closures – executable code, not serializable. |
| `config.linkResolver` | A closure resolving links by name. |
| `config.directiveHandler` | A closure handling `{{name ...}}` directives. |
| `config.delimitedBlockHandler` | A closure handling `/--type` delimited blocks. |
| Custom syntaxes (`addInlineSyntax()`, `addBlockSyntax()`) | Outside the native syntax registry; dropped with a warning in `extract()`, ignored with a warning in `apply()`. |
| Custom passes and renderers (`addPass()`, custom AST traversals) | Closures and application infrastructure; Texyla has no transfer mechanism for them. |

If the host application uses them, **the preview may differ from the actual rendering**. Emoticons are the exception: they are not transferred, but the endpoint and the application read the same server map, so the preview and the rendering agree on them (provided the application uses `Config::loadEmoticons()` or `Endpoint::render()`). That is a deliberate scope boundary (see “Scope and responsibility” above), not a transfer bug.

## Transfer through the textarea and application at the endpoint

1. The application configures a Texy instance by its own rules.
2. `Texyla\Editor::getAttributes()` prepares the `data-texyla-config` attribute on the textarea from it via `Config::extract()` and `Config::toJson()` (see [Public API](api.md)). The textarea is the **one place of configuration** for the editor: it carries the configuration obtained from Texy and, optionally, the byte limit for the counter (`data-texyla-max-bytes`, see [Editor](editor.md)).
3. JavaScript reads the configuration from the textarea, validates its shape, and sends it to the endpoint in the `texyConfig` field of a contract version 2 request for the preview (without `warnings` and without the byte limit; see [JSON contract](json-contract.md)).
4. The endpoint intersects the configuration with the server ceiling (`Config::constrain()`), applies it via `Config::apply()` to a fresh Texy instance, sets its emoticon map from the server file `texyla-emoticons.json` (or from the `$emoticons` parameter), and renders the text.

The client configuration is input, not a security authority: anyone can send the endpoint a different configuration than the one the application put in the textarea. What is admissible on the server is decided by the server ceiling, not by the textarea.

## Application configuration vs. server ceiling

These are different things and must not be confused:

- The **application configuration** (the blocks above) says what the preview should look like so that it matches the application's render. The application decides it through its Texy instance, and it is transferred through the textarea.
- The **server ceiling** (`texyla-security.json`, or `serverConfig` in the endpoint constructor) says what is admissible on this server and can only narrow the client configuration. See [Security](security.md) for details.
- The **emoticon map** (`texyla-emoticons.json`, or `emoticons` in the endpoint constructor) is neither application configuration transferred through the textarea nor a ceiling: it is a server map shared by the endpoint and the application, one place of configuration for the preview and the rendering alike (see “Emoticons” above).

The ceiling may contain only `allowedSyntax`, `config`, `htmlPolicy`, and `urlPolicy`, and from the `config` block only the original eight keys (`typography`, `hyphenation`, `headingIds`, `mergeLines`, `locale`, `headingTop`, `headingIdPrefix`, `hyphenationWordLimit`). The new `config` keys (`locales`, `headingBalancing`, `headingMoreMeansHigher`) and the `htmlOutput` block cannot be enforced by the ceiling and are invalid in a ceiling file. The same applies to `emoticons`: it is neither a transferred `config` key nor a ceiling key, and the ceiling does not concern the emoticon map at all. The `urlPolicy` section of the ceiling carries scheme lists (`linkSchemes`/`imageSchemes`), not patterns; when it is missing, the shipped default schemes apply. The security boundary is the ceiling over syntax, the original part of `config`, the HTML policy, and URL schemes; the security-relevant `htmlOutput` fields (`linkBaseUrl`/`imageBaseUrl`, generated tags) are additionally checked against the effective policies so they cannot bypass them (see [Security](security.md)).

## Sharing configuration between preview and rendering

For agreement within the scope of the transferable configuration, use `Config::extract()` (from your Texy instance) and the same result for rendering:

```php
// In the application
$texy = new Texy\Texy();
Texy\Configurator::safeMode($texy, true); // for untrusted input; see Security
// ... further settings

// For the preview (through Editor::getAttributes(), or directly)
$config = Texyla\Config::extract($texy);

// For the actual rendering (the endpoint loads the emoticon map from the server file)
$html = (new Texyla\Endpoint())->render($text, $config);

// If you render directly with your own Texy instance, give it the same map as the endpoint:
$texy->config->emoticons = Texyla\Config::loadEmoticons();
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
