# Endpoint

## `Texyla\Endpoint`

HTTP endpoint for the AJAX preview.

### `__construct(RequestBodyReader $input, ResponseEmitter $output, RequestContext $context, ?array $serverConfig)`

All parameters are optional (the defaults read PHP's input and emit the response directly). The fourth parameter, `serverConfig`, is the **server ceiling**, in the same shape as the instance
configuration:

- `null` (default) — the ceiling from `texyla-security.json` is used (looked up in the directory from `TEXYLA_CONFIG_DIR`, otherwise in the package),
- `[]` — no ceiling; exactly what the client sends applies,
- an array — a custom ceiling for this endpoint.

```php
(new Texyla\Endpoint())->handle();                        // ceiling from texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // no ceiling
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // custom ceiling
```

The ceiling can only narrow the configuration; anything it restricts is reported as a
warning. For details see [Security](security.md).

### `handle(): void`

Reads the input, processes the text through Texy, and returns JSON.

```php
(new Texyla\Endpoint())->handle();
```

**Behaviour:**

- Reads JSON from `php://input` (max `TEXYLA_MAX_REQUEST_SIZE` bytes).
- Validates the basic request.
- Checks `TEXYLA_MAX_INPUT_LENGTH`.
- Intersects the configuration with the server ceiling (`Config::constrain()`).
- Applies the configuration (`Config::apply()`).
- Renders the text through Texy 4.
- Returns a JSON response (see `json-contract.md`).

### `render(string $text, array $texyConfig): string`

A public method for server-side rendering with the same configuration that the
preview uses. **It guarantees consistency between the preview and the actual
rendering.**

```php
$html = (new Texyla\Endpoint())->render($text, $texyConfig);
```

**Note:** Empty text returns empty HTML without running Texy.

## The `TEXYLA_ENTRY` security constant

The PHP files in the `Texyla/PHP/` package (except `functions.php`) check whether the
`TEXYLA_ENTRY` constant is defined. Without it they terminate with HTTP 403.

**The host application must define `TEXYLA_ENTRY` in its entry script** before using
Texyla:

```php
define('TEXYLA_ENTRY', true);
require __DIR__ . '/vendor/autoload.php';
```

This prevents direct HTTP access to the package's PHP files.

**It does not replace correct placement, though.** The library (`Texyla/PHP/`)
does not belong in the document root; only the endpoint and static assets are
public. The document root should point to `public/` (or another directory that
contains only public files).

## Placement

The endpoint is part of the host application. It can live anywhere the
application exposes it — in this repository it is `public/endpoint.php`. The
library is loaded from `vendor/autoload.php` outside the document root.
