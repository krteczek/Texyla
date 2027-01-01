# Public API

The main public API consists of the `Texyla\Editor`, `Texyla\Config`, and `Texyla\Endpoint` classes and the `Texyla\editor()` factory function. Also public are the helper types `Texyla\EndpointRequest`, `Texyla\EndpointException`, and `Texyla\SecurityConfiguration`, and the interfaces and implementations in the `Texyla\Http` namespace (`RequestBodyReader`, `ResponseEmitter`, `RequestContext` and their PHP implementations), which let you replace the endpoint's inputs and outputs. The internal classes marked `@internal` (`ConfigLoader`, `ConfigExtractor`, `ConfigApplier`, `ServerCap`, `ConfigMessages`, `TexyConfigRules`) are not part of the stable API.

## `Texyla\editor(): Editor`

Factory function for creating an `Editor` instance.

```php
$editor = Texyla\editor();
```

## `Texyla\Editor`

Prepares HTML attributes for `<textarea>`.

### `getAttributes(Texy $texy, string $endpoint, string $theme = 'classic', string $assetsBaseUrl = 'texyla', ?string $assetsVersion = null, ?string $language = null, bool $languageSwitch = false, ?array $toolbar = null, ?int $maxBytes = null, ?array $languages = null): array<string, string>`

Returns a map of HTML attribute → value. The values are escaped for the HTML attribute context.

`$assetsVersion` is an optional asset version: it is appended as `?v=…` to the theme CSS, the icons, and the language packages, so that after a theme is modified the browser does not use an old cached copy. In practice, the file modification time (`filemtime`) is passed. An empty string is omitted just like `null`, and no `data-assets-version` attribute is produced.

`$assetsBaseUrl` is a **public URL path** where the host application serves the assets — not a path on disk. It must match the location of `texyla.js`, `themes/`, `lang/`, and `texyla.png` in the document root (the default publish into `public/texyla/` corresponds to `/texyla`).

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,                  // Texy\Texy instance
    '/texyla/texyla-endpoint.php',  // AJAX endpoint URL
    'classic',                      // theme
    '/texyla',                      // public URL path to assets
);
```

Usage in a template:

```php
<textarea name="content" <?php foreach ($attributes as $attr => $value): ?>
    <?= $attr ?>="<?= $value ?>"
<?php endforeach ?>></textarea>
```

**Parameters:**

| Parameter | Type | Meaning |
|---|---|---|
| `$texy` | `Texy\Texy` | Texy instance from which the configuration is extracted |
| `$endpoint` | `string` | URL of the AJAX endpoint (must be publicly accessible) |
| `$theme` | `string` | Theme name (`classic` by default, `light`, `modern`) |
| `$assetsBaseUrl` | `string` | Public URL path to the assets (`themes/`, `lang/`, `texyla.js`, `texyla.png`) |
| `$assetsVersion` | `?string` | Asset version for caching (`?v=…`); `null` and the empty string omit the attribute |
| `$language` | `?string` | Editor UI language: any 2–3 letter code (e.g. `cs`, `en`, `de`), trimmed and lowercased; `null`, the empty string, and whitespace only omit the attribute and the default `en` is used. `cs` and `en` are baked into the editor; for any other code the editor loads the `lang/<code>.json` package from the assets and silently uses English if that fails (see [Editor](editor.md)). Any other shape throws `InvalidArgumentException` |
| `$languageSwitch` | `bool` | Show a language switch button in the toolbar (only `true` adds the attribute) |
| `$toolbar` | `?array` | Optional toolbar map from the published `toolbar.json`; `null` omits the attribute |
| `$maxBytes` | `?int` | The application's database field size in bytes for the editor's byte counter; `null` (the default) shows no counter. A positive integer, otherwise `InvalidArgumentException`. The application passes its field size; the editor counts actual UTF-8 bytes and only warns when the limit is exceeded, enforces nothing, and the limit is not sent to the endpoint (see [Editor](editor.md)). The application may also write the `data-texyla-max-bytes` attribute itself without this parameter. |
| `$languages` | `?array` | List of language codes for the language switch button, for example `['cs', 'en', 'de']`; prepares the `data-lang-list` attribute in that order. Each code is trimmed, lowercased, and must be 2–3 letters, and duplicates are removed; any other shape throws `InvalidArgumentException`. `null` and an empty array omit the attribute, and the switch list is then taken from the `lang/index.json` created by the publish command. List a manually added package here if it was added without publish. |

**Returns:** `array<string, string>` – the attributes `data-texyla`, `data-texyla-config`, `data-endpoint`, `data-theme`, `data-assets-base` and, depending on the parameters, `data-texyla-toolbar`, `data-assets-version`, `data-lang`, `data-lang-switch`, `data-texyla-max-bytes`, `data-lang-list`.

## `Texyla\Config`

Extraction and application of the serializable Texy 4 configuration.

`Config` is the public facade. The implementation is split into internal classes (`ConfigLoader`, `ConfigExtractor`, `ConfigApplier`, `ServerCap`, `ConfigMessages`, `TexyConfigRules`) marked `@internal`; they are not part of the stable API. Always use the `Config` methods.

### `extract(Texy $texy): array`

Extracts the configuration from a Texy instance into a serializable array.

```php
$config = Texyla\Config::extract($texy);
```

Returns:

```php
[
    'allowedSyntax' => ['phrase/strong', 'phrase/em', ...],
    'warnings' => [
        [
            'code' => 'unknown-syntax',
            'message' => 'Syntax "blog/mention" is enabled in your Texy configuration, but Texyla does not know it. It was ignored for security reasons.',
            'syntax' => 'blog/mention',
        ],
    ],
    'config' => ['typography' => true, 'locale' => 'cs', 'locales' => [...], 'headingBalancing' => 'dynamic', ...],
    'htmlPolicy' => ['allowedTags' => [...], 'allowedClasses' => false, ...],
    'urlPolicy' => ['linkSchemes' => [], 'imageSchemes' => []],
    'htmlOutput' => ['indent' => true, 'lineWrap' => 80, ...],
]
```

**Note:** `allowedSyntax` contains **only syntaxes from `valid-syntax-keys.json`**. Other enabled syntaxes (user-defined) are moved to `warnings`. Messages are always in English; the client translates them by code and parameters. `config` contains all serializable properties including `locales` and `headingBalancing` (the string `dynamic`/`fixed`), but **without the `emoticons` map** – that is not transferred and lives in the server file `texyla-emoticons.json` (see `loadEmoticons()` below and [Configuration](configuration.md)); `htmlOutput` all of them except `imageBasePath`. Closures and custom syntaxes/passes/renderers are not transferred (see [Configuration](configuration.md)).

### `apply(Texy $texy, array $config): array`

Applies the configuration to a Texy instance. **Default state: syntaxes and the HTML policy are disabled** (all of `allowedSyntax` is `false`, all of `htmlPolicy` is `false`) and only what is in `$config` is enabled. The `config` and `htmlOutput` blocks are not reset this way: keys missing from them keep the values from the passed Texy instance (with a reused instance, the values from the previous call). `urlPolicy` is reset to “no scheme allowed”, and only schemes from valid scheme lists are enabled. The `emoticons` map is not applied from the configuration at all – it is not a transferred key, and one sent by the client is ignored with a warning as an unknown key; the endpoint sets it from the server file (see `loadEmoticons()` below). Validation is structural only; an invalid `urlPolicy` list (not a list of strings, or a scheme outside the `url-schemes.json` registry) is not applied, “no scheme” stays, and it is reported as an error. The contract carries scheme lists, never a pattern.

```php
$messages = Texyla\Config::apply($texy, $config);
```

**Returns a message structure:**

```php
[
    'error' => [
        ['code' => 'INVALID_ALLOWED_SYNTAX', 'message' => '...'],
    ],
    'warning' => [
        ['code' => 'UNKNOWN_SYNTAX', 'message' => '...'],
    ],
]
```

**Invalid items are not raised as an exception** — they are moved to `error` or `warning` and processing continues. Valid items are applied. An unknown syntax always ends up as an `UNKNOWN_SYNTAX` warning in `warning`.

### `constrain(array $requested, array $server): array`

Intersects the client configuration with the server ceiling. The ceiling has the shape of part of the instance configuration – it may contain only `allowedSyntax`, `config`, `htmlPolicy`, and `urlPolicy`, and from `config` only the original eight keys – and can only **narrow** it, never widen it. The `htmlOutput` block and the new `config` keys (`locales`, `headingBalancing`, `headingMoreMeansHigher`) are not admissible in the ceiling (an invalid ceiling, `InvalidArgumentException`) and the ceiling does not restrict them in any way. The `urlPolicy` section of the ceiling carries scheme lists `linkSchemes`/`imageSchemes`, not patterns; when it is missing, the shipped default schemes apply. The `emoticons` key is likewise not admissible in the ceiling – it is not a transferred `config` key and the ceiling does not concern the emoticon map at all (that has its own server file, see `loadEmoticons()` below). Its purpose is to let the host application determine what is permissible on its server without Texyla making that decision on its behalf.

```php
$result = Texyla\Config::constrain($clientConfig, $serverConfig);
// $result['config'] = the narrowed configuration
// $result['messages'] = restriction messages
```

**Rules:**
- `allowedSyntax` — intersection (the client may only have what the server allows). A key the client did not send at all is not added from the ceiling.
- `config` — the server overrides the client, even if the client omitted the `config` block or sent it invalidly. An invalid shape of the client's `config` block is reported as an `INVALID_TEXY_CONFIG` error in `messages.error`. This applies only to the eight ceiling keys; the other `config` keys stay up to the client.
- `urlPolicy` — intersection of the client's scheme lists with the ceiling's lists (a missing section = the shipped default schemes). A client block that is missing or invalid is not filled in – `apply()` uses "no scheme" and reports an error where applicable.
- `htmlOutput` — the ceiling does not touch it; it passes as the client sent it and is validated by `apply()`.
- `htmlPolicy` — intersection per key. A subkey the client did not send is neither added nor warned about.

**Warnings:** Not every restriction is reported. A removed syntax produces a `SERVER_RESTRICTED_SYNTAX` warning, a changed `htmlPolicy` value a `SERVER_RESTRICTED_HTML_POLICY` warning, and a `urlPolicy` list from which the ceiling removed a scheme a `SERVER_RESTRICTED_URL_POLICY` warning. `SERVER_FORCED_CONFIG`, however, is produced only when the client sent the given `config` key and its value differed from the server's; an omitted key or block is enforced silently.

An invalid ceiling throws `\InvalidArgumentException`.

**Returns:**

```php
[
    'config' => [...],  // the narrowed configuration
    'messages' => [
        'error' => [...],    // e.g. INVALID_TEXY_CONFIG
        'warning' => [...],  // SERVER_RESTRICTED_SYNTAX, SERVER_FORCED_CONFIG, ...
    ],
]
```

### `toJson(array $config): string`

Serializes the configuration to JSON with the flags `JSON_THROW_ON_ERROR`, `JSON_UNESCAPED_SLASHES`, `JSON_UNESCAPED_UNICODE`, and `JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT` for HTML-sensitive characters. Invalid UTF-8 in the input throws a `JsonException`. When inserting the result into an HTML attribute, it is still necessary to perform HTML escaping with `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

### `loadValidSyntaxKeys(): array`

Loads the registry of valid syntaxes from `Texyla/config/valid-syntax-keys.json`. Returns `list<string>`. It serves as the single source of truth for syntax validation. A load error or an invalid file structure throws `\RuntimeException`.

### `loadServerConfig(?string $configDir = null): array`

Loads the server ceiling from `texyla-security.json`. **This is not a cascade through all three sources** — at most one application directory is used:

- If `$configDir` is given (even as an empty string), the `TEXYLA_CONFIG_DIR` constant is not consulted at all. If `$configDir/texyla-security.json` exists, it is used; otherwise (including the empty string) the file bundled with the library is used.
- If `$configDir` is `null` and the `TEXYLA_CONFIG_DIR` constant is defined, it must be a non-empty string (otherwise `\RuntimeException`). If `texyla-security.json` exists in it, it is used; otherwise the bundled file.
- With neither argument nor constant, the bundled `Texyla/config/texyla-security.json` is used. It contains a ceiling, so returning `[]` ("no ceiling") only happens when the file actually used defines no ceiling.

**File shape:** The root must be a JSON object. `{}` means no ceiling, as do `{"serverConfig": null}` and `{"serverConfig": {}}`. A top-level array `[]` is invalid, `"serverConfig": []` is invalid, and an unknown top-level key is an error — an empty array never merges with an empty object.

**Exceptions:** Structural errors (unreadable file, invalid JSON, the wrong shape described above) throw `\RuntimeException` and never silently fall back to another file. Semantic validation of the ceiling values happens later in `constrain()`, which throws `\InvalidArgumentException` for invalid values. In the endpoint, both mean HTTP 500.

**Returns:** `array<string, mixed>` – the server ceiling, or `[]` for no ceiling.

A second server file, `texyla-emoticons.json` with the emoticon map, lives in the same application directory; it is loaded by `loadEmoticons()` below, and the directory lookup is identical for both files.

### `loadEmoticons(?string $configDir = null): array`

Loads the emoticon map from the server file `texyla-emoticons.json`. The map is not part of the configuration transfer (the `config.emoticons` key is not transferred through the textarea and the client cannot influence it); the file is one place of configuration shared by the endpoint for the preview and the host application for its own rendering. The lookup is the same as for `loadServerConfig()` – **it is not a cascade**, at most one application directory is used:

- If `$configDir` is given (even as an empty string), the `TEXYLA_CONFIG_DIR` constant is not consulted at all. If `$configDir/texyla-emoticons.json` exists, it is used; otherwise (including the empty string) the file bundled with the library is used.
- If `$configDir` is `null` and the `TEXYLA_CONFIG_DIR` constant is defined, it must be a non-empty string (otherwise `\RuntimeException`). If `texyla-emoticons.json` exists in it, it is used; otherwise the bundled file.
- With neither argument nor constant, the bundled `Texyla/config/texyla-emoticons.json` is used, with Texy's native map (10 keys).

**File shape:** a bare map of emoticon → replacement, with no wrapper, for example `{":-)": "🙂", ";-)": "😉"}`. Keys and values must be strings. An empty map `{}` is legitimate and means "no emoticons". A root of `[]` instead of an object is invalid, and a key must not be a canonical integer (`"0"`, `"1"`, `"-2"`, …), which PHP would turn into an int key in the array (non-canonical keys such as `"08"` pass).

**Exceptions:** An existing but invalid file (unreadable, bad JSON, `[]` instead of an object, non-string values, a canonical numeric key) throws `\RuntimeException` and never silently falls back to the bundled or an empty map. In the endpoint, this means HTTP 500.

**Returns:** `array<string, string>` – the emoticon map, or `[]` for no emoticons.

**Use in the application** – the same map the endpoint will use for the preview:

```php
// $texy is the application's instance, configured by its own rules
// (for untrusted input e.g. Texy\Configurator::safeMode($texy, true);)
$texy->config->emoticons = Texyla\Config::loadEmoticons();
```

### `loadEndpointContentType(): array`

Loads the Content-Type headers from `Texyla/config/endpoint-content-type.json`. A load error or an invalid structure throws `\RuntimeException`; the loader only checks that the `request` and `response` keys are present and are strings — it does not enforce the exact value.

**Returns:**

```php
[
    'request' => 'application/json; charset=utf-8',
    'response' => 'application/json; charset=utf-8',
]
```

## `Texyla\Endpoint`

HTTP endpoint for the AJAX preview and programmatic rendering.

### `__construct(RequestBodyReader $input = new PhpInputStream(), ResponseEmitter $output = new PhpResponseEmitter(), RequestContext $context = new PhpRequestContext(), ?array $serverConfig = null, ?array $emoticons = null)`

The parameter types are from the `Texyla\Http` namespace.

**Parameters:**

| Parameter | Type | Meaning |
|---|---|---|
| `$input` | `Texyla\Http\RequestBodyReader` | Reads the input (default `Texyla\Http\PhpInputStream`). |
| `$output` | `Texyla\Http\ResponseEmitter` | Sends the response (default `Texyla\Http\PhpResponseEmitter`). |
| `$context` | `Texyla\Http\RequestContext` | HTTP context (default `Texyla\Http\PhpRequestContext`). |
| `$serverConfig` | `?array` | Server ceiling (default `null` → loaded from `texyla-security.json`). |
| `$emoticons` | `?array` | Emoticon map `array<string, string>` (default `null` → loaded from `texyla-emoticons.json`). |

**Note:** `$serverConfig` and `$emoticons` both take precedence over their file and behave symmetrically. For `$serverConfig`, `[]` means "no ceiling" (except `urlPolicy`, where the shipped default schemes still apply); for `$emoticons`, `[]` means "no emoticons".

### `handle(): void`

Processes an **HTTP request** and sends a JSON response. Call it **only from an HTTP script** (e.g. the generated `texyla-endpoint.php`, which first loads the autoloader and defines the security constants — a bare `(new Texyla\Endpoint())->handle();` without them does not work).

**Behavior:**
1. Checks the security constants (see below) → `500` when one is missing or invalid, before the method check.
2. Checks the method (POST) → `405` for any other.
3. Checks the Content-Type against the `request` value from `endpoint-content-type.json` → `415` for any other.
4. Reads the input (max `TEXYLA_MAX_REQUEST_SIZE` bytes) → `413` when exceeded.
5. Parses the JSON and checks the basic request, including the contract version (2) → `400` on error. There is no separate text-length limit; input size is guarded by the body limit.
6. Renders the text through Texy 4 – taking the emoticon map from the `$emoticons` parameter, otherwise from the server file `texyla-emoticons.json` (an invalid existing file means HTTP `500`, never a silent fallback) – checks the rendered HTML against the fixed 4 MiB ceiling (`Endpoint::MAX_OUTPUT_BYTES`, over it HTTP `413` with the `OUTPUT_TOO_LARGE` code), and sends the JSON response (see `json-contract.md`); a non-empty `messages.error` means HTTP `422`, warnings alone `200`.

**Note:** `handle()` reads `php://input`, checks `$_SERVER`, and sends headers. **Do not call it from a PHP application** — use `render()` for that.

### `render(string $text, array $texyConfig, ?array $serverConfig = null, ?array $emoticons = null): string`

Public method for **server-side rendering** with the same configuration the preview uses. Call it from a **PHP application** (outside the HTTP context).

```php
// PHP application
$html = (new Texyla\Endpoint())->render($text, $config);
$html = (new Texyla\Endpoint())->render($text, $config, []);           // no ceiling (urlPolicy: shipped default schemes)
$html = (new Texyla\Endpoint())->render($text, $config, $otherCeiling); // custom ceiling for this call only
```

**Notes:**
- `render()` does not use HTTP — it takes text and configuration and returns HTML.
- The third parameter `$serverConfig` takes precedence over the constructor and the file: `[]` disables the ceiling for this call, `null` uses the ceiling from the constructor, or from the file.
- The fourth parameter `$emoticons` behaves symmetrically for the emoticon map: a passed map takes precedence over the constructor and the file, `[]` means no emoticons for this call, and `null` uses the map from the constructor, or from the `texyla-emoticons.json` file.
- It does not check the security constants or the input size limits — those apply only to `handle()`. The 4 MiB output ceiling does apply to `render()` too: HTML over it throws an `EndpointException` with the `OUTPUT_TOO_LARGE` code.
- It discards the messages from ceiling restriction and configuration application; it returns only the HTML. Exceptions (invalid ceiling, broken ceiling or emoticons file, Texy error) propagate to the caller.
- Empty text (including whitespace only) returns empty HTML without running Texy.

## File placement

The PHP files in `Texyla/PHP/` contain only class definitions and no code that would run on direct loading. The protection is placement: the library is loaded through `vendor/autoload.php` outside the webroot, and only the entry scripts (`public/texyla/texyla-endpoint.php`) and static assets are public. Older versions required the `TEXYLA_ENTRY` constant; it is no longer checked and an existing `define('TEXYLA_ENTRY', true)` can be removed.

## Security configuration

The endpoint uses these constants. **Both are required** and must be defined before `handle()` is used:

| Constant | Type | Meaning |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int` | Max size of the whole HTTP body in bytes, `1 <= value < PHP_INT_MAX`. The generated endpoint defines 160 KiB = 163840 B. There is no separate text-length limit; the rendered HTML has a fixed 4 MiB ceiling (`Endpoint::MAX_OUTPUT_BYTES`, code `OUTPUT_TOO_LARGE`). |
| `TEXYLA_LOG_ERRORS` | `bool` | Whether to log internal errors through `error_log()`. |

The former `TEXYLA_MAX_INPUT_LENGTH` is neither required nor read since contract version 2; an older generated endpoint defining it keeps working and the definition can be removed.

**Note:** The constants are checked first, before the method and the Content-Type: a missing or invalid constant (including `TEXYLA_LOG_ERRORS`) means HTTP 500, even for a non-POST request. A failure to load the security configuration is always logged, regardless of `TEXYLA_LOG_ERRORS`; other internal errors are logged only when `TEXYLA_LOG_ERRORS = true`.

## Server ceiling (optional)

The instance configuration is sent by the client, because the endpoint does not know the host application's context. The server must still be able to determine what is permissible on it. That is what the **server ceiling** is for: an array in the shape of part of the instance configuration (only `allowedSyntax`, `config`, `htmlPolicy`, and `urlPolicy`). The application configuration is decided by the application through its Texy instance and transferred through the textarea; the ceiling is separate from it and contains neither the `htmlOutput` block nor the new `config` keys (see [Configuration](configuration.md)).

The ceiling is loaded by `Texyla\Config::loadServerConfig(?string $configDir = null)`; the exact rules for file selection, the `{}` vs. `[]` shape, and exceptions are described in the `loadServerConfig()` section above. In short: the application directory is determined either by the argument or by the `TEXYLA_CONFIG_DIR` constant (not by both in sequence); if the file is missing there, the bundled one is used; if it exists and is broken, the endpoint returns HTTP 500 — the security policy must never silently change into a different one.

`texyla-emoticons.json` with the emoticon map (a bare map `{":-)": "🙂", ...}`; the bundled file contains Texy's native map) lives in the same directory. It is part of neither the ceiling nor the configuration transfer: the ceiling does not concern emoticons and the `emoticons` key is not admissible in it. The map is loaded by `Texyla\Config::loadEmoticons(?string $configDir = null)` with the same directory lookup; a missing file means the bundled map, an empty map `{}` no emoticons, and an invalid existing file a `RuntimeException`, HTTP 500 in the endpoint, with no silent fallback. The application loads the same map through `loadEmoticons()` for its own rendering, so the preview and the rendering share one place of configuration. See the `loadEmoticons()` section above and [Security](security.md) for details.

**Example `texyla-security.json`:**

```json
{
    "serverConfig": {
        "allowedSyntax": [
            "phrase/strong",
            "phrase/em",
            "heading/surrounded",
            "heading/underlined"
        ]
    }
}
```

The file bundled with Texyla contains a sensible default ceiling: common formatting, links, lists, tables, images, and code blocks yes; raw HTML (`html/tag`, `block/html`) and `script` no.

**Rules:**
- The ceiling can only **narrow**, never widen (intersection, not merge).
- Whatever the ceiling does not mention stays up to the client.
- An `allowedSyntax` key or an `htmlPolicy` subkey the client did not send at all is neither added from the ceiling nor warned about.
- For `config`, the server value overrides the client's and is always enforced, even if the client omitted the `config` block or sent it invalidly. The ceiling may enforce only the original eight `config` keys; `htmlOutput`, the new `config` keys, and `emoticons` are invalid in the ceiling, and the `urlPolicy` section may carry only scheme lists from the registry.
- Warnings are produced only for actually removed syntaxes and changed values; enforcing an omitted `config` key is silent (see the `constrain()` section for details).
- An invalid ceiling is a deployment error: a structural file error is a `RuntimeException`, invalid values an `InvalidArgumentException` from `constrain()` — both mean HTTP 500 in the endpoint.

**The constructor takes precedence over the file:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                           // ceiling from texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();           // no ceiling (urlPolicy: shipped default schemes)
(new Texyla\Endpoint(serverConfig: $otherCeiling))->handle(); // custom ceiling
(new Texyla\Endpoint(emoticons: []))->handle();              // no emoticons
(new Texyla\Endpoint(emoticons: [':-)' => '🙂']))->handle();  // custom emoticon map

// Programmatic call (PHP application)
$html = (new Texyla\Endpoint())->render($text, $config);                           // ceiling from texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);           // no ceiling (urlPolicy: shipped default schemes)
$html = (new Texyla\Endpoint(serverConfig: $otherCeiling))->render($text, $config); // custom ceiling
$html = (new Texyla\Endpoint())->render($text, $config, []);                       // no ceiling for this call only (urlPolicy: shipped default schemes)
```

**Note:** `handle()` is for HTTP, `render()` for programmatic calls.

## JavaScript API (`window.Texyla`)

After loading `texyla.js`, a global `window.Texyla` object is available:

| Method | Meaning |
|---|---|
| `version` | Library version. |
| `init(textarea, options?)` | Initializes an editor over one textarea, returns the instance. |
| `initAll(root?, options?)` | Initializes all editors under the root (default `document`), returns an array of instances. |
| `getInstance(textarea)` | The instance for a textarea, or `null`. |
| `getInstances()` | All active instances. |
| `destroy(textarea)` | Terminates the instance over a textarea and restores its original state. Idempotent. |
| `destroyAll()` | Terminates all active instances. |
| `getGlobalErrors()` / `clearGlobalErrors()` | Global library errors (e.g. from `initAll()`). |

An editor instance (`TexylaEditor`) has the methods `getValue()`, `setValue(text)`, `focus()`, `refreshPreview()`, `getElement()`, `getErrors()`, `addError(...)`, `clearErrors()`, `getLanguage()`, `setLanguage(language)`, and `destroy()`. `setLanguage()` accepts any valid language code; for a language other than the baked-in `cs`/`en` it loads the `lang/<code>.json` package and silently falls back to English if that fails (see [Editor](editor.md)).

`destroy()` is meant for dynamically generated textareas in interactive UIs: it closes dialogs and the preview, cancels in-flight requests, removes its own DOM, and returns the textarea to its original place with its content preserved, so it can be initialized again. The detailed lifecycle contract is described in `lifecycle.md`.
