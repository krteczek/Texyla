# Texyla

![Texyla](Texyla/assets/icon-256x256.png)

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

Balíček je dostupný na [Packagistu](https://packagist.org/packages/texyla/texyla).

Veřejné soubory (JS, CSS, ikony) a endpoint zkopíruje do `public/texyla/` příkaz:

```bash
vendor/bin/texyla publish
```

Podrobnosti: [Publikace do veřejného adresáře](Texyla/doc/cs/publish.md).

## Struktura projektu

```
texyla/
├── Texyla/       knihovna: PHP, JavaScript, konfigurace, témata
├── public/       jediný veřejný webroot
│   └── texyla/       demo (index.php) a soubory z `php bin/texyla publish`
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
statické assety (`texyla.js`, `themes/`, `texyla.png`) a HTTP endpoint
(`texyla-endpoint.php`). Oba zapíše příkaz `vendor/bin/texyla publish` do
vlastního adresáře `public/texyla/`, takže nepřepíše nic z vaší aplikace.

```php
<?php
require __DIR__ . '/vendor/autoload.php';

$texy = new Texy\Texy();
// Pro text od nedůvěryhodných uživatelů zapněte Safe Mode: výchozí
// instance Texy povoluje raw HTML včetně <script>, libovolné třídy
// a styly i javascript: odkazy. Druhý argument true ponechá obrázky
// a figure; bez něj je Safe Mode vypne (vhodné třeba pro komentáře).
Texy\Configurator::safeMode($texy, true);
// ... případné další vlastní nastavení až po Safe Mode

$attributes = Texyla\editor()->getAttributes(
    $texy,
    '/texyla/texyla-endpoint.php',  // URL endpointu
    'classic',                      // téma
    '/texyla',                      // veřejná URL cesta k assetům
);
?>

<textarea name="content" <?php foreach ($attributes as $attr => $value): ?>
    <?= $attr ?>="<?= $value ?>"
<?php endforeach ?>></textarea>

<script src="/texyla/texyla.js"></script>
```

`$assetsBaseUrl` je **URL cesta, ne cesta na disku** – musí odpovídat tomu,
kam aplikace assety publikovala. Konfigurace tlačítek, překladů i syntaxí je
součástí `texyla.js`; načítá se jediný soubor a ten se sám inicializuje nad
každou `<textarea>`, které PHP připravilo atributy (`data-texyla-config`,
`data-endpoint`, …).

Dodávaný serverový strop je v náhledu ještě přísnější než Safe Mode (raw
HTML zakazuje úplně), takže náhled může být přísnější než render v aplikaci
a editor to ohlásí varováními `SERVER_RESTRICTED_*`; shodu bez varování
získáte zúžením instance, nebo vědomou úpravou stropu (viz
[Bezpečnost](Texyla/doc/cs/security.md)). Pro důvěryhodné autory si instanci
nastavte vědomě jinak — rozhodující je konfigurace, kterou aplikace skutečně
renderuje uložený text, ne náhled.

Endpoint je POST endpoint vaší aplikace: autentizaci, CSRF a rate
limiting si zajistěte sami podle checklistu v
[Bezpečnost](Texyla/doc/cs/security.md#csrf-a-autentizace--checklist-pro-hostitele).

Endpoint (`public/texyla/texyla-endpoint.php`) za vás vytvoří příkaz
`vendor/bin/texyla publish` — včetně správné cesty k Composer autoloadu
podle toho, kam publikujete, a povinných konstant. Ručně ho psát nemusíte;
následující ukázka je jen pro pochopení, případně pro ruční vytvoření
endpointu v `public/texyla/` (odtud cesta `/../../vendor/autoload.php`
k `vendor/` v kořenu aplikace; při jiném umístění ji upravte):

```php
<?php

declare(strict_types=1);

define('TEXYLA_MAX_REQUEST_SIZE', 81920);
define('TEXYLA_LOG_ERRORS', false);

require __DIR__ . '/../../vendor/autoload.php';

(new Texyla\Endpoint())->handle();
```

## Demo

`public/` je document root. Demo spustíte například takto:

```bash
composer install
npm install
npm run demo          # sestaví JS a spustí `php bin/texyla publish`
php -S localhost:8000 -t public
```

a otevřete `http://localhost:8000/texyla/`. Demo (`public/texyla/index.php`
a jeho `demo-admin-endpoint.php` pro admin profil) jsou jediné soubory
v `public/`, které patří do gitu. Zbytek `public/texyla/` zapisuje
`php bin/texyla publish` stejně jako klientům a do gitu se necommituje. Při
vývoji JavaScriptu (`npm run dev`) se publikace spustí po každém sestavení.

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

MIT. Podrobnosti a atribuce třetích stran (Texy, původní Texyla, Silk ikony)
jsou v [LICENSE](LICENSE) a [NOTICE](NOTICE).
