# Texyla – dokumentace

Texyla je PHP/JavaScript knihovna pro práci s formátovacím jazykem Texy! 4. Dokumentace pokrývá veřejné API, JSON kontrakt, konfiguraci, editor, endpoint, publikaci, životní cyklus instance a bezpečnost.

## Jazyky

- [Čeština](cs/) – kompletní dokumentace
- [English](en/) – překlad dokumentace

## Rychlý start

Viz [Demo](../../public/texyla/index.php) – document root je `public/`, demo běží na `/texyla/`.

## Struktura dokumentace

- [Veřejné API](cs/api.md) – `Texyla\editor()`, `Texyla\Editor`, `Texyla\Config`, `Texyla\Endpoint` a JavaScriptové API `window.Texyla`
- [JSON kontrakt](cs/json-contract.md) – komunikace JS ↔ PHP (verze 2)
- [Konfigurace](cs/configuration.md) – jak nastavit Texy přes JSON
- [Editor a toolbar](cs/editor.md) – JS část, tlačítka, témata a náhled
- [Endpoint](cs/endpoint.md) – HTTP endpoint pro AJAX náhled a jeho umístění
- [Publikace](cs/publish.md) – `vendor/bin/texyla publish`: JS, CSS, ikony a endpoint do `public/texyla/` (jinam přes `--target`), manifest `.texyla-manifest.json` pro bezpečné aktualizace
- [Životní cyklus](cs/lifecycle.md) – inicializace, používání, ukončení a izolace instancí
- [Bezpečnost](cs/security.md) – serverový strop, limity vstupu a doporučení pro nasazení
- [Migrace na 2.0](cs/migration-2.0.md) – změny kontraktu a konfigurace při přechodu z 1.x
- [Kompatibilita PHP](cs/php-compatibility.md) – ověřené verze PHP
