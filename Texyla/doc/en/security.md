# Security configuration

The Endpoint uses the following constants (they must be defined before use):

| Constant | Type | Meaning |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int` | Maximum size of the entire HTTP body in bytes. |
| `TEXYLA_MAX_INPUT_LENGTH` | `int` | Maximum text length in characters. |
| `TEXYLA_LOG_ERRORS` | `bool` | Whether to log errors via `error_log()`. |

**Note:** If `TEXYLA_MAX_REQUEST_SIZE` or `TEXYLA_MAX_INPUT_LENGTH` is not defined, the Endpoint returns HTTP 500 (and logs an error if `TEXYLA_LOG_ERRORS` is available).

## Server ceiling (optional)

The client sends the instance configuration because the endpoint does not know the host application's context. However, the server must be able to determine what is permissible on it. This is what the **server ceiling** is for: an array with the same shape as the instance configuration.

The ceiling is looked up in the following order:

1. `$configDir/texyla-security.json` – the directory passed to the Endpoint constructor,
2. `TEXYLA_CONFIG_DIR/texyla-security.json` – a constant defined by the host application,
3. `Texyla/config/texyla-security.json` – the file shipped with the library.

The file in the application directory is used only if it exists. If it does not exist, the shipped file is used. If it exists and is broken (invalid JSON or invalid structure), the Endpoint returns HTTP 500 – the security policy must never silently change to another one.

The application defines the path to the configuration directory in its entry script:

```php
define('TEXYLA_CONFIG_DIR', __DIR__ . '/config');
// Texyla then looks for {TEXYLA_CONFIG_DIR}/texyla-security.json
```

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

The file shipped with Texyla contains a reasonable default ceiling: common formatting, links, lists, tables, images, and code blocks are allowed; raw HTML (`html/tag`, `block/html`) and `script` are not.

Rules:

- the ceiling can only **narrow**, never widen (intersection, not merge),
- what the ceiling does not mention remains up to the client,
- a key the client did not send at all is not filled in by the ceiling,
- for `config`, the server value overrides the client value,
- every restriction is reported with a warning (`SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`),
- an invalid ceiling is a deployment error: `InvalidArgumentException` → HTTP 500.

The constructor takes precedence over the file: `new Texyla\Endpoint()` uses the file, `new Texyla\Endpoint(serverConfig: [...])` overrides it, and `serverConfig: []` disables the ceiling entirely:

```php
(new Texyla\Endpoint())->handle();                        // ceiling from texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // no ceiling
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // custom ceiling
```

Without `serverConfig` in the file (or with `null`), the server imposes no restrictions. This way, Texyla does not make decisions on behalf of the host application.
