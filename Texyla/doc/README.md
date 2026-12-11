# Texyla – dokumentace

Texyla je PHP/JavaScript knihovna pro práci s formátovacím jazykem Texy! 4.

## Jazyky

- [Čeština](cs/) – kompletní dokumentace
- [English](en/) – překlad dokumentace

## Rychlý start

Viz [Demo](../../public/texyla/index.php) – document root je `public/`, demo běží na `/texyla/`.

## Struktura dokumentace

- [Veřejné API](cs/api.md) – `Texyla\Editor`, `Texyla\Config`, `Texyla\Endpoint`
- [JSON kontrakt](cs/json-contract.md) – komunikace JS ↔ PHP
- [Konfigurace](cs/configuration.md) – jak nastavit Texy přes JSON
- [Editor a toolbar](cs/editor.md) – JS část, tlačítka, témata
- [Endpoint](cs/endpoint.md) – HTTP endpoint pro náhled
- [Publikace](cs/publish.md) – `vendor/bin/texyla publish`: JS, CSS a endpoint do `public/texyla/`
- [Životní cyklus](cs/lifecycle.md) – inicializace, ukončení a izolace instancí
- [Bezpečnost](cs/security.md) – serverový strop, limity vstupu, nasazení