# Texyla

PHP/JavaScript editor a náhled pro formátovací jazyk [Texy! 4](https://texy.deegee.dev).

## Co Texyla umí

- Rozšíří `<textarea>` o editor s nástrojovou lištou.
- Zpracovává Texy! text do HTML (AJAX náhled).
- Zajišťuje komunikaci mezi JS editorem a PHP endpointem.
- Je univerzální – nezávislá na WordPressu, Nette, Laravelu ani jiném frameworku.

## Požadavky

- PHP 8.4+
- Texy 4 (`texy/texy`)
- Moderní prohlížeč (fetch, Promise, Object.assign)

## Instalace

```bash
composer require texyla/texyla
```

(V budoucnu – balíček zatím není na Packagistu.)

## Struktura projektu

```
texyla/
├── Texyla/       knihovna: PHP, JavaScript, konfigurace, témata
├── public/       jediný veřejný webroot
│   ├── index.php     demo
│   ├── endpoint.php  AJAX endpoint
│   └── assets/       generované veřejné assety
├── demo/         podpůrné soubory dema (mimo webroot)
├── tests/
└── vendor/
```

Document root webserveru musí mířit na `public/`. `Texyla/`, `vendor/`,
`tests/` ani `demo/` nesmí být přes HTTP dostupné.

Composer balíček obsahuje jen knihovnu: `Texyla/` (bez TypeScript zdrojů,
source mapy a interních specifikací), `composer.json`, `README.md` a `LICENSE`.
Demo, testy ani vývojové nástroje do něj nepatří. Ověří to
`php scripts/check-package.php`.

## Rychlý start

Knihovna se neinstaluje do webrootu. Do veřejného docrootu patří jen její
statické assety (`texyla.js`, `themes/`, `texyla.png`) a HTTP endpoint, který
dodá hostitelská aplikace.

```php
<?php
require __DIR__ . '/vendor/autoload.php';

$texy = new Texy\Texy();
$texy->allowedSyntax['phrase/strong'] = true;
$texy->allowedSyntax['phrase/em'] = true;

$attributes = Texyla\editor()->getAttributes(
    $texy,
    'texyla-endpoint.php',  // URL endpointu
    'default',              // téma
    'assets',               // veřejná URL cesta k assetům
);
?>

<textarea name="content" <?php foreach ($attributes as $attr => $value): ?>
    <?= $attr ?>="<?= $value ?>"
<?php endforeach ?>></textarea>

<script src="assets/texyla.js"></script>
```

`$assetsBaseUrl` je **URL cesta, ne cesta na disku** – musí odpovídat tomu,
kam aplikace assety publikovala. Konfigurace tlačítek, překladů i syntaxí je
součástí `texyla.js`; načítá se jediný soubor a ten se sám inicializuje nad
každou `<textarea>`, které PHP připravilo atributy (`data-texyla-config`,
`data-endpoint`, …).

Endpoint (`texyla-endpoint.php`):

```php
<?php
require __DIR__ . '/vendor/autoload.php';
(new Texyla\Endpoint())->handle();
```

## Demo

`public/` je document root. Demo spustíte například takto:

```bash
npm install
npm run build
php -S localhost:8000 -t public
```

a otevřete `http://localhost:8000/`. Build generuje `public/assets/` z knihovny
v `Texyla/`; zdroj pravdy zůstává v knihovně. Adresář `public/assets/` se do gitu
necommituje, vzniká jen buildem (`npm run build`).

## Vývoj

```bash
npm run typecheck
npm test
npm run build

composer cs        # kontrola formátování (PSR-12); opraví ho composer cs:fix
composer stan
composer test

# kontrola distribučního balíčku
composer archive --format=zip --dir=var/package
php scripts/check-package.php
```

## Dokumentace

Viz [Texyla/doc/](Texyla/doc/):

- [Čeština](Texyla/doc/cs/)
- [English](Texyla/doc/en/)

## Licence

MIT
