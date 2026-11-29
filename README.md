```markdown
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
composer require texy/texyla
```

(V budoucnu – balíček zatím není na Packagistu.)

## Rychlý start

```php
<?php
define('TEXYLA_ENTRY', true);
require __DIR__ . '/vendor/autoload.php';

$texy = new Texy\Texy();
$texy->allowedSyntax['phrase/strong'] = true;
$texy->allowedSyntax['phrase/em'] = true;

$attributes = Texyla\editor()->getAttributes(
    $texy,
    'texyla-endpoint.php',
    'default',
    'Texyla',
);
?>

<textarea name="content" <?php foreach ($attributes as $attr => $value): ?>
    <?= $attr ?>="<?= $value ?>"
<?php endforeach ?>></textarea>

<script src="Texyla/Js/config/buttons.js"></script>
<script src="Texyla/Js/config/order.js"></script>
<script src="Texyla/Js/texyla.js"></script>
```

Endpoint (`texyla-endpoint.php`):

```php
<?php
define('TEXYLA_ENTRY', true);
require __DIR__ . '/vendor/autoload.php';
(new Texyla\Endpoint())->handle();
```

## Dokumentace

Viz [Texyla/doc/](Texyla/doc/):
- [Čeština](Texyla/doc/cs/)
- [English](Texyla/doc/en/) (coming soon)

## Demo

- `demo.php` – základní demo s profily
- `demoTexyCleaner.php` – bezpečný režim
- `demoTexyProfiles.php` – ukázka více profilů

## Licence

MIT
```