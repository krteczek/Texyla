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
    'texyla-endpoint.php',    // URL AJAX endpointu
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
| `$language` | `?string` | Jazyk rozhraní editoru (`cs`, `en`); `null` = výchozí jazyk knihovny. Neplatný kód vyhodí `InvalidArgumentException` |
| `$languageSwitch` | `bool` | Zobrazit v toolbaru tlačítko přepnutí jazyka |

**Vrací:** `array<string, string>` – atributy `data-texyla`, `data-texyla-config`, `data-endpoint`, `data-theme`, `data-assets-base` a podle parametrů též `data-assets-version`, `data-lang`, `data-lang-switch`.

## `Texyla\Config`

Extrakce a aplikace serializovatelné konfigurace Texy 4.

`Config` je veřejná fasáda. Implementace je rozdělená do interních tříd (`ConfigLoader`, `ConfigExtractor`, `ConfigApplier`, `ServerCap`, `ConfigMessages`, `TexyConfigRules`), které jsou označené `@internal` a nejsou součástí stabilního API. Používejte vždy metody `Config`.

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

Protne klientskou konfiguraci se serverovým stropem.

```php
$result = Texyla\Config::constrain($clientConfig, $serverConfig);
// $result['config'] = zúžená konfigurace
// $result['messages'] = zprávy o omezení
```

**Pravidla:**
- `allowedSyntax` — průnik (klient může mít jen to, co server povoluje).
- `config` — server přebije klienta, i když klient blok `config` vynechal nebo poslal neplatně.
- `htmlPolicy` — průnik.

**Vrací:**

```php
[
    'config' => [...],  // zúžená konfigurace
    'messages' => [
        'error' => [...],
        'warning' => [...],  // SERVER_RESTRICTED_SYNTAX, SERVER_FORCED_CONFIG, ...
    ],
]
```

### `toJson(array $config): string`

Serializuje konfiguraci do JSON. HTML citlivé znaky jsou zakódovány pomocí `JSON_HEX_*`. Při vkládání do HTML atributu je přesto nutné provést HTML escapování pomocí `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

### `loadValidSyntaxKeys(): array`

Načte registr platných syntaxí z `Texyla/config/valid-syntax-keys.json`. Vrací `list<string>`. Slouží jako jediný zdroj pravdy pro validaci syntaxí.

### `loadServerConfig(?string $configDir = null): array`

Načte serverový strop z `texyla-security.json`.

**Pořadí hledání:**
1. `$configDir/texyla-security.json` (pokud je zadán).
2. `TEXYLA_CONFIG_DIR/texyla-security.json` (pokud je konstanta definovaná).
3. `Texyla/config/texyla-security.json` (dodávaný s knihovnou).

**Vrací:** `array<string, mixed>` – serverový strop (nebo `[]` pro žádný strop).

### `loadEndpointContentType(): array`

Načte Content-Type hlavičky z `Texyla/config/endpoint-content-type.json`.

**Vrací:**

```php
[
    'request' => 'application/json; charset=utf-8',
    'response' => 'application/json; charset=utf-8',
]
```

## `Texyla\Endpoint`

HTTP endpoint pro AJAX náhled a programové renderování.

### `__construct(RequestBodyReader $input, ResponseEmitter $output, RequestContext $context, ?array $serverConfig = null)`

**Parametry:**

| Parametr | Typ | Význam |
|---|---|---|
| `$input` | `RequestBodyReader` | Čte vstup (default `PhpInputStream`). |
| `$output` | `ResponseEmitter` | Posílá odpověď (default `PhpResponseEmitter`). |
| `$context` | `RequestContext` | HTTP kontext (default `PhpRequestContext`). |
| `$serverConfig` | `?array` | Serverový strop (default `null` → načte se z `texyla-security.json`). |

**Pozn.:** `$serverConfig` má přednost před souborem. `[]` znamená „žádný strop“.

### `handle(): void`

Zpracuje **HTTP požadavek** a pošle JSON odpověď. Volá se **jen z HTTP skriptu** (např. `texyla-endpoint.php`).

```php
// texyla-endpoint.php
(new Texyla\Endpoint())->handle();
```

**Chování:**
1. Zkontroluje metodu (POST) → `405` při jiné.
2. Zkontroluje Content-Type → `415` při jiném.
3. Přečte vstup (max `TEXYLA_MAX_REQUEST_SIZE` bajtů).
4. Zparsuje JSON → `400` při chybě.
5. Zkontroluje `text` (max `TEXYLA_MAX_INPUT_LENGTH` znaků) → `413` při překročení.
6. Zrenderuje text přes Texy 4.
7. Pošle JSON odpověď (viz `json-contract.md`).

**Pozn.:** `handle()` čte `php://input`, kontroluje `$_SERVER` a posílá hlavičky. **Nevolejte ho z PHP aplikace** — k tomu slouží `render()`.

### `render(string $text, array $texyConfig): string`

Veřejná metoda pro **server-side render** se stejnou konfigurací, jakou používá náhled. Volá se z **PHP aplikace** (mimo HTTP kontext).

```php
// PHP aplikace
$html = (new Texyla\Endpoint())->render($text, $config);
```

**Pozn.:**
- `render()` nepoužívá HTTP — bere text a konfiguraci, vrací HTML.
- Prázdný text (i jen bílé znaky) vrací prázdné HTML bez spuštění Texy.
- Používá serverový strop (přes `getServerConfig()`).

## Umístění souborů

PHP soubory v `Texyla/PHP/` obsahují jen definice tříd a žádný kód, který by se při přímém načtení provedl. Ochrana spočívá v umístění: knihovna se načítá přes `vendor/autoload.php` mimo webroot a veřejné jsou jen vstupní skripty (`public/texyla/texyla-endpoint.php`) a statické assety. Starší verze vyžadovaly konstantu `TEXYLA_ENTRY`; už se nekontroluje a existující `define('TEXYLA_ENTRY', true)` lze odstranit.

## Bezpečnostní konfigurace

Endpoint používá tyto konstanty (musí být definované před použitím):

| Konstanta | Typ | Význam |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int` | Max. velikost celého HTTP těla v bajtech. |
| `TEXYLA_MAX_INPUT_LENGTH` | `int` | Max. délka textu v počtu znaků. |
| `TEXYLA_LOG_ERRORS` | `bool` | Zda logovat chyby přes `error_log()`. |

**Pozn.:** Pokud `TEXYLA_MAX_REQUEST_SIZE` nebo `TEXYLA_MAX_INPUT_LENGTH` nejsou definované, Endpoint vrátí HTTP 500 (a zaloguje chybu, pokud je `TEXYLA_LOG_ERRORS` dostupné).

## Serverový strop (volitelný)

Konfiguraci instance posílá klient, protože endpoint nezná kontext hostitelské aplikace. Server ale musí mít možnost určit, co je na něm přípustné. K tomu slouží **serverový strop**: pole ve stejném tvaru, jako má konfigurace instance.

Strop načítá `Texyla\Config::loadServerConfig(?string $configDir = null)`. Hledá v tomto pořadí:

1. `$configDir/texyla-security.json` – adresář předaný jako argument funkce. `Endpoint` ho nepředává, takže pro `new Endpoint()` tento krok neplatí.
2. `TEXYLA_CONFIG_DIR/texyla-security.json` – konstanta definovaná hostitelskou aplikací.
3. `Texyla/config/texyla-security.json` – soubor dodávaný s knihovnou.

Soubor v adresáři aplikace se použije, jen když existuje. Když neexistuje, sáhne se po dodávaném. Když existuje a je rozbitý (neplatný JSON nebo struktura), Endpoint vrátí HTTP 500 – bezpečnostní politika se nikdy nesmí tiše změnit na jinou.

**Příklad `texyla-security.json`:**

```json
{
    "serverConfig": {
        "allowedSyntax": [
            "phrase/strong",
            "phrase/em",
            "heading/surrounded",
            "heading/underlined"
        ]
    }
}
```

Soubor dodávaný s Texylou obsahuje rozumný výchozí strop: běžné formátování, odkazy, seznamy, tabulky, obrázky a bloky kódu ano; raw HTML (`html/tag`, `block/html`) a `script` ne.

**Pravidla:**
- Strop může jen **zúžit**, nikdy rozšířit (průnik, ne sloučení).
- Co strop nezmíní, zůstává na klientovi.
- Klíč `allowedSyntax` nebo `htmlPolicy`, který klient vůbec neposlal, se stropem nedoplňuje.
- U `config` serverová hodnota přebíjí klientskou a vynucuje se vždy, i když klient blok `config` vynechal nebo poslal neplatně.
- Každé omezení se ohlásí varováním (`SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`).
- Neplatný strop je chyba nasazení: `InvalidArgumentException` → HTTP 500.

**Konstruktor má přednost před souborem:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop

// Programové volání (PHP aplikace)
$html = (new Texyla\Endpoint())->render($text, $config);                        // strop z texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);        // bez stropu
$html = (new Texyla\Endpoint(serverConfig: $jinyStrop))->render($text, $config); // vlastní strop
```

**Pozn.:** `handle()` je pro HTTP, `render()` pro programové volání. Oba používají `getServerConfig()` (pokud není `serverConfig` zadán v konstruktoru, načte se z `texyla-security.json`).
```

## JavaScriptové API (`window.Texyla`)

Po načtení `texyla.js` je k dispozici globální objekt `window.Texyla`:

| Metoda | Význam |
|---|---|
| `version` | Verze knihovny. |
| `init(textarea, options?)` | Inicializuje editor nad jednou textareou, vrací instanci. |
| `initAll(root?, options?)` | Inicializuje všechny editory v kořeni (výchozí `document`), vrací pole instancí. |
| `getInstance(textarea)` | Instance pro textareu, nebo `null`. |
| `getInstances()` | Všechny aktivní instance. |
| `destroy(textarea)` | Ukončí instanci nad textareou a obnoví její původní stav. Idempotentní. |
| `destroyAll()` | Ukončí všechny aktivní instance. |
| `getGlobalErrors()` / `clearGlobalErrors()` | Globální chyby knihovny (např. z `initAll()`). |

Instance editoru (`TexylaEditor`) má metody `getValue()`, `setValue(text)`, `focus()`, `refreshPreview()`, `getElement()`, `getErrors()`, `addError(...)`, `clearErrors()`, `getLanguage()`, `setLanguage(language)` a `destroy()`.

`destroy()` se hodí pro dynamicky generované textarey v interaktivních rozhraních: zavře dialogy i náhled, zruší probíhající požadavky, odstraní vlastní DOM a vrátí textareu na původní místo se zachovaným obsahem, takže ji lze znovu inicializovat. Podrobný kontrakt životního cyklu popisuje `lifecycle.md`.
