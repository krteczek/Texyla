# Endpoint

## `Texyla\Endpoint`

HTTP endpoint pro AJAX náhled.

### `__construct(RequestBodyReader $input = new PhpInputStream(), ResponseEmitter $output = new PhpResponseEmitter(), RequestContext $context = new PhpRequestContext(), ?array $serverConfig = null, ?array $emoticons = null)`

Všechny parametry jsou nepovinné (výchozí hodnoty čtou vstup PHP a odpověď posílají přímo). Čtvrtý parametr, `serverConfig`, je **serverový strop** ve stejném tvaru, jako má konfigurace instance:

- `null` (výchozí) — použije se strop z `texyla-security.json` (hledá se v adresáři z `TEXYLA_CONFIG_DIR`, jinak v balíčku),
- `[]` — žádný strop (kromě `urlPolicy`, kde dál platí dodávaná výchozí schémata), jinak platí přesně to, co pošle klient,
- pole — vlastní strop pro tento endpoint.

Pátý parametr, `emoticons`, je **mapa emotikonů** (`array<string, string>`, například `[':-)' => '🙂']`) a chová se symetricky ke stropu:

- `null` (výchozí) — použije se mapa z `texyla-emoticons.json` (hledá se ve stejném adresáři jako `texyla-security.json`: z `TEXYLA_CONFIG_DIR`, jinak v balíčku; dodávaný soubor obsahuje nativní mapu Texy),
- `[]` — žádní smajlíci,
- pole — vlastní mapa pro tento endpoint.

Mapa emotikonů není součástí přenosu konfigurace: klient ji neposílá a nemůže ji ovlivnit. Aplikace si tutéž mapu pro vlastní render načte přes `Texyla\Config::loadEmoticons()` (viz [Konfigurace](configuration.md) a [Bezpečnost](security.md)).

```php
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu (urlPolicy: dodávaná výchozí schémata)
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop
(new Texyla\Endpoint(emoticons: []))->handle();            // žádní smajlíci
(new Texyla\Endpoint(emoticons: $vlastniMapa))->handle();  // vlastní mapa emotikonů
```

Tyto úryvky samy o sobě kompletní endpoint netvoří: předpokládají načtený Composer autoload a pro `handle()` definované povinné konstanty (viz níže).

Strop může konfiguraci jen zúžit; co omezí, ohlásí jako varování. Strop smí obsahovat jen `allowedSyntax`, `config` (z něj jen původních osm klíčů), `htmlPolicy` a `urlPolicy` (seznamy schémat `linkSchemes`/`imageSchemes`, chybějící sekce = dodávaná výchozí schémata); blok `htmlOutput` ani nové klíče `config` vynutit nemůže a klíč `emoticons` v něm není přípustný – strop se mapy emotikonů netýká (viz [Konfigurace](configuration.md)). Podrobnosti viz [Bezpečnost](security.md).

### `handle(): void`

Přečte vstup, zpracuje text přes Texy, vrátí JSON.

Samotné `(new Texyla\Endpoint())->handle();` jako kompletní endpoint nefunguje: bez načteného autoloadu třída neexistuje a bez povinných konstant `handle()` vždy skončí chybou 500. Kompletní vstupní skript vypadá například takto (cestu k autoloadu upravte podle umístění; vygenerovaný endpoint z příkazu `publish` ji obsahuje správně):

```php
<?php

declare(strict_types=1);

define('TEXYLA_MAX_REQUEST_SIZE', 81920);
define('TEXYLA_LOG_ERRORS', false);

require __DIR__ . '/../../vendor/autoload.php';

(new Texyla\Endpoint())->handle();
```

Povinné jsou **obě** konstanty. Vygenerovaný endpoint je definuje jen tehdy, když ještě nejsou definované, takže je lze definovat předem ve vstupním skriptu aplikace a předdefinované hodnoty zůstanou zachovány:

- `TEXYLA_MAX_REQUEST_SIZE` — kladné celé číslo menší než `PHP_INT_MAX`, maximální velikost těla požadavku v bajtech. Vygenerovaný endpoint ji definuje jako 80 KiB = 81920 B; text i konfigurace se do limitu musí vejít. Samostatný limit délky textu neexistuje; velikost vykresleného HTML navíc omezuje pevný strop 4 MiB (`Endpoint::MAX_OUTPUT_BYTES`, viz níže). Výchozích 80 KiB je zvoleno podle paměti: zpracování hustého značkování v Texy stojí zhruba 1 MB špičkové paměti na 1 KB vstupu (80 KiB seznamu či tabulky vrcholí kolem 90 MiB), takže se požadavek na limitu vejde do běžného `memory_limit=128M`, ale rezerva není velká – zbývá zhruba 36 MB a těžší hostitelská aplikace je může spotřebovat sama. Kdo má těžkou aplikaci, má limit snížit, nebo `memory_limit` zvednout. Při zvýšení limitu zvyšte úměrně i `memory_limit` (asi 1 MB na každý další KB).
- `TEXYLA_LOG_ERRORS` — `bool`, zda se interní chyby logují.

Dřívější konstanta `TEXYLA_MAX_INPUT_LENGTH` se od kontraktu verze 2 nepoužívá: endpoint ji nevyžaduje ani nečte. Starší vygenerovaný endpoint, který ji dál definuje, funguje beze změny; definice navíc je neškodná a lze ji odstranit. Limit pro uživatele (velikost databázového pole) patří na textareu pro počítadlo bajtů, ne do endpointu (viz [Editor](editor.md)).

Volitelná konstanta `TEXYLA_CONFIG_DIR` určuje adresář se serverovými soubory `texyla-security.json` (strop) a `texyla-emoticons.json` (mapa emotikonů); je-li definovaná, musí být neprázdný řetězec. Chybí-li v adresáři některý soubor, použije se dodávaný z balíčku; existující, ale neplatný soubor znamená HTTP 500, nikdy tichý fallback.

**Chování:**

- Nejprve zkontroluje obě povinné konstanty. Chybějící nebo neplatná konstanta znamená odpověď 500 (`INTERNAL_ERROR`) — kontrola probíhá **před kontrolou HTTP metody**, takže například chybějící konstanta při požadavku GET vrátí 500, nikoli 405.
- Poté zkontroluje metodu (pouze POST, jinak 405) a `Content-Type` požadavku (jinak 415).
- Přečte JSON z `php://input` (max `TEXYLA_MAX_REQUEST_SIZE` bajtů).
- Zvaliduje základní požadavek včetně verze kontraktu (2).
- Protne konfiguraci se serverovým stropem (`Config::constrain()`).
- Aplikuje konfiguraci (`Config::apply()`) a nastaví mapu emotikonů z parametru `$emoticons`, jinak ze souboru `texyla-emoticons.json`.
- Vyrenderuje text přes Texy 4.
- Zkontroluje velikost výsledného HTML: nad 4 MiB (`Endpoint::MAX_OUTPUT_BYTES`) požadavek odmítne s HTTP 413 a kódem `OUTPUT_TOO_LARGE`, HTML je `null`. Konfigurační řetězce, které Texy do výstupu opakuje (`headingIdPrefix`, `linkBaseUrl`/`imageBaseUrl`, generované třídy), mají proto i vlastní délkové limity (128 B, resp. 512 B), aby špička paměti při renderování zůstala úměrná.
- Vrátí JSON odpověď (viz `json-contract.md`).

Chyby vzniklé při zpracování požadavku `handle()` zachytí a převede na JSON odpověď místo předání výjimky volajícímu.

### `render(string $text, array $texyConfig, ?array $serverConfig = null, ?array $emoticons = null): string`

Veřejná metoda pro server-side render se stejnou konfigurací, jakou používá náhled. Při stejné konfiguraci a stejném účinném stropu odpovídá výsledek náhledu v rozsahu přenositelné konfigurace (viz [Konfigurace](configuration.md)) a mapu emotikonů bere ze stejného serverového souboru jako náhled; vypnete-li pro volání strop parametrem `[]`, může se výsledek od náhledu lišit. Server-only položky (`imageBasePath`, closure), které se do náhledu nepřenášejí, `render()` stejně jako endpoint nevidí – renderujete-li přímo vlastní instancí Texy s nimi, výsledek se od náhledu lišit může.

Třetí parametr určuje strop pouze pro toto volání:

- `null` (výchozí) — použije se strop endpointu z konstruktoru; je-li i ten `null`, načte se strop z `texyla-security.json`,
- `[]` — pro toto volání žádný strop, i když konstruktor nebo soubor nějaký strop určuje (kromě `urlPolicy`, kde dál platí dodávaná výchozí schémata); prázdné pole tedy neznamená „strop, který nic nepovoluje“, ale strop vypíná,
- neprázdné pole — pro toto volání se použije tento strop místo stropu z konstruktoru či souboru.

Čtvrtý parametr určuje mapu emotikonů pouze pro toto volání, symetricky ke stropu:

- `null` (výchozí) — použije se mapa endpointu z konstruktoru; je-li i ta `null`, načte se mapa z `texyla-emoticons.json`,
- `[]` — pro toto volání žádní smajlíci, i když konstruktor nebo soubor nějakou mapu určuje,
- neprázdné pole — pro toto volání se použije tato mapa místo mapy z konstruktoru či souboru.

```php
$html = (new Texyla\Endpoint())->render($text, $texyConfig);
$html = (new Texyla\Endpoint())->render($text, $texyConfig, []); // bez stropu (urlPolicy: dodávaná výchozí schémata)
$html = (new Texyla\Endpoint())->render($text, $texyConfig, null, []); // žádní smajlíci jen pro toto volání
```

Na rozdíl od `handle()` metoda `render()`:

- **nekontroluje povinné konstanty** (`TEXYLA_MAX_REQUEST_SIZE` a `TEXYLA_LOG_ERRORS` nemusí být definované) **ani limity vstupu** — délku textu neomezuje, metodu ani `Content-Type` neřeší. Omezit nedůvěryhodný vstup před voláním je odpovědnost volajícího. Strop výstupu 4 MiB (`Endpoint::MAX_OUTPUT_BYTES`) ale platí: HTML nad ním odmítne výjimkou `EndpointException` s kódem `OUTPUT_TOO_LARGE`,
- **zprávy z `Config::constrain()` a `Config::apply()` zahazuje**: varování o omezení stropem i chyby a varování o neplatných položkách konfigurace se nevrací, nelogují ani nevyvolají výjimku. Neplatné položky konfigurace se ignorují a render pokračuje s platnými, případně bezpečnými výchozími hodnotami; z návratové hodnoty nelze poznat, že ke změně konfigurace došlo,
- chyby nepřevede na JSON odpověď, ale předá je volajícímu jako výjimky (viz níže).

**Pozn.:** Prázdný text i text složený jen z bílých znaků vrací prázdné HTML bez spuštění Texy a bez aplikace konfigurace. Je-li však strop, respektive mapa emotikonů, `null` i v konstruktoru, načtení příslušného souboru proběhne ještě před touto kontrolou, takže rozbitý soubor stropu i emotikonů vyvolá výjimku i pro prázdný text.

**Výjimky:**

- `Texyla\EndpointException` s kódem `TEXY_INVALID_INPUT` nebo `TEXY_ERROR`, pokud Texy zpracování textu odmítne, nebo `OUTPUT_TOO_LARGE`, pokud vykreslené HTML překročí 4 MiB; původní zpráva Texy je dostupná přes `getInternalMessage()`,
- `\InvalidArgumentException`, je-li účinný serverový strop neplatný (neznámé klíče, neplatné tvary či hodnoty),
- `\RuntimeException`, nelze-li načíst strop nebo mapu emotikonů ze souboru (neplatný `TEXYLA_CONFIG_DIR`, nečitelný nebo neplatný `texyla-security.json` či `texyla-emoticons.json`) nebo registr platných syntaxí,
- ostatní výjimky z Texy a načítání konfigurace se předávají volajícímu bez obalení.

## Umístění

Endpoint je součástí hostitelské aplikace. Může ležet kdekoli, kde ho aplikace
zpřístupní. Příkaz `vendor/bin/texyla publish` ho vygeneruje jako `public/texyla/texyla-endpoint.php` (viz [Publikace](publish.md)) včetně definic povinných konstant (výchozí limit těla 81920 B) a načtení autoloadu. Publish aktualizuje JavaScript i endpoint spolu, aby zůstaly na stejné verzi JSON kontraktu; upravený endpoint ale nepřepíše a novou verzi uloží vedle jako `*.new`. Knihovna se načítá
z `vendor/autoload.php` mimo webroot.

Knihovna (`Texyla/PHP/`) do webrootu nepatří; veřejný je pouze endpoint a statické assety. Document root by měl mířit na `public/` (nebo jiný adresář, který obsahuje jen veřejné soubory). Soubory v `Texyla/PHP/` obsahují jen definice tříd, takže ochranu zajišťuje právě toto umístění, žádná kontrola uvnitř kódu.

Starší verze vyžadovaly ve vstupním skriptu konstantu `TEXYLA_ENTRY`. Už se nekontroluje; existující `define('TEXYLA_ENTRY', true)` je neškodné a lze ho odstranit.
