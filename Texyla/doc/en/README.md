# Texyla – documentation

Texyla is a PHP/JavaScript library for working with the Texy! 4 markup language. The English documentation covers the public PHP API, the JSON configuration contract, the JavaScript editor, the endpoint, the lifecycle of an editor instance, and security limits.

- [Public API](api.md) – `Texyla\Editor`, `Texyla\Config`, `Texyla\Endpoint`
- [Configuration](configuration.md) – how to configure Texy through JSON
- [Editor and toolbar](editor.md) – the JavaScript part, buttons, themes, and preview
- [Endpoint](endpoint.md) – the HTTP endpoint for AJAX preview and its placement
- [Publishing](publish.md) – `vendor/bin/texyla publish`: JS, CSS, and the endpoint into `public/texyla/`
- [JSON contract](json-contract.md) – communication between the JS and PHP parts
- [Lifecycle](lifecycle.md) – how an instance is created, used, and terminated
- [Security](security.md) – request limits and the server-side configuration ceiling
