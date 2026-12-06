# Veřejné API

Texyla poskytuje tři třídy a jednu tovární funkci.

## `Texyla\editor(): Editor`

Tovární funkce pro vytvoření instance `Editor`.

```php
$editor = Texyla\editor();
```

## `Texyla\Editor`

Připravuje HTML atributy pro `<textarea>`.

### `getAttributes(Texy $texy, string $endpoint, string $theme = 'default', string $assetsBaseUrl = 'texyla', ?string $assetsVersion = null): array<string, string>`

Vrátí mapu HTML atribut → hodnota. Hodnoty jsou escapované pro HTML atributový kontext.

`$assetsVersion` je nepovinná verze assetů: připojí se jako `?v=…` k CSS tématu i k ikonám, aby prohlížeč po úpravě tématu nesáhl po staré kopii z cache. V praxi se předává čas změny souboru (`filemtime`).

`$assetsBaseUrl` je **veřejná URL cesta**, na které hostitelská aplikace assety servíruje – nikoli cesta na disku. Musí odpovídat umístění `texyla.js`, `themes/` a `texyla.png` v docrootu (například `assets`).

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,                  // instance Texy\Texy
    'texyla-endpoint.php',  // URL AJAX endpointu
    'default',              // téma
    'assets',               // veřejná URL cesta k assetům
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
| `$assetsBaseUrl` | `string` | Veřejná URL cesta k assetům (`themes/`, `texyla.js`, `texyla.png`) |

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

### `constrain(array $requested, array $server): array`

Protne klientskou konfiguraci se serverovým stropem. Strop má stejný tvar jako konfigurace instance a může ji jen **zúžit**, nikdy rozšířit. Slouží k tomu, aby hostitelská aplikace určila, co je na jejím serveru přípustné, aniž by Texyla rozhodovala za ni.

```php
$result = Texyla\Config::constrain($texyConfig, $serverConfig);

$effective = $result['config'];
$messages = $result['messages']; // varování SERVER_*
```

Co strop omezí, vrací jako varování: `SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`. Neplatný strop vyhodí `\InvalidArgumentException`.

### `toJson(array $config): string`

Serializuje konfiguraci do JSON. HTML citlivé znaky jsou zakódovány pomocí `JSON_HEX_*`. Při vkládání do HTML atributu je přesto nutné provést HTML escapování pomocí `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

### `loadValidSyntaxKeys(): array`

Načte registr platných syntaxí z `Texyla/config/valid-syntax-keys.json`. Vrací `list<string>`. Slouží jako jediný zdroj pravdy pro validaci syntaxí.

### `loadServerConfig(?string $configDir = null): array`

Načte serverový strop. Soubor `texyla-security.json` hledá nejdřív v `$configDir`, pak v adresáři z konstanty `TEXYLA_CONFIG_DIR`, a když tam není, použije dodávaný `Texyla/config/texyla-security.json`. Vrací pole ve tvaru konfigurace instance, nebo prázdné pole, když žádný strop není. Neplatný soubor vyhodí `\RuntimeException` (chyba nasazení) – tiše se na dodávaný soubor nepřepíná.
