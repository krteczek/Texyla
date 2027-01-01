# Security

Texyla is an editor and preview for the basic native Texy! 4 syntax. **It is not a security filter** — safe HTML processing is provided by Texy and its HTML policy. Texyla only passes configuration through and displays the result. It does not support the host application's own extensions or callbacks (see [Configuration](configuration.md)).

The source text is what gets stored in the database, and the application generates HTML from it when rendering. The safety of storage and publishing is the application's concern; the endpoint exists for the preview and does not guarantee the safety of stored or published HTML.

## Division of responsibilities

| Layer | Responsibility |
|---|---|
| **Web server / hosting** | DoS/DDoS protection, rate limiting, TLS. |
| **PHP (Texy)** | Safe text processing, HTML policy, Safe Mode. |
| **Texyla (PHP endpoint)** | Input limits, configuration validation, server ceiling. |
| **Texyla (JS)** | UI, preview, disabling buttons during a request. |
| **Host application** | Authentication, CSRF, rate limiting, authorization. |

**Texyla does not replace the host application's security layer.** Authentication, CSRF, and rate limiting must be provided by the application that uses Texyla.

## Security configuration

The Endpoint uses the following constants. **Both are required** and must be defined before use:

| Constant | Type and range | Meaning |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int`, `1 <= value < PHP_INT_MAX` | Maximum size of the entire HTTP body in bytes. The generated endpoint defines 80 KiB = 81920 B. There is no separate text-length limit; the rendered HTML has a fixed 4 MiB ceiling (`Endpoint::MAX_OUTPUT_BYTES`). |
| `TEXYLA_LOG_ERRORS` | `bool` | Whether to log errors via `error_log()`. |

The former `TEXYLA_MAX_INPUT_LENGTH` is neither required nor read since contract version 2, and the `INPUT_TOO_LARGE` code no longer occurs; an older generated endpoint defining it keeps working and the definition can be removed.

A missing constant, a wrong type, or a value outside the range means HTTP 500. This is intentional — the security policy must never silently change to another one. A failure to load the security configuration is logged **always**, even when `TEXYLA_LOG_ERRORS` is `false` or not defined at all.

The constants are checked first, before the method and the Content-Type: a missing constant together with a GET request therefore returns 500, not 405.

**Example definition** (in `texyla-endpoint.php` or the entry script):

```php
define('TEXYLA_MAX_REQUEST_SIZE', 81920);
define('TEXYLA_LOG_ERRORS', false);
```

## Server ceiling

The client sends the instance configuration because the endpoint does not know the host application's context. The configuration is decided by the application through its Texy instance and transferred through the textarea; the client can modify it, though, so the server must be able to determine what is permissible on it. This is what the **server ceiling** is for: an array in the shape of part of the instance configuration. The application configuration and the ceiling are separate things – the first says what the preview should look like, the second what is admissible on the server (see [Configuration](configuration.md)).

The ceiling may contain only `allowedSyntax`, `config`, `htmlPolicy`, and `urlPolicy`, and from `config` only the original eight keys (`typography`, `hyphenation`, `headingIds`, `mergeLines`, `locale`, `headingTop`, `headingIdPrefix`, `hyphenationWordLimit`). The new `config` keys (`locales`, `headingBalancing`, `headingMoreMeansHigher`) and the `htmlOutput` block are not admissible in the ceiling – their presence is an invalid ceiling (HTTP 500); the ceiling does not force their values (the security-relevant `htmlOutput` fields are only checked against the effective policies, see below). The `emoticons` key is likewise not admissible in the ceiling: the emoticon map is not a transferred `config` key, the ceiling does not concern it at all, and it has its own server file, `texyla-emoticons.json` (see “Emoticons” below), so the client cannot influence it at all. The `urlPolicy` section of the ceiling carries scheme lists (`linkSchemes`/`imageSchemes`), not patterns; when it is missing, the shipped default schemes apply (links `http`, `https`, `ftp`, `mailto`; images `http`, `https`). The security boundary is the ceiling over syntax, the original part of `config`, the HTML policy, and URL schemes. The `htmlOutput` block is not part of the ceiling, but its security-relevant fields are checked: `linkBaseUrl`/`imageBaseUrl` must not carry a scheme the effective `urlPolicy` forbids (a relative base is fine, a protocol-relative `//host` is not — an absolute base must name its scheme), a generated tag from `phraseTags`/`figureTag`/`imageParagraphTag` must be on the structural allowlist for its field (phrase and presentation tags; `script`, `form`, custom elements and the like never pass), and generated classes (`emoticonClass`, `figureClass`, the class maps) must satisfy the ceiling's `allowedClasses` when the ceiling names it. Otherwise `htmlOutput` would bypass the policies — Texy prepends the base only after checking the URL and never consults `htmlPolicy` for generated tags or classes. A restricted value is replaced by the Texy default and reported with the `SERVER_RESTRICTED_HTML_OUTPUT` warning.

The ceiling is loaded by `Texyla\Config::loadServerConfig(?string $configDir = null)`. It is not a cascade that tries every source: **one** application directory is used — either `$configDir` passed as the argument or, only when the argument is `null`, the directory from the `TEXYLA_CONFIG_DIR` constant. An empty string `''` as `$configDir` suppresses the constant and no application directory is used. `Endpoint` does not pass the argument, so for `new Endpoint()` the constant decides.

`texyla-security.json` is looked up in the chosen directory:

- If the file **exists**, it is used. If it is broken (invalid JSON or structure), the Endpoint returns HTTP 500 – the security policy must never silently change to another one.
- If the file **does not exist** (or no application directory is determined), the file shipped with the library, `Texyla/config/texyla-security.json`, is used. A missing file therefore does not mean "no ceiling", but the shipped default ceiling.

The host application defines the application directory in its entry script:

```php
define('TEXYLA_CONFIG_DIR', __DIR__ . '/config');
// Texyla then looks for {TEXYLA_CONFIG_DIR}/texyla-security.json
// and, in the same directory, {TEXYLA_CONFIG_DIR}/texyla-emoticons.json
```

To use a different directory than `TEXYLA_CONFIG_DIR` for a specific endpoint, load the ceiling and the emoticon map yourself and pass them through `serverConfig` and `emoticons`:

```php
(new Texyla\Endpoint(
    serverConfig: Texyla\Config::loadServerConfig(__DIR__ . '/../config'),
    emoticons: Texyla\Config::loadEmoticons(__DIR__ . '/../config'),
))->handle();
```

Note: this reads the files when the `Endpoint` is constructed, outside `handle()`. A broken file therefore throws a `RuntimeException` before `handle()` can catch it and return a JSON 500 error. The `TEXYLA_CONFIG_DIR` constant is read only inside `handle()`, which makes it the better choice for normal use.

**File shape:** the root must be a JSON object. `{}` means "no ceiling", as do a missing `serverConfig`, `"serverConfig": null`, or `"serverConfig": {}`. By contrast, `[]` as the root and `"serverConfig": []` are invalid, and an unknown top-level key is an error. Structural file errors (invalid JSON, wrong shape) throw a `RuntimeException`, semantically invalid ceiling values an `InvalidArgumentException`; in `handle()` both end up as HTTP 500.

The loaded ceiling is cached within the process by file path (as are the emoticon map, the valid-syntax registry, and the endpoint Content-Type). In long-running workers, a change to `texyla-security.json` or `texyla-emoticons.json` therefore only takes effect after the workers restart or reload.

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

The file shipped with Texyla contains a reasonable default ceiling. Allowed are common blocks (code, comment, div, pre, text, texysource, blockquote, fenced-code, figure, headings, horizontal rule), lists, tables, images, links, emoticons, and phrases including `phrase/span` and `phrase/notexy`. Raw HTML (`html/tag`, `block/html`, `html/comment`, `html/entity`) and `script` are not allowed, and `htmlPolicy` has `allowedTags`, `allowedClasses`, and `allowedStyles` all set to `false`.

**Rules:**
- The ceiling can only **narrow**, never widen (intersection, not merge).
- What the ceiling does not mention remains up to the client.
- An `allowedSyntax` or `htmlPolicy` key the client did not send at all is not filled in by the ceiling; missing `htmlPolicy` subkeys are not filled in either.
- For `config`, the server value overrides the client value and is always enforced, even if the client omitted the `config` block or sent it invalidly. This applies only to the eight ceiling keys; the other `config` keys and the `htmlOutput` block stay up to the client and are validated structurally only, apart from the security-relevant `htmlOutput` fields checked against the effective policies. The `urlPolicy` schemes are intersected with the ceiling's lists (a missing section = the shipped default schemes). The emoticon map is not up to the client at all – it comes from the server file (see “Emoticons” below).
- Restrictions are reported with a warning, but not every one: `SERVER_RESTRICTED_SYNTAX` is issued for each removed syntax and `SERVER_RESTRICTED_HTML_POLICY` for each subkey actually narrowed and `SERVER_RESTRICTED_URL_POLICY` for each pattern the ceiling removed a scheme from and `SERVER_RESTRICTED_HTML_OUTPUT` for each security-relevant `htmlOutput` field restricted by the effective policies, while `SERVER_FORCED_CONFIG` only when the client sent the key and its value differed. An omitted block or key is enforced silently, without a warning.
- An invalid ceiling is a deployment error: `InvalidArgumentException` → HTTP 500.

**The constructor takes precedence over the file:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                        // ceiling from texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // no ceiling (urlPolicy: shipped default schemes)
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // custom ceiling
(new Texyla\Endpoint(emoticons: []))->handle();            // no emoticons
(new Texyla\Endpoint(emoticons: $customMap))->handle();    // custom emoticon map

// Programmatic call (PHP application)
$html = (new Texyla\Endpoint())->render($text, $config);                        // ceiling from texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);        // no ceiling (urlPolicy: shipped default schemes)
$html = (new Texyla\Endpoint(serverConfig: $jinyStrop))->render($text, $config); // custom ceiling
$html = (new Texyla\Endpoint())->render($text, $config, null, []);                 // no emoticons for this call only
```

**Note:** `handle()` is for HTTP, `render()` for programmatic calls. Both use `getServerConfig()` (if `serverConfig` is not given in the constructor, it is loaded from `texyla-security.json`) and the emoticon map from the `emoticons` parameter, otherwise from `texyla-emoticons.json`.

## Emoticons (`texyla-emoticons.json`)

Next to the ceiling file, in the same external directory, lives a second server file, `texyla-emoticons.json`, with the emoticon map. Both files are looked up the same way (the directory from the `$configDir` argument, otherwise from the `TEXYLA_CONFIG_DIR` constant, otherwise the bundled file in `Texyla/config/`), but they have different purposes and must not be confused:

| | `texyla-security.json` | `texyla-emoticons.json` |
|---|---|---|
| Purpose | The server ceiling: what is admissible on the server; only narrows the client configuration | The emoticon → replacement map shared by the endpoint (preview) and the application (rendering) |
| Shape | An object with a `serverConfig` key | A bare map, for example `{":-)": "🙂", ";-)": "😉"}` |
| Bundled file | A reasonable default ceiling (see above) | Texy's native map, 10 keys (`:-)`, `:-(`, `;-)`, `:-D`, `8-O`, `8-)`, `:-?`, `:-x`, `:-P`, `:-|`) |
| File missing in the application directory | The bundled ceiling | The bundled map |
| `{}` | No ceiling | No emoticons (a legitimate choice) |
| Invalid existing file | `RuntimeException` / `InvalidArgumentException`, HTTP 500 in the endpoint | `RuntimeException`, HTTP 500 in the endpoint |
| Public API | `Config::loadServerConfig()` | `Config::loadEmoticons()` |
| Endpoint parameter | `$serverConfig` | `$emoticons` |

The emoticon map **is not part of the configuration transfer**: the `config.emoticons` key is not transferred through the textarea, is not sent to the endpoint, and the client cannot influence it or foist replacements. The file is **one place of configuration** for the preview and the rendering alike – the endpoint loads the map from it itself and the application loads the same map through `Config::loadEmoticons()`:

```php
// $texy is the application's instance, configured by its own rules
// (for untrusted input e.g. Texy\Configurator::safeMode($texy, true);)
$texy->config->emoticons = Texyla\Config::loadEmoticons();
// or from a specific directory: Texyla\Config::loadEmoticons(__DIR__ . '/config')
```

If you render through `Endpoint::render()`, the endpoint loads the map just as for the preview; the optional `$emoticons` parameter of the constructor and of `render()` (default `null` = load from the file, `[]` = no emoticons) is symmetric to `$serverConfig`.

**Example of a custom `texyla-emoticons.json`** (in the directory from `TEXYLA_CONFIG_DIR`, outside the webroot):

```json
{
    ":-)": "🙂",
    ":-(": "☹",
    ";-)": "😉",
    "<3": "❤️"
}
```

**Rules:**

- Keys and values must be strings. The root must be a JSON object; `[]` instead of an object is invalid, and an empty array never merges with an empty map `{}`.
- A key must not be a canonical integer (`"0"`, `"1"`, `"-2"`, …), which PHP would turn into an int key in the array and Texy would fail while rendering; non-canonical keys such as `"08"` pass.
- An existing but invalid file (bad JSON, `[]` instead of an object, non-string values, a canonical numeric key) is a deployment error: `Config::loadEmoticons()` throws a `RuntimeException` and the endpoint returns HTTP 500. It never silently falls back to the bundled map or to an empty map.
- The loaded map is cached within the process by file path; in long-running workers, a change to the file only takes effect after the workers restart or reload.
- The ceiling does not concern emoticons: it cannot enforce or restrict the map, and the `emoticons` key is not admissible in the ceiling (an invalid ceiling, HTTP 500). Whether emoticons are replaced at all is determined by the `emoticon` syntax in `allowedSyntax`, which the ceiling can restrict.

## HTML policy

HTML output safety is provided by **Texy** through `htmlPolicy`. Texyla only passes the configuration through.

- `allowedTags` — allowed HTML tags and attributes.
- `allowedClasses` — allowed CSS classes.
- `allowedStyles` — allowed inline styles.

**Recommended default:** `allowedTags: false`, `allowedClasses: false`, `allowedStyles: false` (no HTML). The shipped ceiling already has it set this way.

**Note:** If the host allows `allowedTags: true`, it allows **all** HTML tags (including `<script>`). That is **dangerous** — the host should list the allowed tags explicitly.

For untrusted input Texy offers the `Texy\Configurator::safeMode($texy)` preset: it restricts raw HTML to safe tags and attributes, disables classes and styles, allows only the http/https/ftp/mailto schemes (http/https for images), turns on `rel="nofollow"`, and disables link definitions and HTML comments; without the second argument it also disables images and figures, `safeMode($texy, true)` keeps them. It is not the same as the recommended `allowedTags: false` above — it still allows a limited set of raw tags, which the shipped ceiling forbids in the preview altogether. A default `new Texy()` without Safe Mode, by contrast, allows raw HTML including `<script>` and `javascript:` links; the ceiling hides that in the preview, but rendering the stored text in the application does not.

For `urlPolicy` the same holds in a stricter form, because Texyla may run in public places too: the contract carries scheme lists, never a pattern, so no client regex runs on the endpoint. The endpoint validates the list against the shared `url-schemes.json` registry, intersects it with the server ceiling's scheme lists, and builds the pattern for Texy itself. A client can therefore neither bypass the scheme restriction (an empty list means no scheme, not no restriction) nor burden the endpoint with a catastrophic regex (ReDoS). Broadening the allowed schemes past the ceiling requires editing `texyla-security.json` on the server.

## XSS protection

The **preview** displays HTML from the endpoint via `innerHTML`. That is safe **only** if:
1. The server ceiling forbids `html/tag`, `block/html`, and `script`.
2. Or `htmlPolicy` is set so that no dangerous tags get through.

**If the host allows HTML**, it must ensure the allowed tags are safe (no `<script>`, `onclick`, etc.).

**Note:** The preview in `innerHTML` is **self-XSS** — an attacker can foist HTML on themselves. A real risk arises if the preview is shown to **another user** (e.g. moderation). In that case the host must ensure the HTML is safe (through `htmlPolicy` or the server ceiling).

## Content-Type and method

The Endpoint requires:

- **Method:** `POST` (otherwise `405`).
- **Content-Type:** `application/json; charset=utf-8` (exactly, otherwise `415`).

The security constants are checked before both of these (see above).

**Response headers:**
- `Content-Type: application/json; charset=utf-8`
- `X-Content-Type-Options: nosniff`
- `Cache-Control: no-store`

## Logging

- Errors are logged via `error_log()` with the `[TEXYLA][ERROR]` prefix.
- Logging can be turned off with `TEXYLA_LOG_ERRORS`.
- **The client never receives internal details** (exception text, paths, stack trace).
- When loading the security configuration fails (missing or invalid constants), it is always logged, regardless of `TEXYLA_LOG_ERRORS`.
- Ordinary request rejections (400, 405, 413, 415) are not logged. Internal errors (500) and the internal detail of a Texy error are logged if `TEXYLA_LOG_ERRORS` is `true`.
- Warnings from `Config::apply()` are **not logged** — they go into `messages.warning` in the response.

## Input and output limits

The Endpoint has two size limits:

- `TEXYLA_MAX_REQUEST_SIZE` — maximum size of the entire HTTP body in bytes, i.e. the JSON including the text and configuration. The generated endpoint defines 80 KiB = 81920 B. The limit is also a memory limit: Texy processing of dense markup costs roughly 1 MB of peak memory per 1 KB of input (80 KiB of list or table markup peaks around 90 MiB), so the 80 KiB default fits the common `memory_limit=128M`, but the headroom is not large: roughly 36 MB of the 128M remains, and a heavier host application can consume that itself. With a heavy application, lower the limit or raise `memory_limit`. Raising the limit requires raising `memory_limit` in proportion (about 1 MB per extra KB), otherwise a request at the cap dies with a memory-exhaustion fatal error before the output ceiling is even checked.
- `Endpoint::MAX_OUTPUT_BYTES` — a fixed 4 MiB ceiling on the rendered HTML. Over it the endpoint answers HTTP 413 with the `OUTPUT_TOO_LARGE` code and `html: null`. Configuration strings repeated into the output have their own length limits (`headingIdPrefix` and generated classes 128 B, `linkBaseUrl`/`imageBaseUrl` 512 B, quotes 64 B) so the peak memory while rendering stays proportionate, and the client reads the response in chunks under a 9 MiB ceiling.

There is no separate text-length limit and `TEXYLA_MAX_INPUT_LENGTH` is not used. The user-facing limit – the application's database field size – belongs on the textarea (`data-texyla-max-bytes`) for the editor's byte counter; the counter only warns, the limit is not sent to the endpoint, and the endpoint does not enforce it. The textarea is the one place of configuration: it carries the configuration from Texy and, optionally, the byte limit.

The endpoint limit protects only the preview. The same Texy then runs in the application when stored text is displayed, and its memory grows with markup density (roughly 1 MB per 1 KB of dense input), so the application must also check the text length on the server when saving — the editor's byte counter only warns and a client can bypass it. Otherwise one dense stored text can crash the page on every display, even though the preview in the editor passed.

**Note:** Reading the input is bounded — `PhpInputStream::read()` reads only `maxRequestSize + 1` bytes. If the input is larger, the Endpoint returns `413` without reading the whole body.

## What Texyla does not handle

- **Authentication** — the host application must provide it.
- **CSRF** — the host application must provide it.
- **Rate limiting** — the host application (or the web server) must provide it.
- **DoS/DDoS protection** — the web server/hosting must provide it.
- **Encryption** — the web server must provide it (TLS).

## CSRF and authentication — host checklist

The preview endpoint is a POST endpoint like any other; Texyla adds no
mechanism of its own to it. Before deploying, go through:

- [ ] **Authentication and authorization** — expose the endpoint only to
  users who may edit; a public preview (e.g. guest comments) is a
  deliberate decision with a strict server ceiling.
- [ ] **CSRF token** — verify your application's token in a request
  header (e.g. `X-CSRF-Token`) before calling the endpoint; a custom
  entry script instead of the generated one is meant for this.
- [ ] **Cookie `SameSite`** — set the session cookie to `Lax` or
  `Strict` so the browser does not send it with a cross-site POST.
- [ ] **`Origin`/`Referer` check** — as a second layer, reject requests
  whose `Origin` does not match your site.
- [ ] **Rate limiting** — limit previews per user/IP in the application
  or on the web server (e.g. nginx `limit_req` on the endpoint path);
  the preview fires on every click, so size the limit accordingly, not
  like a regular form.

## Deployment recommendations

1. **Define the security constants** in `texyla-endpoint.php` (or the entry script) – the generated endpoint already contains the default body limit of 81920 B. After updating the library, run `publish` so that the JavaScript and the endpoint stay on the same contract version; a modified endpoint is not overwritten, the new version appears as `*.new`, and you must merge it.
2. **Define the server ceiling** in `texyla-security.json` (or via `TEXYLA_CONFIG_DIR`); if you want a custom emoticon map, put `texyla-emoticons.json` in the same directory too (without it, the bundled native Texy map applies). After changing either file under a long-running worker, restart or reload the workers — the loaded values are cached by file path.
3. **Provide authentication and CSRF** at the application level.
4. **Limit the rate** at the web server or application level.
5. **Use HTTPS**.
6. **Update Texy regularly** (security patches).
7. **Check `htmlPolicy`** — allow only safe tags.
8. **Set `TEXYLA_LOG_ERRORS`** as needed (`true` or `false` in production, per your conventions).

## Security audit — closed items

The following items were audited and are resolved:

| # | Area | Status |
|---|---|---|
| 1 | Input and output size limits | ✅ Resolved — a request-body limit (`TEXYLA_MAX_REQUEST_SIZE`, 81920 B by default) and a 4 MiB ceiling on the rendered HTML (`OUTPUT_TOO_LARGE`, HTTP 413); the text is not truncated, the request is rejected. The separate text-length limit was removed. |
| 2 | Error logging (`error_log()`, prefix, disabling) | ✅ Resolved. |
| 3 | HTML policy per editor | ✅ Resolved — the configuration is part of the request. |
| 4 | Message structure in JSON (`messages.error`, `messages.warning`) | ✅ Resolved. |
| 5 | HTTP request size limit (`maxRequestSize`) | ✅ Resolved — reading is bounded and the limit covers the text and the configuration. |
| 6 | Repeated preview submission (button disabling) | ✅ Resolved — the JS disables the button during the request. |
| 7 | DoS / DDoS (division of responsibilities) | ✅ Resolved — see the table above. |
| 8 | Endpoint HTTP statuses and responses | ✅ Resolved — see `json-contract.md`. |
