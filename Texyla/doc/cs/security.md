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

Strop se hledá v tomto pořadí:

1. `$configDir/texyla-security.json` – adresář předaný konstruktoru Endpointu,
2. `TEXYLA_CONFIG_DIR/texyla-security.json` – konstanta definovaná hostitelskou aplikací,
3. `Texyla/config/texyla-security.json` – soubor dodávaný s knihovnou.

Soubor v adresáři aplikace se použije, jen když existuje. Když neexistuje, sáhne se po dodávaném. Když existuje a je rozbitý (neplatný JSON nebo struktura), Endpoint vrátí HTTP 500 – bezpečnostní politika se nikdy nesmí tiše změnit na jinou.

Cestu k adresáři s konfigurací definuje aplikace ve svém vstupním skriptu:

```php
define('TEXYLA_CONFIG_DIR', __DIR__ . '/config');
// Texyla pak hledá {TEXYLA_CONFIG_DIR}/texyla-security.json
```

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

Pravidla:

- strop může jen **zúžit**, nikdy rozšířit (průnik, ne sloučení),
- co strop nezmíní, zůstává na klientovi,
- klíč, který klient vůbec neposlal, se stropem nedoplňuje,
- u `config` serverová hodnota přebíjí klientskou,
- každé omezení se ohlásí varováním (`SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`),
- neplatný strop je chyba nasazení: `InvalidArgumentException` → HTTP 500.

Konstruktor má přednost před souborem: `new Texyla\Endpoint()` použije soubor, `new Texyla\Endpoint(serverConfig: [...])` ho přebije a `serverConfig: []` strop úplně vypne:

```php
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop
```

Bez `serverConfig` v souboru (nebo s `null`) server nic neomezuje. Texyla tak nerozhoduje za hostitelskou aplikaci.
```

---

## 2. `Texyla/doc/cs/configuration.md`

```markdown
# Konfigurace

Texyla přenáší konfiguraci Texy 4 přes JSON. JSON obsahuje **jen serializovatelná data** – žádné callbacky, vlastní renderery ani AST průchody.

## Struktura

```json
{
    "allowedSyntax": [
        "phrase/strong",
        "phrase/em",
        "heading/surrounded"
    ],
    "warnings": [],
    "config": {
        "locale": "cs",
        "typography": true,
        "hyphenation": false,
        "headingTop": 3,
        "mergeLines": true
    },
    "htmlPolicy": {
        "allowedTags": {
            "strong": [],
            "em": [],
            "a": ["href", "title"]
        },
        "allowedClasses": false,
        "allowedStyles": false
    }
}
```

## `allowedSyntax`

**Seznam řetězců** – názvy povolených syntaxí Texy 4.

```json
"allowedSyntax": ["phrase/strong", "phrase/em", "heading/surrounded"]
```

**Validace:** Každá syntaxe musí být v `Texyla/config/valid-syntax-keys.json`. Pokud není, PHP ji vyřadí a v `extract()` skončí ve `warnings`. V `apply()` skončí v `messages.error` (nebo `messages.warning`).

**Důležité:** Výchozí stav po `Config::apply()` je **vše zakázáno**. Musíte explicitně povolit to, co chcete.

**Pozn.:** Registr `valid-syntax-keys.json` je jediný zdroj pravdy pro PHP i TypeScript. Obsahuje všechny nativní syntaxe Texy 4. Uživatelské syntaxe (mimo registr) se v Texyle nepodporují — jsou ignorovány s varováním.

## `warnings`

**Pole objektů** – varování z `Config::extract()`. Obsahuje neznámé syntaxe (povolené v Texy, ale ne v `valid-syntax-keys.json`).

```json
"warnings": [
    {
        "code": "unknown-syntax",
        "message": "Syntaxe \"blog/mention\" je povolena ve vašem nastavení Texy, ale Texyla ji nezná. Z důvodu bezpečnosti byla ignorována.",
        "syntax": "blog/mention"
    }
]
```

**Pozn.:** `warnings` jsou **jen výstup `extract()`** (pro inicializaci editoru). V requestu na endpoint se **neposílají**.

## `config`

Nastavení chování Texy 4. Podporované vlastnosti:

| Vlastnost | Typ | Význam |
|---|---|---|
| `locale` | `string` | Jazyk (`cs`, `en`, …) pro typografii |
| `typography` | `bool` | Typografické úpravy (uvozovky, pomlčky) |
| `hyphenation` | `bool` | Dělení dlouhých slov |
| `hyphenationWordLimit` | `int` | Limit pro dělení slov |
| `headingTop` | `int` | Nevyšší úroveň nadpisu (1–6) |
| `headingIds` | `bool` | Generovat `id` pro nadpisy |
| `headingIdPrefix` | `string` | Prefix pro `id` nadpisů |
| `mergeLines` | `bool` | Slučovat řádky do odstavců |

**Validace:** `headingTop` musí být 1–6. Ostatní hodnoty musí odpovídat typu.

## `htmlPolicy`

Bezpečnostní pravidla pro HTML výstup.

| Vlastnost | Typ | Význam |
|---|---|---|
| `allowedTags` | `bool\|object` | Povolené HTML tagy a atributy. `false` = žádné. |
| `allowedClasses` | `bool\|array` | Povolené CSS třídy. `false` = žádné. |
| `allowedStyles` | `bool\|array` | Povolené inline styly. `false` = žádné. |

### `allowedTags`

Buď `false` (žádné tagy), nebo objekt:

```json
{
    "strong": [],
    "em": [],
    "a": ["href", "title"],
    "code": [],
    "img": ["src", "alt", "width", "height"]
}
```

Hodnota u tagu je seznam povolených atributů.

**Pozn.:** Prázdné pole `[]` se v PHP serializuje jako `[]`, ale v TS se interpretuje jako prázdný objekt `{}`. To je speciální případ — prázdné `allowedTags` znamená „žádné tagy“.

## Co JSON nepodporuje

Tyto věci **nelze** přenést přes JSON, protože nejsou serializovatelné:

- **Renderer handlery** (closure) – `$texy->htmlOutput->addRenderer(...)`
- **Vlastní AST průchody** – `$texy->addPass(...)`
- **Vlastní syntaxe** – `$texy->addInlineSyntax(...)`, `$texy->addBlockSyntax(...)`

Pokud je hostitelská aplikace používá, **náhled se bude lišit od skutečného renderování**. To je vědomé omezení bezpečnostního modelu – endpoint je soběstačný a nepřijímá spustitelný kód.

## Sdílení konfigurace mezi náhledem a renderováním

Pro zajištění shody použijte `Config::extract()` (z vaší Texy instance) a `Config::apply()` (pro renderování):

```php
// V aplikaci
$texy = new Texy();
$texy->allowedSyntax['phrase/strong'] = true;
// ... další nastavení

// Pro náhled
$config = Texyla\Config::extract($texy);

// Pro skutečné renderování
$html = (new Texyla\Endpoint())->render($text, $config);
```

Tím je garantováno, že náhled i skutečné renderování používají stejnou konfiguraci.

## `valid-syntax-keys.json`

Registr platných syntaxí Texy 4. Obsahuje **plochý seznam řetězců** – všechny nativní syntaxe Texy 4.

**Cesta:** `Texyla/config/valid-syntax-keys.json`

**Použití:**
- PHP: `Config::loadValidSyntaxKeys()`
- TS: `getValidSyntaxKeys()` (v `syntax-registry.ts`)

**Údržba:** Když Texy 4 přidá novou syntaxi, doplňte ji do registru. Jinak ji Texyla odmítne (v `apply()`) nebo vyřadí s varováním (v `extract()`).
```

---

## 3. `Texyla/doc/cs/json-contract.md`

```markdown
# JSON kontrakt (verze 1)

Komunikace mezi JavaScriptovou částí Texyly a PHP Endpointem probíhá přes JSON.

## Požadavek (JS → PHP)

```json
{
    "version": 1,
    "text": "Aktuální obsah textarea",
    "texyConfig": {
        "allowedSyntax": ["phrase/strong", "phrase/em"],
        "config": {},
        "htmlPolicy": {}
    }
}
```

| Pole | Typ | Význam |
|---|---|---|
| `version` | `int` | Verze kontraktu. Aktuálně `1`. |
| `text` | `string` | Zdrojový text z textarea. Chybějící nebo prázdný text se považuje za prázdný řetězec. `null` je chyba. |
| `texyConfig` | `object` | Konfigurace Texy pro konkrétní editor (viz `configuration.md`). |

**Pozn.:** `texyConfig` odpovídá konfiguraci předané konkrétní instanci editoru prostřednictvím `data-texyla-config` (výstup `Config::toJson()`). Každý editor může mít vlastní konfiguraci.

**Pozn.:** `warnings` nejsou součástí requestu — jsou jen výstup `Config::extract()` pro inicializaci editoru.

**Chyby:** Chybějící `texyConfig`, chybný JSON, neplatný základní formát požadavku nebo nepodporovaná verze kontraktu znamenají HTTP 400. Chybějící `text` samo o sobě chybou není (bere se jako prázdný řetězec). Explicitní `text: null` je chyba (HTTP 400).

## Odpověď (PHP → JS)

Každá odpověď Endpointu používá společnou strukturu zpráv:

```json
{
    "error": [],
    "warning": []
}
```

V kompletní odpovědi je tato struktura v poli `messages`. Každá zpráva obsahuje kód a text určený pro další zpracování nebo zobrazení:

```json
{
    "code": "UNKNOWN_SYNTAX",
    "message": "Konfigurace obsahuje nepodporovanou syntaxi."
}
```

### Úspěšné zpracování – HTTP 200

```json
{
    "version": 1,
    "success": true,
    "html": "<p>Výsledné HTML</p>",
    "messages": {
        "error": [],
        "warning": []
    }
}
```

### Zpracování s chybami konfigurace – HTTP 422

```json
{
    "version": 1,
    "success": true,
    "html": "<p>Výsledné HTML</p>",
    "messages": {
        "error": [
            {
                "code": "INVALID_TEXY_CONFIG_VALUE",
                "message": "config.headingTop must be an integer between 1 and 6."
            }
        ],
        "warning": []
    }
}
```

**HTTP 422** znamená, že požadavek obsahoval chybnou nebo nepodporovanou část konfigurace. Neplatné položky se vyřadí, platné položky se použijí a zpracování textu pokračuje. Pokud nezůstane žádná použitelná položka, použije se bezpečná výchozí konfigurace. HTML proto může být k dispozici i při HTTP 422.

### Chyba požadavku nebo zpracování

```json
{
    "version": 1,
    "success": false,
    "html": null,
    "messages": {
        "error": [
            {
                "code": "INVALID_JSON",
                "message": "Požadavek neobsahuje platný JSON."
            }
        ],
        "warning": []
    }
}
```

Při chybě, která zabrání vytvoření HTML, je `success` nastavena na `false` a `html` na `null`. Odpověď může obsahovat zprávy nashromážděné před vznikem chyby.

### Význam polí odpovědi

| Pole | Typ | Význam |
|---|---|---|
| `version` | `int` | Verze kontraktu (vždy `1`). |
| `success` | `bool` | `true`, pokud bylo zpracování textu dokončeno a HTML je k dispozici; `false`, pokud dokončeno nebylo. |
| `html` | `string \| null` | Výsledné HTML (nebo `null` při chybě). |
| `messages.error` | `array` | Seznam chybových zpráv ve tvaru `{code, message}`. |
| `messages.warning` | `array` | Seznam varování ve tvaru `{code, message}`. |

**Pozn.:** Pole `success` popisuje výsledek zpracování textu, nikoli samotný HTTP status. Proto může mít odpověď HTTP 422 hodnotu `success: true`, pokud se podařilo vytvořit HTML.

## HTTP status kódy

| HTTP | Význam | Chování |
|---|---|---|
| 200 | OK | Požadavek i konfigurace jsou zpracovány. HTML je k dispozici. |
| 400 | Bad Request | Chybný JSON, chybný základní požadavek, chybějící konfigurace, nepodporovaná verze, `null` v `text`, nebo chyba Texy. Další zpracování neproběhne. |
| 413 | Content Too Large | Překročen limit celého HTTP požadavku nebo limit délky textu. Text se nezkracuje; požadavek se odmítne a HTML je `null`. |
| 422 | Unprocessable Content | Některé položky konfigurace jsou neplatné nebo nepodporované. Neplatné položky se vyřadí, zpracování pokračuje a HTML může být k dispozici. |
| 500 | Internal Server Error | Neočekávaná interní chyba. HTML je `null`; klient nedostane interní podrobnosti ani výpis výjimky. |

## Prázdný text

Prázdný nebo chybějící `text` se považuje za prázdný řetězec. Endpoint v takovém případě **Texy nespouští** a vrací HTTP 200, `success: true` a `html: ""`.

## Překročení limitů

Endpoint používá dva nezávislé limity:

- `TEXYLA_MAX_REQUEST_SIZE` omezuje velikost celého HTTP těla v bajtech, tedy JSON včetně textu a konfigurace.
- `TEXYLA_MAX_INPUT_LENGTH` omezuje délku samotného textu v počtu znaků.

Při překročení kteréhokoli limitu se požadavek odmítne s HTTP 413. Text se nikdy tiše neořezává a Texy se nespouští.

## Chybové kódy

Kódy jsou strojově čitelné identifikátory zpráv. Konkrétní seznam se může rozšiřovat.

### Chyby požadavku (HTTP 400)

| Kód | Význam |
|---|---|
| `INVALID_REQUEST` | Chybí nebo má nesprávný typ povinná část základního požadavku. |
| `INVALID_JSON` | Tělo požadavku není platný JSON. |
| `UNSUPPORTED_VERSION` | Nepodporovaná nebo chybějící verze kontraktu. |

### Chyby Texy (HTTP 400)

| Kód | Význam |
|---|---|
| `TEXY_INVALID_INPUT` | Texy odmítl vstup (např. neplatný UTF-8). |
| `TEXY_ERROR` | Obecná chyba při zpracování Texy. |

**Pozn.:** Klient dostane **obecnou zprávu** (`Invalid input text.` / `Text processing failed.`), ne interní detail výjimky. Detail se loguje přes `error_log()` (pokud `TEXYLA_LOG_ERRORS` je `true`).

### Chyby limitu (HTTP 413)

| Kód | Význam |
|---|---|
| `REQUEST_TOO_LARGE` | Celé HTTP tělo překročilo povolenou velikost. |
| `INPUT_TOO_LARGE` | Text překročil povolenou délku. |

### Chyby konfigurace (HTTP 422)

| Kód | Význam |
|---|---|
| `INVALID_ALLOWED_SYNTAX` | `allowedSyntax` není pole. |
| `INVALID_ALLOWED_SYNTAX_ITEM` | `allowedSyntax` obsahuje ne-string. |
| `INVALID_TEXY_CONFIG` | `config` není objekt. |
| `INVALID_TEXY_CONFIG_VALUE` | Neplatná hodnota v `config` (např. `headingTop` mimo 1–6). |
| `INVALID_HTML_POLICY` | `htmlPolicy` není objekt. |
| `INVALID_HTML_POLICY_VALUE` | Neplatná hodnota v `htmlPolicy`. |
| `INVALID_HTML_POLICY_TAG` | Neplatný klíč v `allowedTags`. |
| `INVALID_HTML_POLICY_TAG_VALUE` | Neplatná hodnota v `allowedTags`. |
| `INVALID_HTML_POLICY_ATTRIBUTE` | Neplatný atribut v `allowedTags`. |
| `INVALID_HTML_POLICY_ITEM` | Neplatná položka v `allowedClasses`/`allowedStyles`. |
| `UNKNOWN_CONFIG_OPTION` | Neznámý klíč na top-level. |
| `UNKNOWN_TEXY_CONFIG_OPTION` | Neznámý klíč v `config`. |
| `UNKNOWN_HTML_POLICY_OPTION` | Neznámý klíč v `htmlPolicy`. |
| `UNKNOWN_SYNTAX` | Neznámá syntaxe v `allowedSyntax`. |

### Interní chyby (HTTP 500)

| Kód | Význam |
|---|---|
| `INTERNAL_ERROR` | Neočekávaná interní chyba Endpointu. |

**Pozn.:** Zprávy určené klientovi nesmějí obsahovat interní podrobnosti, text výjimky, cesty na serveru ani stack trace.

## Verzování

- Požadavek i odpověď obsahují pole `version`.
- Aktuální verze kontraktu je `1`.
- Při nekompatibilní změně kontraktu se verze zvýší.
- Nepodporovaná verze požadavku se odmítne s HTTP 400 a kódem `UNSUPPORTED_VERSION`.
```
