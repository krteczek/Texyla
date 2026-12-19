# Changelog

This file records the notable changes to Texyla.
This is a temporary working version prepared for the website; it will later be
replaced with the current changelog from the Texyla repository.

## Unreleased

### Added
- [x] `php bin/texyla publish` publishes only the icons in use (from `toolbar.json`, `required-icons.json`, and `--icon=NAME`); a client gets around 50 files (about 0.7 MB) instead of more than a thousand (9.4 MB). The `--all-icons` option publishes everything.
- [x] The demo lives entirely in the public directory `public/texyla/`. The former `public/index.php`, `public/endpoint.php`, and `public/assets/` are gone, so the repository writes nothing outside its own directory; `php bin/texyla publish` provides the JS, themes, and endpoint for the demo.
- [x] The `vendor/bin/texyla publish` command: copies the JS, CSS, icons, and a generated `texyla-endpoint.php` endpoint into `public/texyla/` without overwriting files you have modified.
- [x] Support for selecting the editor interface language with the `data-lang` attribute.
- [x] Support for switching the editor language with `data-lang-switch`.
- [x] Localization of editor messages according to the selected language.
- [x] Parameters for localized error and warning messages through `params`.
- [x] `TexylaEditor.addError()` accepts optional `params`, and `INVALID_REQUEST` errors from the endpoint are translated by `params.reason`.
- [x] HTML tag and attribute names are compared regardless of case when restricted by the server ceiling.
- [x] Expanded tests for the PHP endpoint and the JavaScript editor.
- [x] Separate components for handling HTTP requests and responses.

### Changed
- [x] Tightened validation of requests handled by the PHP endpoint.
- [x] The endpoint consistently validates the request method, content type, body size, and input text length.
- [x] Unified the endpoint message structure as `messages.error` and `messages.warning`.
- [x] Improved loading and use of server configuration.
- [x] Improved error handling and optional server-side logging of internal errors.
- [x] Improved the editor instance lifecycle and cancellation of outdated preview requests.
- [x] Updated the API, configuration, security, and JSON contract documentation.
- [x] The client processes message parameters for localization while preserving compatibility with the legacy `syntax` field.

### Fixed
- [x] The publish lock moved outside the target directory (a deterministic name in the system temporary directory); `publish --check` now uses the same lock as publishing while creating and changing nothing in the target, including for the first publish.
- [x] The endpoint rejects a `texyConfig` written as a JSON array (`[]`, `["…"]`) with a 400 error; the contract requires an object.
- [x] The Publisher holds an exclusive lock (`.texyla-publish.lock` in the target) for the whole publish; a concurrent publish to the same target fails immediately instead of overwriting each other.
- [x] Integration test of the complete localized-message flow (a shared fixture for the PHP endpoint and the editor) and JavaScript API documentation including `destroy()` in `api.md`.
- [x] A security configuration written as a JSON array (`[]`, `"serverConfig": []`) no longer merges with an empty object and is rejected as invalid instead of silently meaning "no ceiling".
- [x] Publisher: when renaming over an existing file fails on Windows, the original is moved to a backup and restored if the next step fails, so it cannot be lost; temporary files from an interrupted publish are cleaned up after an hour and backups are reported as warnings.
- [x] Invalid server ceiling values are no longer silently ignored: boolean `config` options must be booleans (not 0/1), `config.locale` must exist in Texy, and `htmlPolicy` is always validated even when the client omits it. An invalid ceiling is a deployment error (HTTP 500), as documented.
- [x] Modal dialogs keep focus inside (Tab cycles only through the dialog's controls) and Escape closes them even if focus has escaped.
- [x] Publish no longer writes or deletes through symlinks, neither overwrites nor deletes foreign `*.new` files, and writes atomically so an interruption never leaves a broken file.
- [x] The preview no longer traps the user: endpoint requests time out after 15 seconds, the button returns to the editor while loading, repeated previews do not duplicate identical messages, and structured endpoint messages are shown for HTTP errors too.
- [x] The client rejects endpoint responses with an unsupported JSON contract version; only version 1 is supported.
- [x] Server `config` values are enforced even when the client omits the `config` block or sends it invalidly; previously, omitting the block bypassed the enforcement.
- [x] Toolbar and dialog edits fire an `input` event and preserve the browser's native undo history.
- [x] Block dialogs (code block, div, HTML, text, comment) replace the selected text instead of duplicating it in the document.
- [x] `destroy()` with the preview open restores the textarea's original `hidden` state instead of leaving it hidden.
- [x] Fixed empty-string semantics when constraining HTML attributes.
- [x] Added validation for `locale`, `headingIdPrefix`, and `hyphenationWordLimit`.
- [x] Fixed the endpoint's `getServerConfig()` method.
- [x] Aligned the documentation with the endpoint's current constructor API.
- [x] Removed `TEXYLA_ENTRY` entry guards; protection of internal PHP files relies on keeping them outside the public webroot.
- [x] Optimized loading of security constants.

### Security
- [x] Tightened validation of HTTP request size and input text length.
- [x] Endpoint error responses no longer expose internal exception details.
- [x] Server security limits are loaded from the host application's configuration.

### Internal
- [x] Expanded distribution-package checks and automated tests.
- [x] Generated files in `public/assets` are no longer committed to Git.

### Planned
- [ ] Update distribution-package generation to include the public files in this structure:
  - `/public/texyla/endpoints.php`
  - `/public/texyla/index.php` (demo)
  - `/public/texyla/assets/templates/<package>/template.css`
  - `/public/texyla/assets/texyla.js`
  - `/public/texyla/CHANGELOG.<language>.md`
