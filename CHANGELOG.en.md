# Changelog

This file records the notable changes to Texyla.
This is a temporary working version prepared for the website; it will later be
replaced with the current changelog from the Texyla repository.

## Unreleased

### Added
- Support for selecting the editor interface language with the `data-lang` attribute.
- Support for switching the editor language with `data-lang-switch`.
- Localization of editor messages according to the selected language.
- Expanded tests for the PHP endpoint and the JavaScript editor.
- Separate components for handling HTTP requests and responses.

### Changed
- Tightened validation of requests handled by the PHP endpoint.
- The endpoint consistently validates the request method, content type, body size, and input text length.
- Unified the endpoint message structure as `messages.error` and `messages.warning`.
- Improved loading and use of server configuration.
- Improved error handling and optional server-side logging of internal errors.
- Improved the editor instance lifecycle and cancellation of outdated preview requests.
- Updated the API, configuration, security, and JSON contract documentation.

### Fixed
- Fixed empty-string semantics when constraining HTML attributes.
- Added validation for `locale`, `headingIdPrefix`, and `hyphenationWordLimit`.
- Fixed the endpoint's `getServerConfig()` method.
- Aligned the documentation with the endpoint's current constructor API.
- Removed `TEXYLA_ENTRY` entry guards; protection of internal PHP files relies on keeping them outside the public webroot.
- Optimized loading of security constants.

### Security
- Tightened validation of HTTP request size and input text length.
- Endpoint error responses no longer expose internal exception details.
- Server security limits are loaded from the host application's configuration.

### Internal
- Expanded distribution-package checks and automated tests.
- Generated files in `public/assets` are no longer committed to Git.
