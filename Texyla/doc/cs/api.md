# Veřejné API

Hlavní veřejné API tvoří třídy `Texyla\Editor`, `Texyla\Config` a `Texyla\Endpoint` a tovární funkce `Texyla\editor()`. Veřejné jsou dále pomocné typy `Texyla\EndpointRequest`, `Texyla\EndpointException` a `Texyla\SecurityConfiguration` a rozhraní a implementace v namespace `Texyla\Http` (`RequestBodyReader`, `ResponseEmitter`, `RequestContext` a jejich PHP implementace), které slouží k nahrazení vstupů a výstupů endpointu. Interní třídy označené `@internal` (`ConfigLoader`, `ConfigExtractor`, `ConfigApplier`, `ServerCap`, `ConfigMessages`, `TexyConfigRules`) nejsou součástí stabilního API.

## `Texyla\editor(): Editor`

Tovární funkce pro vytvoření instance `Editor`.

```php
$editor = Texyla\editor();
```

## `Texyla\Editor`

Připravuje HTML atributy pro `<textarea>`.

### `getAttributes(Texy $texy, string $endpoint, string $theme = 'classic', string $assetsBaseUrl = 'texyla', ?string $assetsVersion = null, ?string $language = null, bool $languageSwitch = false, ?array $toolbar = null, ?int $maxBytes = null, ?array $languages = null): array<string, string>`

Vrátí mapu HTML atribut → hodnota. Hodnoty jsou escapované pro HTML atributový kontext.

`$assetsVersion` je volitelná verze assetů: připojí se jako `?v=…` k CSS tématu, ikonám i jazykovým balíčkům, aby prohlížeč po úpravě tématu nepoužil starou kopii z cache. V praxi se předává čas poslední úpravy souboru (`filemtime`). Prázdný řetězec se stejně jako `null` vynechá a atribut `data-assets-version` nevznikne.

`$assetsBaseUrl` je **veřejná URL cesta**, na které hostitelská aplikace servíruje assety — ne cesta na disku. Musí odpovídat umístění `texyla.js`, `themes/`, `lang/` a `texyla.png` v document rootu (výchozí publish do `public/texyla/` odpovídá `/texyla`).

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,                  // instance Texy\Texy
    '/texyla/texyla-endpoint.php',  // URL AJAX endpointu
    'classic',                      // téma
    '/texyla',                      // veřejná URL cesta k assetům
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
| `$theme` | `string` | Název tématu (`classic` výchozí, `light`, `modern`) |
| `$assetsBaseUrl` | `string` | Veřejná URL cesta k assetům (`themes/`, `lang/`, `texyla.js`, `texyla.png`) |
| `$assetsVersion` | `?string` | Verze assetů pro cache (`?v=…`); `null` i prázdný řetězec atribut vynechá |
| `$language` | `?string` | Jazyk rozhraní editoru: libovolný 2–3písmenný kód (např. `cs`, `en`, `de`), ořízne se a převede na malá písmena; `null`, prázdný řetězec i samotné bílé znaky atribut vynechají a použije se výchozí `en`. `cs` a `en` jsou zapečené v editoru, pro další kód editor načte balíček `lang/<kód>.json` z assetů a při selhání tiše použije angličtinu (viz [Editor](editor.md)). Jiný tvar vyhodí `InvalidArgumentException` |
| `$languageSwitch` | `bool` | Zobrazit v toolbaru tlačítko přepnutí jazyka (jen `true` přidá atribut) |
| `$toolbar` | `?array` | Volitelná mapa toolbaru z publikovaného `toolbar.json`; `null` atribut vynechá |
| `$maxBytes` | `?int` | Velikost databázového pole aplikace v bajtech pro počítadlo bajtů v editoru; `null` (výchozí) počítadlo nezobrazí. Kladné celé číslo, jinak `InvalidArgumentException`. Aplikace předává velikost svého pole; editor počítá skutečné UTF-8 bajty a jen varuje při překročení, nic nevynucuje a limit se neposílá do endpointu (viz [Editor](editor.md)). Atribut `data-texyla-max-bytes` může aplikace napsat i sama bez tohoto parametru. |
| `$languages` | `?array` | Seznam kódů jazyků pro přepínač jazyka, například `['cs', 'en', 'de']`; připraví atribut `data-lang-list` v daném pořadí. Každý kód se ořízne, převede na malá písmena a musí být 2–3písmenný, duplicity se odstraní; jiný tvar vyhodí `InvalidArgumentException`. `null` i prázdné pole atribut vynechají a seznam pro přepínač se pak bere z `lang/index.json` vytvořeného příkazem publish. Ručně přidaný balíček bez publish proto do seznamu uveďte tady. |

**Vrací:** `array<string, string>` – atributy `data-texyla`, `data-texyla-config`, `data-endpoint`, `data-theme`, `data-assets-base` a podle parametrů též `data-texyla-toolbar`, `data-assets-version`, `data-lang`, `data-lang-switch`, `data-texyla-max-bytes`, `data-lang-list`.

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
            'message' => 'Syntax "blog/mention" is enabled in your Texy configuration, but Texyla does not know it. It was ignored for security reasons.',
            'syntax' => 'blog/mention',
        ],
    ],
    'config' => ['typography' => true, 'locale' => 'cs', 'locales' => [...], 'headingBalancing' => 'dynamic', ...],
    'htmlPolicy' => ['allowedTags' => [...], 'allowedClasses' => false, ...],
    'urlPolicy' => ['linkSchemes' => [], 'imageSchemes' => []],
    'htmlOutput' => ['indent' => true, 'lineWrap' => 80, ...],
]
```

**Pozn.:** `allowedSyntax` obsahuje **jen syntaxe z `valid-syntax-keys.json`**. Ostatní povolené syntaxe (uživatelské) se přesouvají do `warnings`. Zprávy jsou vždy anglicky; klient si je překládá podle kódu a parametrů. `config` obsahuje všechny serializovatelné vlastnosti včetně `locales` a `headingBalancing` (řetězec `dynamic`/`fixed`), ale **bez mapy `emoticons`** – ta se nepřenáší a žije v serverovém souboru `texyla-emoticons.json` (viz `loadEmoticons()` níže a [Konfigurace](configuration.md)); `htmlOutput` všechny kromě `imageBasePath`. Closure a vlastní syntaxe/passy/renderery se nepřenášejí (viz [Konfigurace](configuration.md)).

### `apply(Texy $texy, array $config): array`

Aplikuje konfiguraci na Texy instanci. **Výchozí stav: syntaxe i HTML politika jsou zakázané** (`allowedSyntax` vše `false`, `htmlPolicy` vše `false`) a povolí se jen to, co je v `$config`. Bloky `config` a `htmlOutput` se takto neresetují: klíče, které v nich chybí, si ponechají hodnoty z předané Texy instance (při opakovaném použití téže instance tedy hodnoty z předchozího volání). `urlPolicy` se resetuje na „žádné schéma povoleno“ a povolí se jen schémata z platných seznamů schémat. Mapa `emoticons` se z konfigurace neaplikuje vůbec – není přenášeným klíčem a klientem poslaná se ignoruje s varováním jako neznámý klíč; endpoint ji nastavuje ze serverového souboru (viz `loadEmoticons()` níže). Validace je jen strukturální; neplatný seznam `urlPolicy` (není seznam řetězců, nebo schéma mimo registr `url-schemes.json`) se neaplikuje, zůstane „žádné schéma“ a ohlásí se jako chyba. Kontrakt nese seznamy schémat, nikdy vzor.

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

**Neplatné položky se nevyhazují jako výjimka** — přesouvají se do `error` nebo `warning` a zpracování pokračuje. Platné položky se aplikují. Neznámá syntaxe skončí vždy jako varování `UNKNOWN_SYNTAX` v `warning`.

### `constrain(array $requested, array $server): array`

Protne klientskou konfiguraci se serverovým stropem. Strop má tvar části konfigurace instance – smí obsahovat jen `allowedSyntax`, `config`, `htmlPolicy` a `urlPolicy`, a z `config` jen původních osm klíčů – a může ji jen **zúžit**, nikdy rozšířit. Blok `htmlOutput` ani nové klíče `config` (`locales`, `headingBalancing`, `headingMoreMeansHigher`) ve stropu nejsou přípustné (neplatný strop, `InvalidArgumentException`) a strop je nijak neomezuje. Sekce `urlPolicy` ve stropu nese seznamy schémat `linkSchemes`/`imageSchemes`, ne vzory; chybí-li, platí dodávaná výchozí schémata. Nepřípustný je ve stropu i klíč `emoticons` – není to přenášený klíč `config` a strop se mapy emotikonů nijak netýká (ta má vlastní serverový soubor, viz `loadEmoticons()` níže). Slouží k tomu, aby hostitelská aplikace určila, co je na jejím serveru přípustné, aniž by to Texyla rozhodovala za ni.

```php
$result = Texyla\Config::constrain($clientConfig, $serverConfig);
// $result['config'] = zúžená konfigurace
// $result['messages'] = zprávy o omezení
```

**Pravidla:**
- `allowedSyntax` — průnik (klient může mít jen to, co server povoluje). Klíč, který klient vůbec neposlal, se stropem nedoplňuje.
- `config` — server přebije klienta, i když klient blok `config` vynechal nebo poslal neplatně. Neplatný tvar klientského bloku `config` se ohlásí chybou `INVALID_TEXY_CONFIG` v `messages.error`. Platí jen pro osm klíčů stropu; ostatní klíče `config` zůstávají na klientovi.
- `urlPolicy` — průnik klientských seznamů schémat se seznamy stropu (chybějící sekce = dodávaná výchozí schémata). Klientský blok, který chybí nebo je neplatný, se nedoplňuje – `apply()` použije „žádné schéma“, případně ohlásí chybu.
- `htmlOutput` — strop se ho nedotýká; projde tak, jak ho poslal klient, a validuje ho až `apply()`.
- `htmlPolicy` — průnik po jednotlivých klíčích. Podklíč, který klient neposlal, se nedoplňuje ani nevaruje.

**Varování:** Ne každé omezení se ohlásí. Odebraná syntaxe dá varování `SERVER_RESTRICTED_SYNTAX`, změněná hodnota `htmlPolicy` varování `SERVER_RESTRICTED_HTML_POLICY` a seznam `urlPolicy`, ze kterého strop odebral schéma, varování `SERVER_RESTRICTED_URL_POLICY`. `SERVER_FORCED_CONFIG` ale vznikne jen tehdy, když klient daný klíč `config` poslal a jeho hodnota se od serverové lišila; vynechaný klíč nebo blok se vynutí tiše.

Neplatný strop vyhodí `\InvalidArgumentException`.

**Vrací:**

```php
[
    'config' => [...],  // zúžená konfigurace
    'messages' => [
        'error' => [...],    // např. INVALID_TEXY_CONFIG
        'warning' => [...],  // SERVER_RESTRICTED_SYNTAX, SERVER_FORCED_CONFIG, ...
    ],
]
```

### `toJson(array $config): string`

Serializuje konfiguraci do JSON s příznaky `JSON_THROW_ON_ERROR`, `JSON_UNESCAPED_SLASHES`, `JSON_UNESCAPED_UNICODE` a `JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT` pro HTML citlivé znaky. Neplatné UTF-8 ve vstupu vyhodí `JsonException`. Při vkládání do HTML atributu je přesto nutné provést HTML escapování pomocí `htmlspecialchars()`.

```php
$json = Texyla\Config::toJson($config);
```

### `loadValidSyntaxKeys(): array`

Načte registr platných syntaxí z `Texyla/config/valid-syntax-keys.json`. Vrací `list<string>`. Slouží jako jediný zdroj pravdy pro validaci syntaxí. Chyba načtení nebo neplatná struktura souboru vyhodí `\RuntimeException`.

### `loadServerConfig(?string $configDir = null): array`

Načte serverový strop z `texyla-security.json`. **Není to kaskáda přes všechny tři zdroje** — použije se nejvýše jeden adresář aplikace:

- Je-li `$configDir` zadán (i jako prázdný řetězec), konstanta `TEXYLA_CONFIG_DIR` se vůbec nekonzultuje. Existuje-li `$configDir/texyla-security.json`, použije se; jinak (včetně prázdného řetězce) se použije soubor dodávaný s knihovnou.
- Je-li `$configDir` `null` a konstanta `TEXYLA_CONFIG_DIR` je definovaná, musí být neprázdný řetězec (jinak `\RuntimeException`). Existuje-li v ní `texyla-security.json`, použije se; jinak dodávaný soubor.
- Bez argumentu i konstanty se použije `Texyla/config/texyla-security.json` dodávaný s knihovnou. Ten strop obsahuje, takže návrat `[]` („žádný strop“) nastane jen tehdy, když použitý soubor strop nedefinuje.

**Tvar souboru:** Kořen musí být JSON objekt. `{}` znamená žádný strop, stejně jako `{"serverConfig": null}` a `{"serverConfig": {}}`. Top-level pole `[]` je neplatné, `"serverConfig": []` je neplatné a neznámý top-level klíč je chyba — prázdné pole se nikdy neslije s prázdným objektem.

**Výjimky:** Strukturální chyby (nenačitatelný soubor, neplatný JSON, špatný tvar popsaný výše) vyhodí `\RuntimeException` a nikdy se tiše nespadne na jiný soubor. Sémantická validace hodnot stropu probíhá až v `constrain()`, které při neplatných hodnotách vyhodí `\InvalidArgumentException`. V endpointu obojí znamená HTTP 500.

**Vrací:** `array<string, mixed>` – serverový strop, nebo `[]` pro žádný strop.

Ve stejném adresáři aplikace leží i druhý serverový soubor, `texyla-emoticons.json` s mapou emotikonů; načítá ho `loadEmoticons()` níže a hledání adresáře je pro oba soubory totožné.

### `loadEmoticons(?string $configDir = null): array`

Načte mapu emotikonů ze serverového souboru `texyla-emoticons.json`. Mapa není součástí přenosu konfigurace (klíč `config.emoticons` se přes textareu nepřenáší a klient ji nemůže ovlivnit); soubor je jedno místo k nastavení sdílené endpointem pro náhled i hostitelskou aplikací pro vlastní render. Hledání je stejné jako u `loadServerConfig()` – **není to kaskáda**, použije se nejvýše jeden adresář aplikace:

- Je-li `$configDir` zadán (i jako prázdný řetězec), konstanta `TEXYLA_CONFIG_DIR` se vůbec nekonzultuje. Existuje-li `$configDir/texyla-emoticons.json`, použije se; jinak (včetně prázdného řetězce) se použije soubor dodávaný s knihovnou.
- Je-li `$configDir` `null` a konstanta `TEXYLA_CONFIG_DIR` je definovaná, musí být neprázdný řetězec (jinak `\RuntimeException`). Existuje-li v ní `texyla-emoticons.json`, použije se; jinak dodávaný soubor.
- Bez argumentu i konstanty se použije `Texyla/config/texyla-emoticons.json` dodávaný s knihovnou, s nativní mapou Texy (10 klíčů).

**Tvar souboru:** holá mapa emotikon → náhrada, bez obálky, například `{":-)": "🙂", ";-)": "😉"}`. Klíče i hodnoty musí být řetězce. Prázdná mapa `{}` je legitimní a znamená „žádní smajlíci“. Kořen `[]` místo objektu je neplatný a klíč nesmí být kanonické celé číslo (`"0"`, `"1"`, `"-2"`, …), které by PHP v poli změnilo na int (nekanonické klíče jako `"08"` projdou).

**Výjimky:** Existující, ale neplatný soubor (nečitatelný, špatný JSON, `[]` místo objektu, neřetězcové hodnoty, kanonický číselný klíč) vyhodí `\RuntimeException` a nikdy se tiše nespadne na dodávanou ani prázdnou mapu. V endpointu to znamená HTTP 500.

**Vrací:** `array<string, string>` – mapu emotikonů, případně `[]` pro žádní smajlíci.

**Použití v aplikaci** – tutéž mapu, jakou použije endpoint pro náhled:

```php
// $texy je instance aplikace nastavená podle jejích pravidel
// (pro nedůvěryhodný vstup např. Texy\Configurator::safeMode($texy, true);)
$texy->config->emoticons = Texyla\Config::loadEmoticons();
```

### `loadEndpointContentType(): array`

Načte Content-Type hlavičky z `Texyla/config/endpoint-content-type.json`. Chyba načtení nebo neplatná struktura vyhodí `\RuntimeException`; loader kontroluje jen přítomnost klíčů `request` a `response` a to, že jsou řetězce — přesnou hodnotu nevynucuje.

**Vrací:**

```php
[
    'request' => 'application/json; charset=utf-8',
    'response' => 'application/json; charset=utf-8',
]
```

## `Texyla\Endpoint`

HTTP endpoint pro AJAX náhled a programové renderování.

### `__construct(RequestBodyReader $input = new PhpInputStream(), ResponseEmitter $output = new PhpResponseEmitter(), RequestContext $context = new PhpRequestContext(), ?array $serverConfig = null, ?array $emoticons = null)`

Typy parametrů jsou z namespace `Texyla\Http`.

**Parametry:**

| Parametr | Typ | Význam |
|---|---|---|
| `$input` | `Texyla\Http\RequestBodyReader` | Čte vstup (výchozí `Texyla\Http\PhpInputStream`). |
| `$output` | `Texyla\Http\ResponseEmitter` | Posílá odpověď (výchozí `Texyla\Http\PhpResponseEmitter`). |
| `$context` | `Texyla\Http\RequestContext` | HTTP kontext (výchozí `Texyla\Http\PhpRequestContext`). |
| `$serverConfig` | `?array` | Serverový strop (výchozí `null` → načte se z `texyla-security.json`). |
| `$emoticons` | `?array` | Mapa emotikonů `array<string, string>` (výchozí `null` → načte se z `texyla-emoticons.json`). |

**Pozn.:** `$serverConfig` i `$emoticons` mají přednost před svým souborem a chovají se symetricky. U `$serverConfig` znamená `[]` „žádný strop“, u `$emoticons` znamená `[]` „žádní smajlíci“.

### `handle(): void`

Zpracuje **HTTP požadavek** a pošle JSON odpověď. Volá se **jen z HTTP skriptu** (např. vygenerovaného `texyla-endpoint.php`, který předtím načte autoloader a definuje bezpečnostní konstanty — samotné `(new Texyla\Endpoint())->handle();` bez nich nefunguje).

**Chování:**
1. Zkontroluje bezpečnostní konstanty (viz níže) → `500` při chybějící nebo neplatné, ještě před kontrolou metody.
2. Zkontroluje metodu (POST) → `405` při jiné.
3. Zkontroluje Content-Type proti hodnotě `request` z `endpoint-content-type.json` → `415` při jiném.
4. Přečte vstup (max `TEXYLA_MAX_REQUEST_SIZE` bajtů) → `413` při překročení.
5. Zparsuje JSON a zkontroluje základní požadavek včetně verze kontraktu (2) → `400` při chybě. Samostatný limit délky textu neexistuje; velikost hlídá jen limit těla.
6. Zrenderuje text přes Texy 4 – mapu emotikonů přitom bere z parametru `$emoticons`, jinak ze serverového souboru `texyla-emoticons.json` (neplatný existující soubor znamená HTTP `500`, nikdy tichý fallback) – a pošle JSON odpověď (viz `json-contract.md`); neprázdné `messages.error` znamená HTTP `422`, samotná varování `200`.

**Pozn.:** `handle()` čte `php://input`, kontroluje `$_SERVER` a posílá hlavičky. **Nevolejte ho z PHP aplikace** — k tomu slouží `render()`.

### `render(string $text, array $texyConfig, ?array $serverConfig = null, ?array $emoticons = null): string`

Veřejná metoda pro **server-side render** se stejnou konfigurací, jakou používá náhled. Volá se z **PHP aplikace** (mimo HTTP kontext).

```php
// PHP aplikace
$html = (new Texyla\Endpoint())->render($text, $config);
$html = (new Texyla\Endpoint())->render($text, $config, []);        // bez stropu (urlPolicy: dodávaná výchozí schémata)
$html = (new Texyla\Endpoint())->render($text, $config, $jinyStrop); // vlastní strop jen pro toto volání
```

**Pozn.:**
- `render()` nepoužívá HTTP — bere text a konfiguraci, vrací HTML.
- Třetí parametr `$serverConfig` má přednost před konstruktorem i souborem: `[]` strop pro toto volání vypne, `null` použije strop z konstruktoru, případně ze souboru.
- Čtvrtý parametr `$emoticons` se chová symetricky pro mapu emotikonů: předaná mapa má přednost před konstruktorem i souborem, `[]` pro toto volání znamená žádní smajlíci a `null` použije mapu z konstruktoru, případně ze souboru `texyla-emoticons.json`.
- Nekontroluje bezpečnostní konstanty ani limity velikosti vstupu — ty platí jen pro `handle()`. Strop výstupu 4 MiB platí i pro `render()`: HTML nad ním vyvolá `EndpointException` s kódem `OUTPUT_TOO_LARGE`.
- Zprávy z omezení stropem i z aplikace konfigurace zahazuje; vrací jen HTML. Výjimky (neplatný strop, rozbitý soubor stropu nebo emotikonů, chyba Texy) probublají volajícímu.
- Prázdný text (i jen bílé znaky) vrací prázdné HTML bez spuštění Texy.

## Umístění souborů

PHP soubory v `Texyla/PHP/` obsahují jen definice tříd a žádný kód, který by se při přímém načtení provedl. Ochrana spočívá v umístění: knihovna se načítá přes `vendor/autoload.php` mimo webroot a veřejné jsou jen vstupní skripty (`public/texyla/texyla-endpoint.php`) a statické assety. Starší verze vyžadovaly konstantu `TEXYLA_ENTRY`; už se nekontroluje a existující `define('TEXYLA_ENTRY', true)` lze odstranit.

## Bezpečnostní konfigurace

Endpoint používá tyto konstanty. **Obě jsou povinné** a musí být definované před použitím `handle()`:

| Konstanta | Typ | Význam |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int` | Max. velikost celého HTTP těla v bajtech, `1 <= hodnota < PHP_INT_MAX`. Vygenerovaný endpoint definuje 160 KiB = 163840 B. Samostatný limit délky textu neexistuje; vykreslené HTML má pevný strop 4 MiB (`Endpoint::MAX_OUTPUT_BYTES`, kód `OUTPUT_TOO_LARGE`). |
| `TEXYLA_LOG_ERRORS` | `bool` | Zda logovat interní chyby přes `error_log()`. |

Dřívější `TEXYLA_MAX_INPUT_LENGTH` se od kontraktu verze 2 nevyžaduje ani nečte; starší vygenerovaný endpoint s její definicí funguje dál a definici lze odstranit.

**Pozn.:** Konstanty se kontrolují jako první, před metodou i Content-Type: chybějící nebo neplatná konstanta (včetně `TEXYLA_LOG_ERRORS`) znamená HTTP 500, i pro požadavek jinou metodou než POST. Selhání načtení bezpečnostní konfigurace se zaloguje vždy, bez ohledu na `TEXYLA_LOG_ERRORS`; ostatní interní chyby se logují jen při `TEXYLA_LOG_ERRORS = true`.

## Serverový strop (volitelný)

Konfiguraci instance posílá klient, protože endpoint nezná kontext hostitelské aplikace. Server ale musí mít možnost určit, co je na něm přípustné. K tomu slouží **serverový strop**: pole ve tvaru části konfigurace instance (jen `allowedSyntax`, `config`, `htmlPolicy` a `urlPolicy`). Konfiguraci aplikace určuje aplikace přes svou instanci Texy a přenáší se přes textareu; strop je od ní oddělený a blok `htmlOutput` ani nové klíče `config` neobsahuje (viz [Konfigurace](configuration.md)).

Strop načítá `Texyla\Config::loadServerConfig(?string $configDir = null)`; přesná pravidla výběru souboru, tvaru `{}` vs. `[]` a výjimek popisuje sekce `loadServerConfig()` výše. Stručně: adresář aplikace se určí buď argumentem, nebo konstantou `TEXYLA_CONFIG_DIR` (ne obojím po sobě); když v něm soubor chybí, použije se dodávaný; když existuje a je rozbitý, Endpoint vrátí HTTP 500 – bezpečnostní politika se nikdy nesmí tiše změnit na jinou.

Ve stejném adresáři leží i `texyla-emoticons.json` s mapou emotikonů (holá mapa `{":-)": "🙂", ...}`, dodávaný soubor obsahuje nativní mapu Texy). Není to součást stropu ani přenosu konfigurace: strop se emotikonů netýká a klíč `emoticons` v něm není přípustný. Mapu načítá `Texyla\Config::loadEmoticons(?string $configDir = null)` se stejným hledáním adresáře; chybějící soubor znamená dodávanou mapu, prázdná mapa `{}` žádní smajlíci a neplatný existující soubor `RuntimeException`, v endpointu HTTP 500, bez tichého fallbacku. Aplikace si tutéž mapu načte přes `loadEmoticons()` pro vlastní render, takže náhled i render sdílejí jedno místo k nastavení. Podrobnosti viz sekce `loadEmoticons()` výše a [Bezpečnost](security.md).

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
- Klíč `allowedSyntax` nebo podklíč `htmlPolicy`, který klient vůbec neposlal, se stropem nedoplňuje ani nevaruje.
- U `config` serverová hodnota přebíjí klientskou a vynucuje se vždy, i když klient blok `config` vynechal nebo poslal neplatně. Strop smí vynutit jen původních osm klíčů `config`; `htmlOutput`, nové klíče `config` i `emoticons` ve stropu jsou neplatné a sekce `urlPolicy` smí nést jen seznamy schémat z registru.
- Varování vznikají jen pro skutečně odebrané syntaxe a změněné hodnoty; vynucení vynechaného klíče `config` je tiché (podrobně v sekci `constrain()`).
- Neplatný strop je chyba nasazení: strukturální chyba souboru `RuntimeException`, neplatné hodnoty `InvalidArgumentException` z `constrain()` — obojí v endpointu HTTP 500.

**Konstruktor má přednost před souborem:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu (urlPolicy: dodávaná výchozí schémata)
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop
(new Texyla\Endpoint(emoticons: []))->handle();            // žádní smajlíci
(new Texyla\Endpoint(emoticons: [':-)' => '🙂']))->handle(); // vlastní mapa emotikonů

// Programové volání (PHP aplikace)
$html = (new Texyla\Endpoint())->render($text, $config);                        // strop z texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);        // bez stropu (urlPolicy: dodávaná výchozí schémata)
$html = (new Texyla\Endpoint(serverConfig: $jinyStrop))->render($text, $config); // vlastní strop
$html = (new Texyla\Endpoint())->render($text, $config, []);                    // bez stropu jen pro toto volání (urlPolicy: dodávaná výchozí schémata)
```

**Pozn.:** `handle()` je pro HTTP, `render()` pro programové volání.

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

Instance editoru (`TexylaEditor`) má metody `getValue()`, `setValue(text)`, `focus()`, `refreshPreview()`, `getElement()`, `getErrors()`, `addError(...)`, `clearErrors()`, `getLanguage()`, `setLanguage(language)` a `destroy()`. `setLanguage()` přijímá libovolný platný kód jazyka; pro jazyk mimo zapečené `cs`/`en` načte balíček `lang/<kód>.json` a při selhání tiše přejde na angličtinu (viz [Editor](editor.md)).

`destroy()` se hodí pro dynamicky generované textarey v interaktivních rozhraních: zavře dialogy i náhled, zruší probíhající požadavky, odstraní vlastní DOM a vrátí textareu na původní místo se zachovaným obsahem, takže ji lze znovu inicializovat. Podrobný kontrakt životního cyklu popisuje `lifecycle.md`.
