# Security

Texyla is an editor and preview for Texy 4. **It is not a security filter** — safe HTML processing is provided by Texy and its Safe Mode. Texyla only passes configuration through and displays the result.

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

The Endpoint uses the following constants. **All three are required** and must be defined before use:

| Constant | Type and range | Meaning |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int`, `1 <= value < PHP_INT_MAX` | Maximum size of the entire HTTP body in bytes. |
| `TEXYLA_MAX_INPUT_LENGTH` | `int`, `value >= 1` | Maximum text length in Unicode code points (not graphemes). |
| `TEXYLA_LOG_ERRORS` | `bool` | Whether to log errors via `error_log()`. |

A missing constant, a wrong type, or a value outside the range means HTTP 500. This is intentional — the security policy must never silently change to another one. A failure to load the security configuration is logged **always**, even when `TEXYLA_LOG_ERRORS` is `false` or not defined at all.

The constants are checked first, before the method and the Content-Type: a missing constant together with a GET request therefore returns 500, not 405.

**Example definition** (in `texyla-endpoint.php` or the entry script):

```php
define('TEXYLA_MAX_INPUT_LENGTH', 65536);
define('TEXYLA_MAX_REQUEST_SIZE', 1048576);
define('TEXYLA_LOG_ERRORS', false);
```

## Server ceiling

The client sends the instance configuration because the endpoint does not know the host application's context. However, the server must be able to determine what is permissible on it. This is what the **server ceiling** is for: an array with the same shape as the instance configuration.

The ceiling is loaded by `Texyla\Config::loadServerConfig(?string $configDir = null)`. It is not a cascade that tries every source: **one** application directory is used — either `$configDir` passed as the argument or, only when the argument is `null`, the directory from the `TEXYLA_CONFIG_DIR` constant. An empty string `''` as `$configDir` suppresses the constant and no application directory is used. `Endpoint` does not pass the argument, so for `new Endpoint()` the constant decides.

`texyla-security.json` is looked up in the chosen directory:

- If the file **exists**, it is used. If it is broken (invalid JSON or structure), the Endpoint returns HTTP 500 – the security policy must never silently change to another one.
- If the file **does not exist** (or no application directory is determined), the file shipped with the library, `Texyla/config/texyla-security.json`, is used. A missing file therefore does not mean "no ceiling", but the shipped default ceiling.

The host application defines the application directory in its entry script:

```php
define('TEXYLA_CONFIG_DIR', __DIR__ . '/config');
// Texyla then looks for {TEXYLA_CONFIG_DIR}/texyla-security.json
```

To use a different directory than `TEXYLA_CONFIG_DIR` for a specific endpoint, load the ceiling yourself and pass it through `serverConfig`:

```php
(new Texyla\Endpoint(
    serverConfig: Texyla\Config::loadServerConfig(__DIR__ . '/../config'),
))->handle();
```

Note: this reads the file when the `Endpoint` is constructed, outside `handle()`. A broken file therefore throws a `RuntimeException` before `handle()` can catch it and return a JSON 500 error. The `TEXYLA_CONFIG_DIR` constant is read only inside `handle()`, which makes it the better choice for normal use.

**File shape:** the root must be a JSON object. `{}` means "no ceiling", as do a missing `serverConfig`, `"serverConfig": null`, or `"serverConfig": {}`. By contrast, `[]` as the root and `"serverConfig": []` are invalid, and an unknown top-level key is an error. Structural file errors (invalid JSON, wrong shape) throw a `RuntimeException`, semantically invalid ceiling values an `InvalidArgumentException`; in `handle()` both end up as HTTP 500.

The loaded ceiling is cached within the process by file path (as are the valid-syntax registry and the endpoint Content-Type). In long-running workers, a change to the file therefore only takes effect after the process restarts.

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
- For `config`, the server value overrides the client value and is always enforced, even if the client omitted the `config` block or sent it invalidly.
- Restrictions are reported with a warning, but not every one: `SERVER_RESTRICTED_SYNTAX` is issued for each removed syntax and `SERVER_RESTRICTED_HTML_POLICY` for each subkey actually narrowed, while `SERVER_FORCED_CONFIG` only when the client sent the key and its value differed. An omitted block or key is enforced silently, without a warning.
- An invalid ceiling is a deployment error: `InvalidArgumentException` → HTTP 500.

**The constructor takes precedence over the file:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                        // ceiling from texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // no ceiling
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // custom ceiling

// Programmatic call (PHP application)
$html = (new Texyla\Endpoint())->render($text, $config);                        // ceiling from texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);        // no ceiling
$html = (new Texyla\Endpoint(serverConfig: $jinyStrop))->render($text, $config); // custom ceiling
```

**Note:** `handle()` is for HTTP, `render()` for programmatic calls. Both use `getServerConfig()` (if `serverConfig` is not given in the constructor, it is loaded from `texyla-security.json`).

## HTML policy

HTML output safety is provided by **Texy** through `htmlPolicy`. Texyla only passes the configuration through.

- `allowedTags` — allowed HTML tags and attributes.
- `allowedClasses` — allowed CSS classes.
- `allowedStyles` — allowed inline styles.

**Recommended default:** `allowedTags: false`, `allowedClasses: false`, `allowedStyles: false` (no HTML). The shipped ceiling already has it set this way.

**Note:** If the host allows `allowedTags: true`, it allows **all** HTML tags (including `<script>`). That is **dangerous** — the host should list the allowed tags explicitly.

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

## Input limits

The Endpoint uses two independent limits:

- `TEXYLA_MAX_REQUEST_SIZE` — maximum size of the entire HTTP body in bytes.
- `TEXYLA_MAX_INPUT_LENGTH` — maximum text length in Unicode code points (not graphemes; for example an emoji composed of several code points counts as several characters).

**Note:** Reading the input is bounded — `PhpInputStream::read()` reads only `maxRequestSize + 1` bytes. If the input is larger, the Endpoint returns `413` without reading the whole body.

## What Texyla does not handle

- **Authentication** — the host application must provide it.
- **CSRF** — the host application must provide it.
- **Rate limiting** — the host application (or the web server) must provide it.
- **DoS/DDoS protection** — the web server/hosting must provide it.
- **Encryption** — the web server must provide it (TLS).

## Deployment recommendations

1. **Define the security constants** in `texyla-endpoint.php` (or the entry script).
2. **Define the server ceiling** in `texyla-security.json` (or via `TEXYLA_CONFIG_DIR`).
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
| 1 | Input text length limit (`maxInputLength`) | ✅ Resolved — the text is not truncated, the request is rejected. |
| 2 | Error logging (`error_log()`, prefix, disabling) | ✅ Resolved. |
| 3 | HTML policy per editor | ✅ Resolved — the configuration is part of the request. |
| 4 | Message structure in JSON (`messages.error`, `messages.warning`) | ✅ Resolved. |
| 5 | HTTP request size limit (`maxRequestSize`) | ✅ Resolved — reading is bounded. |
| 6 | Repeated preview submission (button disabling) | ✅ Resolved — the JS disables the button during the request. |
| 7 | DoS / DDoS (division of responsibilities) | ✅ Resolved — see the table above. |
| 8 | Endpoint HTTP statuses and responses | ✅ Resolved — see `json-contract.md`. |
