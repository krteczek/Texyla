# Changelog

The notable changes to Texyla. The changelog was only introduced during work
on the `develop` branch, so the Unreleased section summarizes all changes
since the 1.0.1 release.

## Unreleased

### Added
- [x] The `vendor/bin/texyla publish` command: copies the JS, CSS, icons, `toolbar.json`, and a generated `texyla-endpoint.php` endpoint into `public/texyla/` (or elsewhere with `--target`) without overwriting files you have modified — a modified file stays and the new version is saved next to it as `*.new`. Supports `--theme`, `--force`, and `--check` (freshness check only, writes nothing).
- [x] Publish ships only the icons in use (from `toolbar.json`, `required-icons.json`, and `--icon=NAME`); a client gets around 50 files (about 0.7 MB) instead of more than a thousand (9.4 MB). The `--all-icons` option publishes everything.
- [x] The classic theme moved to SVG icons from open icon sets (including language flags); third-party attribution is in the `NOTICE` file.
- [x] The demo lives entirely in the public directory `public/texyla/`. The former `public/index.php`, `public/endpoint.php`, and `public/assets/` are gone; publish provides the JS, themes, and endpoint for the demo.
- [x] Selecting the editor interface language with the `data-lang` attribute and switching it with `data-lang-switch`, including localization of editor messages.
- [x] Parameters for localized error and warning messages through `params`; `TexylaEditor.addError()` accepts optional `params`, and `INVALID_REQUEST` errors from the endpoint are translated by `params.reason`. The client preserves compatibility with the legacy `syntax` field.
- [x] Complete transfer of the Texy! 4.0.1 configuration through the textarea to the endpoint: the whole `config` except the `emoticons` map (including `locales`, `headingBalancing`, and `headingMoreMeansHigher`), `htmlPolicy`, the new top-level `urlPolicy` block, and the whole `htmlOutput` except the server path `imageBasePath`. Closures, custom syntaxes, passes, and renderers are not transferred. The server ceiling is not extended – it still covers only `allowedSyntax`, the original eight `config` keys, and `htmlPolicy`; emoticons are neither a transferred key nor a ceiling key.
- [x] Emoticons have one server-side place of configuration: the `texyla-emoticons.json` file (a bare map `{":-)": "🙂", ...}`) in the same external directory as `texyla-security.json`, with the same lookup (`$configDir` / `TEXYLA_CONFIG_DIR` / the bundled file with Texy's native 10-key map). The endpoint takes the map from it for the preview and the application takes the same map through the new public API `Config::loadEmoticons(?string $configDir = null)` for its own rendering; the optional `$emoticons` parameter of the endpoint constructor and `render()` (`null` = load from the file, `[]` = no emoticons) is symmetric to `$serverConfig`. The client does not send the map and cannot influence it. An empty map `{}` is legitimate; an invalid existing file (bad JSON, `[]` instead of an object, non-string values, a canonical numeric key that PHP would turn into an int – keys such as `"08"` pass) is a `RuntimeException`, HTTP 500 at the endpoint, never a silent fallback.
- [x] Byte counter in the editor: the application passes its database field size through the `$maxBytes` parameter of `Editor::getAttributes()` (or the `data-texyla-max-bytes` attribute), the editor counts actual UTF-8 bytes, shows the remaining space under the textarea (cs/en), and only warns when the limit is exceeded. Without a limit it is not shown, and it is not sent to the endpoint.

### Changed
- [x] Code comments and docblocks (PHP, TypeScript, tests, build and demo scripts, theme CSS, and the generated endpoint template) are now in English. User-facing texts, UI localization, and the bilingual documentation are unchanged.
- [x] The toolbar button list now lives in `toolbar.json` (instead of `button-map.json`), closer to the original Texyla; the file is published into the target and the host can modify it.
- [x] The `classic1` theme was removed; the remaining themes are `classic`, `light`, and `modern`.
- [x] The `default` theme was renamed to `light` and `classic` is now the default theme; `light` and `modern` have their own Tabler SVG icons (MIT) and flags, and `modern` inverts the icons in dark mode.
- [x] The endpoint consistently validates the request method, content type, and body size.
- [x] The endpoint JSON contract is now version 2 (PHP and JS); old JS with a new endpoint, and new JS with an old endpoint, do not work together – `publish` updates both together, but a modified endpoint must be merged from `*.new`.
- [x] HTML tag and attribute names are compared regardless of case when restricted by the server ceiling.
- [x] The `TEXYLA_ENTRY` entry guards were removed; internal PHP files are protected by living outside the public webroot.
- [x] Updated the API, configuration, security, and JSON contract documentation, including the JavaScript API and `destroy()` in `api.md`; the README states that the package is on Packagist.

### Fixed
- [x] `Config::extract()` normalizes the native Texy shapes of `allowedTags` (list entries and the `'*'` global-attributes key), so even a default `new Texy()` produces a configuration the editor and endpoint accept; the same applies to a ceiling copied from an instance. `Config::apply()` no longer re-enables host custom syntaxes that are not in the configuration. A valid `htmlPolicy: {}` with the default ceiling no longer returns 422.
- [x] Publish rejects non-canonical manifest keys (e.g. `./texyla.js`), so a planted manifest cannot delete freshly published files; wrong path types (a directory instead of a file, the target being a file) stop both publish and `--check` with code 2 before the first write, and a failed deletion of a recorded file is an error with the manifest record kept.
- [x] A dialog whose wrapper the host detached, followed by `destroy()`, no longer steals Tab and Escape from the whole page. The toolbar does not edit a `readonly`/`disabled` textarea (action buttons are disabled and re-enable themselves on unlock), and actions respect `maxlength` by truncating inserted text.
- [x] Publish on Windows preserves UNC network paths (`\\server\share\…`) of both the target and the project instead of silently rewriting them to a local path; the generated endpoint references the autoloader relative within the same share, or by absolute path otherwise. The client validates the relationship between the HTTP status and the endpoint response content (200/422 carry `success: true` and HTML, 422 additionally carries configuration errors; other statuses carry `success: false` and `html: null`) and rejects a disagreeing response as a contract violation. The endpoint example in the README has the correct autoloader path and explains that `publish` creates the endpoint.
- [x] Publish also rejects the filesystem root (the drive root on Windows) as the target directory; the forbidden-location check previously did not recognize the root as a directory containing `vendor/` and the library. The quick-start example in the README and documentation uses paths matching the default publish into `public/texyla/` (`/texyla/texyla-endpoint.php`, `/texyla/texyla.js`), and the Silk SVG remake attribution in `NOTICE` explicitly names Mark James and links CC BY 4.0.
- [x] The client rejects an endpoint response where `success` and `html` disagree with the contract (`success: true` without a string `html`, `success: false` with HTML) instead of showing an empty preview.
- [x] The generated endpoint defines the `TEXYLA_MAX_REQUEST_SIZE` and `TEXYLA_LOG_ERRORS` constants only when they are not defined yet; predefining them in the application's entry script no longer triggers a warning and the values are kept.
- [x] A preview timeout while slowly reading the response body reports `ENDPOINT_TIMEOUT`, not invalid JSON; the docroot check rejects symbolic links; dialog validation also checks the maximum value of numeric fields.
- [x] Publish runs under an exclusive lock outside the target directory (a deterministic name in the system temporary directory): a concurrent publish to the same target fails immediately, and `publish --check` takes the same lock shared, so it waits for a running publish while creating and changing nothing in the target, including for the first publish.
- [x] Publish never writes or deletes through symlinks, never overwrites or deletes foreign `*.new` files, and writes atomically (temporary file + rename, manifest last), so an interruption never leaves a broken file and the next publish reconciles the manifest. When renaming over an existing file fails on Windows, the original is moved to a backup and restored, so it cannot be lost; temporary files left by an interrupted publish are cleaned up after an hour and backups are reported as a warning.
- [x] The endpoint rejects `texyConfig` written as a JSON array (`[]`, `["…"]`) with HTTP 400; the contract requires an object.
- [x] A security configuration written as a JSON array (`[]`, `"serverConfig": []`) no longer merges with an empty object and is rejected as invalid instead of silently meaning "no ceiling".
- [x] Invalid server-ceiling values are no longer silently ignored: boolean `config` items must be booleans (not 0/1), `config.locale` must exist in Texy, and `htmlPolicy` is always validated, even when the client did not send it. An invalid ceiling is a deployment error (HTTP 500), as the documentation promises.
- [x] Server `config` values are enforced even when the client omits the `config` block or sends it invalid; enforcement could previously be bypassed by omitting the block.
- [x] Validation of the `locale`, `headingIdPrefix`, and `hyphenationWordLimit` values and the empty-string semantics when restricting HTML attributes.
- [x] The client rejects endpoint responses with an unsupported JSON contract version; only version 2 is supported.
- [x] Structural configuration validation is unified between PHP and JS and adds no policy limits of its own; the only exceptions are bounds protecting the server from a client value (`baseIndent` at most 100 as Texyla's own endpoint protection inspired by Texy's MaxIndent, `hyphenationWordLimit` at most 65535 per the PCRE2 quantifier limit, `urlPolicy` pattern length). A JSON object is not conflated with a list even with numeric keys (`{"0": …}` is not a list), and tag names in `allowedTags` are validated on both sides. The main configuration blocks must be objects (an empty `[]` is rejected, as in JS).
- [x] The preview no longer traps the user: the endpoint request has a 15-second timeout, the back button returns to the editor while loading, a repeated preview does not duplicate the same messages, and structured endpoint messages are shown even on HTTP errors.
- [x] Modal dialogs keep focus inside (Tab cycles only through the dialog's elements) and Escape closes them even if focus escapes.
- [x] Toolbar and dialog edits fire an `input` event and preserve the browser's native undo history.
- [x] Block dialogs (code block, div, HTML, text, comment) replace the selected text instead of duplicating it in the document.
- [x] `destroy()` with an open preview restores the textarea's original `hidden` state instead of leaving it hidden.

### Security
- [x] The endpoint's only size limit is the request body, 160 KiB = 163840 B by default in the generated endpoint (`TEXYLA_MAX_REQUEST_SIZE`). The separate text-length limit is removed: `TEXYLA_MAX_INPUT_LENGTH` is neither required nor read (an older generated endpoint defining it keeps working) and the `INPUT_TOO_LARGE` code no longer occurs.
- [x] Endpoint error responses do not reveal internal exception details.

### Internal changes
- [x] `Config.php` split into a facade and internal classes (`ConfigApplier`, `ConfigExtractor`, `ConfigLoader`, `ConfigMessages`, `ServerCap`, `TexyConfigRules`); HTTP request and response handling separated into its own components.
- [x] php-cs-fixer as part of `composer check` (`composer cs` and `cs:fix` scripts), `.editorconfig`, and `AGENTS.md` with repository working instructions.
- [x] Expanded tests for the PHP endpoint and the JavaScript part, an integration test of the whole localized-message flow (a shared fixture for the PHP endpoint and the editor), real-failure tests of the Publisher through fault injection, and expanded distribution-package checks.

### Planned
- [ ] Restructure the distribution package generation so it contains the public files in this structure:
  - `/public/texyla/endpoints.php`
  - `/public/texyla/index.php` (demo)
  - `/public/texyla/assets/templates/<package>/template.css`
  - `/public/texyla/assets/texyla.js`
  - `/public/texyla/CHANGELOG.<language>.md`
