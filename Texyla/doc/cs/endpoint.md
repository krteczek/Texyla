# Endpoint

## `Texyla\Endpoint`

HTTP endpoint pro AJAX náhled.

### `__construct(RequestBodyReader $input, ResponseEmitter $output, RequestContext $context, ?array $serverConfig)`

Všechny parametry jsou nepovinné (výchozí hodnoty čtou vstup PHP a odpověď posílají přímo). Čtvrtý parametr, `serverConfig`, je **serverový strop** ve stejném tvaru, jako má konfigurace instance:

- `null` (výchozí) — použije se strop z `texyla-security.json` (hledá se v adresáři z `TEXYLA_CONFIG_DIR`, jinak v balíčku),
- `[]` — žádný strop, platí přesně to, co pošle klient,
- pole — vlastní strop pro tento endpoint.

```php
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop
```

Strop může konfiguraci jen zúžit; co omezí, ohlásí jako varování. Podrobnosti viz [Bezpečnost](security.md).

### `handle(): void`

Přečte vstup, zpracuje text přes Texy, vrátí JSON.

```php
(new Texyla\Endpoint())->handle();
```

**Chování:**

- Přečte JSON z `php://input` (max `TEXYLA_MAX_REQUEST_SIZE` bajtů).
- Zvaliduje základní požadavek.
- Zkontroluje `TEXYLA_MAX_INPUT_LENGTH`.
- Protne konfiguraci se serverovým stropem (`Config::constrain()`).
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

**Nenahrazuje však správné umístění.** Knihovna (`Texyla/PHP/`) do webrootu
nepatří; veřejný je pouze endpoint a statické assety. Document root by měl
mířit na `public/` (nebo jiný adresář, který obsahuje jen veřejné soubory).

## Umístění

Endpoint je součástí hostitelské aplikace. Může ležet kdekoli, kde ho aplikace
zpřístupní – v tomto repu je to `public/endpoint.php`. Knihovna se načítá
z `vendor/autoload.php` mimo webroot.