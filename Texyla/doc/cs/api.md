```markdown
# Veřejné API

Texyla poskytuje tři třídy a jednu tovární funkci.

## `Texyla\editor(): Editor`

Tovární funkce pro vytvoření instance `Editor`.

```php
$editor = Texyla\editor();
```

## `Texyla\Editor`

Připravuje HTML atributy pro `<textarea>`.

### `getAttributes(Texy $texy, string $endpoint, string $theme = 'default', string $assetsBaseUrl = 'texyla'): array<string, string>`

Vrátí mapu HTML atribut → hodnota. Hodnoty jsou escapované pro HTML atributový kontext.

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,                  // instance Texy\Texy
    'demo-endpoint.php',    // URL AJAX endpointu
    'default',              // téma
    'Texyla',               // základní cesta k assetům (JS, CSS)
);
```

Použití v šabloně:

```php
<textarea name="content" <?php foreach ($attributes as $attr => $value): ?>
    <?= $attr ?>="<?= $value ?>"
<?php endforeach ?>></textarea>
```

**Parametry:**

| Parametr | Typ | Význam |
|---|---|---|
| `$texy` | `Texy\Texy` | Instance Texy, ze které se extrahuje konfigurace |
| `$endpoint` | `string` | URL AJAX endpointu (musí být veřejně dostupný) |
| `$theme` | `string` | Název tématu (`default`, `classic`, …) |
| `$assetsBaseUrl` | `string` | Základní cesta k `themes/`, `Js/` |

**Vrací:** `array<string, string>` – atributy `data-texyla`, `data-texyla-config`, `data-endpoint`, `data-theme`, `data-assets-base`.

## `Texyla\Config`

Extrakce a aplikace serializovatelné konfigurace Texy 4.

### `extract(Texy $texy): array`

Extrahuje konfiguraci z Texy instance do serializovatelného pole.

```php
$config = Texyla\Config::extract($texy);
```

Vrací:

```php
[
    'allowedSyntax' => ['phrase/strong' => true, ...],
    'config' => ['locale' => 'cs', 'typography' => true, ...],
    'htmlPolicy' => ['allowedTags' => [...], 'allowedClasses' => false, ...],
]
```

### `apply(Texy $texy, array $config): void`

Aplikuje konfiguraci na Texy instanci. **Výchozí stav: vše zakázáno.** Povolí se jen to, co je v `$config`.

```php
Texyla\Config::apply($texy, $config);
```

Hodí `\InvalidArgumentException` při nevalidní struktuře.

### `toJson(array $config): string`

Serializuje konfiguraci do JSON. HTML citlivé znaky jsou zakódovány pomocí `JSON_HEX_*`. Při vkládání do HTML atributu je přesto nutné provést HTML escapování pomocí `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

## `Texyla\Endpoint`

HTTP endpoint pro AJAX náhled.

### `handle(): void`

Přečte vstup, zpracuje text přes Texy, vrátí JSON.

```php
(new Texyla\Endpoint())->handle();
```

### `render(string $text, array $texyConfig): string`

Veřejná metoda pro server-side render se stejnou konfigurací, jakou používá náhled. **Garantuje shodu mezi náhledem a skutečným renderováním.**

```php
$html = (new Texyla\Endpoint())->render($text, $texyConfig);
```

## Bezpečnostní konstanta `TEXYLA_ENTRY`

PHP soubory v balíčku `Texyla/PHP/` (kromě `functions.php`) kontrolují, zda je definována konstanta `TEXYLA_ENTRY`. Bez ní skončí s HTTP 403.

**Hostitelská aplikace musí definovat `TEXYLA_ENTRY` ve svém vstupním skriptu** před použitím Texyly:

```php
define('TEXYLA_ENTRY', true);
require __DIR__ . '/vendor/autoload.php';
```

To zabraňuje přímému HTTP přístupu k PHP souborům balíčku.
```