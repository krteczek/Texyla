# Texyla – documentation

Texyla is a PHP/JavaScript library for working with the Texy! 4 markup language. The documentation covers the public API, the JSON contract, configuration, the editor, the endpoint, publishing, the lifecycle of an instance, and security.

## Languages

- [Čeština](../cs/) – the complete documentation
- English – a translation of the documentation (this version)

## Quick start

See the [Demo](../../../public/texyla/index.php) – the document root is `public/` and the demo runs at `/texyla/`.

## Documentation structure

- [Public API](api.md) – `Texyla\editor()`, `Texyla\Editor`, `Texyla\Config`, `Texyla\Endpoint`, and the JavaScript API `window.Texyla`
- [JSON contract](json-contract.md) – communication between JS and PHP (version 2)
- [Configuration](configuration.md) – how to configure Texy through JSON
- [Editor and toolbar](editor.md) – the JavaScript part, buttons, themes, and preview
- [Endpoint](endpoint.md) – the HTTP endpoint for AJAX preview and its placement
- [Publishing](publish.md) – `vendor/bin/texyla publish`: JS, CSS, icons, and the endpoint into `public/texyla/` (elsewhere via `--target`), the `.texyla-manifest.json` manifest for safe updates
- [Lifecycle](lifecycle.md) – initialization, use, termination, and isolation of instances
- [Security](security.md) – the server-side configuration ceiling, input limits, and deployment recommendations
- [Migrating from 1.x to 2.0](migration-2.0.md) – what breaks, how to upgrade, and what's new
- [PHP compatibility](php-compatibility.md) – supported and verified PHP versions
