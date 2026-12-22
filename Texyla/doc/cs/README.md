# Texyla – dokumentace

Texyla je PHP/JavaScript knihovna pro práci s formátovacím jazykem Texy! 4. Dokumentace pokrývá veřejné API, JSON kontrakt, konfiguraci, editor, endpoint, publikaci, životní cyklus instance a bezpečnost.

## Jazyky

- Čeština – kompletní dokumentace (tato verze)
- [English](../en/) – překlad dokumentace

## Rychlý start

Viz [Demo](../../../public/texyla/index.php) – document root je `public/`, demo běží na `/texyla/`.

## Struktura dokumentace

- [Veřejné API](api.md) – `Texyla\editor()`, `Texyla\Editor`, `Texyla\Config`, `Texyla\Endpoint` a JavaScriptové API `window.Texyla`
- [JSON kontrakt](json-contract.md) – komunikace JS ↔ PHP (verze 2)
- [Konfigurace](configuration.md) – jak nastavit Texy přes JSON
- [Editor a toolbar](editor.md) – JS část, tlačítka, témata a náhled
- [Endpoint](endpoint.md) – HTTP endpoint pro AJAX náhled a jeho umístění
- [Publikace](publish.md) – `vendor/bin/texyla publish`: JS, CSS, ikony a endpoint do `public/texyla/` (jinam přes `--target`), manifest `.texyla-manifest.json` pro bezpečné aktualizace
- [Životní cyklus](lifecycle.md) – inicializace, používání, ukončení a izolace instancí
- [Bezpečnost](security.md) – serverový strop, limity vstupu a doporučení pro nasazení
- [Migrace z 1.x na 2.0](migration-2.0.md) – co se rozbije, jak upgradovat a co je nového
- [Kompatibilita PHP](php-compatibility.md) – podporované a ověřené verze PHP
