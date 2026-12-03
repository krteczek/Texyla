## `Texyla\Endpoint`

HTTP endpoint pro AJAX náhled.

### `handle(): void`

Přečte vstup, zpracuje text přes Texy, vrátí JSON.

```php
(new Texyla\Endpoint())->handle();
```

**Chování:**

- Přečte JSON z `php://input` (max `TEXYLA_MAX_REQUEST_SIZE` bajtů).
- Zvaliduje základní požadavek.
- Zkontroluje `TEXYLA_MAX_INPUT_LENGTH`.
- Aplikuje konfiguraci (`Config::apply()`).
- Vyrenderuje text přes Texy 4.
- Vrátí JSON odpověď (viz `json-contract.md`).

### `render(string $text, array $texyConfig): string`

Veřejná metoda pro server-side render se stejnou konfigurací, jakou používá náhled. **Garantuje shodu mezi náhledem a skutečným renderováním.**

```php
$html = (new Texyla\Endpoint())->render($text, $texyConfig);
```

**Pozn.:** Prázdný text vrací prázdné HTML bez spuštění Texy.

## Bezpečnostní konstanta `TEXYLA_ENTRY`

PHP soubory v balíčku `Texyla/PHP/` (kromě `functions.php`) kontrolují, zda je definována konstanta `TEXYLA_ENTRY`. Bez ní skončí s HTTP 403.

**Hostitelská aplikace musí definovat `TEXYLA_ENTRY` ve svém vstupním skriptu** před použitím Texyly:

```php
define('TEXYLA_ENTRY', true);
require __DIR__ . '/vendor/autoload.php';
```

To zabraňuje přímému HTTP přístupu k PHP souborům balíčku.