---

## 1. `Texyla/doc/cs/api.md`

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
    'allowedSyntax' => ['phrase/strong', 'phrase/em', ...],
    'warnings' => [
        [
            'code' => 'unknown-syntax',
            'message' => 'Syntaxe "blog/mention" je povolena ve vašem nastavení Texy, ale Texyla ji nezná. Z důvodu bezpečnosti byla ignorována.',
            'syntax' => 'blog/mention',
        ],
    ],
    'config' => ['locale' => 'cs', 'typography' => true, ...],
    'htmlPolicy' => ['allowedTags' => [...], 'allowedClasses' => false, ...],
]
```

**Pozn.:** `allowedSyntax` obsahuje **jen syntaxe z `valid-syntax-keys.json`**. Ostatní povolené syntaxe (uživatelské) se přesouvají do `warnings`.

### `apply(Texy $texy, array $config): array`

Aplikuje konfiguraci na Texy instanci. **Výchozí stav: vše zakázáno.** Povolí se jen to, co je v `$config`.

```php
$messages = Texyla\Config::apply($texy, $config);
```

**Vrací strukturu zpráv:**

```php
[
    'error' => [
        ['code' => 'INVALID_ALLOWED_SYNTAX', 'message' => '...'],
    ],
    'warning' => [
        ['code' => 'UNKNOWN_SYNTAX', 'message' => '...'],
    ],
]
```

**Neplatné položky se nevyhazují jako výjimka** — přesouvají se do `error` nebo `warning` a zpracování pokračuje. Platné položky se aplikují.

### `toJson(array $config): string`

Serializuje konfiguraci do JSON. HTML citlivé znaky jsou zakódovány pomocí `JSON_HEX_*`. Při vkládání do HTML atributu je přesto nutné provést HTML escapování pomocí `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

### `loadValidSyntaxKeys(): array`

Načte registr platných syntaxí z `Texyla/config/valid-syntax-keys.json`. Vrací `list<string>`. Slouží jako jediný zdroj pravdy pro validaci syntaxí.
