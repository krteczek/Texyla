# Public API

Texyla provides three classes and one factory function.

## `Texyla\editor(): Editor`

Factory function for creating an `Editor` instance.

```php
$editor = Texyla\editor();
```

## `Texyla\Editor`

Prepares HTML attributes for `<textarea>`.

### `getAttributes(Texy $texy, string $endpoint, string $theme = 'default', string $assetsBaseUrl = 'texyla', ?string $assetsVersion = null): array<string, string>`

Returns a map of HTML attribute → value. The values are escaped for the HTML attribute context.

`$assetsVersion` is an optional asset version: it is appended as `?v=…` to the theme CSS as well as to the icons, so that after a theme is modified the browser does not use an old cached copy. In practice, the file modification time (`filemtime`) is passed.

`$assetsBaseUrl` is a **public URL path** where the host application serves the assets — not a path on disk. It must match the location of `texyla.js`, `themes/`, and `texyla.png` in the document root (for example `assets`).

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,                  // Texy\Texy instance
    'texyla-endpoint.php',  // AJAX endpoint URL
    'default',              // theme
    'assets',               // public URL path to assets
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
| `$theme` | `string` | Theme name (`default`, `classic`, …) |
| `$assetsBaseUrl` | `string` | Public URL path to the assets (`themes/`, `texyla.js`, `texyla.png`) |
| `$language` | `?string` | Editor UI language (`cs`, `en`); `null` = the library default. An invalid code throws `InvalidArgumentException` |
| `$languageSwitch` | `bool` | Show a language switch button in the toolbar |

**Returns:** `array<string, string>` – the attributes `data-texyla`, `data-texyla-config`, `data-endpoint`, `data-theme`, `data-assets-base` and, depending on the parameters, `data-assets-version`, `data-lang`, `data-lang-switch`.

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
            'message' => 'Syntax "blog/mention" is enabled in your Texy settings, but Texyla does not know it. It was ignored for security reasons.',
            'syntax' => 'blog/mention',
        ],
    ],
    'config' => ['locale' => 'cs', 'typography' => true, ...],
    'htmlPolicy' => ['allowedTags' => [...], 'allowedClasses' => false, ...],
]
```

**Note:** `allowedSyntax` contains **only syntaxes from `valid-syntax-keys.json`**. Other enabled syntaxes (user-defined) are moved to `warnings`.

### `apply(Texy $texy, array $config): array`

Applies the configuration to a Texy instance. **Default state: everything disabled.** Only what is in `$config` is enabled.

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

**Invalid items are not raised as an exception** — they are moved to `error` or `warning` and processing continues. Valid items are applied.

### `constrain(array $requested, array $server): array`

Intersects the client configuration with the server ceiling. The ceiling has the same shape as the instance configuration and can only **narrow** it, never widen it. Its purpose is to let the host application determine what is permissible on its server without Texyla making that decision on its behalf.

```php
$result = Texyla\Config::constrain($texyConfig, $serverConfig);

$effective = $result['config'];
$messages = $result['messages']; // SERVER_* warnings
```

Server `config` values are always enforced, even if the client omitted the `config` block or sent it invalidly. Whatever the ceiling restricts is returned as a warning: `SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`. An invalid ceiling throws `\InvalidArgumentException`.

### `toJson(array $config): string`

Serializes the configuration to JSON. HTML-sensitive characters are encoded using `JSON_HEX_*`. When inserting the result into an HTML attribute, it is still necessary to perform HTML escaping with `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

### `loadValidSyntaxKeys(): array`

Loads the registry of valid syntaxes from `Texyla/config/valid-syntax-keys.json`. Returns `list<string>`. It serves as the single source of truth for syntax validation.

### `loadServerConfig(?string $configDir = null): array`

Loads the server ceiling. It looks for the `texyla-security.json` file first in `$configDir`, then in the directory from the `TEXYLA_CONFIG_DIR` constant, and if it is not there, it uses the bundled `Texyla/config/texyla-security.json`. Returns an array in the shape of the instance configuration, or an empty array when there is no ceiling. An invalid file throws `\RuntimeException` (a deployment error) – it does not silently fall back to the bundled file.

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

An editor instance (`TexylaEditor`) has the methods `getValue()`, `setValue(text)`, `focus()`, `refreshPreview()`, `getElement()`, `getErrors()`, `addError(...)`, `clearErrors()`, `getLanguage()`, `setLanguage(language)`, and `destroy()`.

`destroy()` is meant for dynamically generated textareas in interactive UIs: it closes dialogs and the preview, cancels in-flight requests, removes its own DOM, and returns the textarea to its original place with its content preserved, so it can be initialized again. The detailed lifecycle contract is described in `lifecycle.md`.
