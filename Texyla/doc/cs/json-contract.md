# JSON kontrakt (verze 2)

Komunikace mezi JavaScriptovou částí Texyly a PHP Endpointem probíhá přes JSON.

## Požadavek (JS → PHP)

```json
{
    "version": 2,
    "text": "Aktuální obsah textarea",
    "texyConfig": {
        "allowedSyntax": ["phrase/strong", "phrase/em"],
        "config": {},
        "htmlPolicy": {},
        "urlPolicy": { "linkSchemes": [], "imageSchemes": [] },
        "htmlOutput": {}
    }
}
```

| Pole | Typ | Význam |
|---|---|---|
| `version` | `int` | Verze kontraktu. Aktuálně `2`. Musí to být celé číslo `2`; `"2"`, `2.0` ani `true` se nepřijímají. |
| `text` | `string` | Zdrojový text z textarea. Chybějící nebo prázdný text se považuje za prázdný řetězec. `null` je chyba. |
| `texyConfig` | `object` | Konfigurace Texy pro konkrétní editor (viz `configuration.md`). Musí to být JSON objekt. |

**Pozn.:** `texyConfig` odpovídá konfiguraci předané konkrétní instanci editoru prostřednictvím `data-texyla-config` (výstup `Config::toJson()`). Každý editor může mít vlastní konfiguraci.

**Pozn.:** `warnings` nejsou součástí requestu — jsou jen výstup `Config::extract()` pro inicializaci editoru. Stejně tak se neposílá limit počítadla bajtů (`data-texyla-max-bytes`); ten je čistě klientský (viz [Editor](editor.md)). Ani mapa emotikonů součástí requestu není: klíč `config.emoticons` se nepřenáší a endpoint mapu bere ze serverového souboru `texyla-emoticons.json` (viz [Konfigurace](configuration.md)), takže ji klient nemůže ovlivnit.

**Pozn.:** Nadbytečná pole na nejvyšší úrovni požadavku se tiše ignorují.

**Chyby:** Chybějící `texyConfig`, chybný JSON, neplatný základní formát požadavku nebo nepodporovaná verze kontraktu znamenají HTTP 400. Chybějící `text` samo o sobě chybou není (bere se jako prázdný řetězec). Explicitní `text: null` je chyba (HTTP 400).

`texyConfig` musí být objekt: `[]`, `null`, řetězec ani chybějící pole se odmítnou s HTTP 400, kódem `INVALID_REQUEST` a `params.reason` rovným `texy_config_not_object`. Hlavní bloky `"config"`, `"htmlPolicy"`, `"urlPolicy"` a `"htmlOutput"` musí být také objekty: prázdné `[]` se u nich odmítá jako v JS (HTTP 422), prázdný objekt `{}` je platný.

**Content-Type:** Požadavek musí mít `Content-Type: application/json; charset=utf-8` (přesně). Jiný Content-Type → HTTP 415.

**Metoda:** Jen `POST`. Jiná metoda → HTTP 405.

Bezpečnostní konstanty endpointu se kontrolují ještě před metodou a Content-Type; chybějící nebo neplatná konstanta znamená HTTP 500 i pro požadavek, který by jinak skončil 405 nebo 415 (viz `security.md`).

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
    "message": "Unknown syntax \"blog/mention\" was ignored.",
    "params": { "syntax": "blog/mention" }
}
```

- `code` je stabilní identifikátor zprávy. Klient podle něj zprávu překládá.
- `message` je anglický záložní text, který se zobrazí, když klient překlad nezná.
- `params` je **volitelné** pole s proměnnými částmi zprávy (řetězce nebo čísla). Chybí, když zpráva žádnou proměnnou část nemá. Klient hodnoty dosazuje do překladu místo `{název}`. Položka `reason` rozlišuje varianty téhož kódu, například `INVALID_TEXY_CONFIG_VALUE` má `reason` rovno `boolean`, `string`, `locale`, `max_length`, `range`, `enum`, `locales`, `locales_locale` nebo `map`.

Parametry jednotlivých kódů:

| Kód | `params` |
|---|---|
| `INVALID_REQUEST` | `reason`: `empty_body`, `not_object`, `text_not_string` nebo `texy_config_not_object` |
| `UNKNOWN_CONFIG_OPTION`, `UNKNOWN_TEXY_CONFIG_OPTION`, `UNKNOWN_HTML_POLICY_OPTION`, `UNKNOWN_URL_POLICY_OPTION`, `UNKNOWN_HTML_OUTPUT_OPTION` | `option` — název neznámého klíče (u vnořených map cesta, například `phraseTags.foo`) |
| `UNKNOWN_SYNTAX`, `SERVER_RESTRICTED_SYNTAX` | `syntax` — název syntaxe |
| `INVALID_TEXY_CONFIG_VALUE` | `reason` (`boolean`, `string`, `locale`, `max_length`, `range`, `enum`, `locales`, `locales_locale`, `map`); podle varianty dále `option`, u `locale` seznam `locales`, u `max_length` hodnota `max`, u `range` hodnoty `min` a `max`, u `enum` seznam `values` |
| `INVALID_URL_POLICY_VALUE` | Neplatná hodnota v `urlPolicy` (není seznam řetězců, nebo schéma mimo registr `url-schemes.json`). `params.reason` je `scheme_list`. |
| `INVALID_HTML_OUTPUT_VALUE` | `reason` (`boolean`, `integer`, `range`, `tag`, `list`, `map`, `nullable_string`) a `option`; u `range` navíc `min` a `max` |
| `INVALID_HTML_POLICY_VALUE` | `reason`: `allowed_tags` nebo `bool_or_array` (u druhého i `option`) |
| `INVALID_HTML_POLICY_TAG`, `INVALID_HTML_POLICY_TAG_VALUE`, `INVALID_HTML_POLICY_ATTRIBUTE` | `tag` — název tagu |
| `INVALID_HTML_POLICY_ITEM` | `path` — cesta k položce, např. `htmlPolicy.allowedClasses` |
| `SERVER_FORCED_CONFIG`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_RESTRICTED_URL_POLICY` | `option` — název klíče |

Ostatní kódy `params` nemají.

### Úspěšné zpracování – HTTP 200

```json
{
    "version": 2,
    "success": true,
    "html": "<p>Výsledné HTML</p>",
    "messages": {
        "error": [],
        "warning": []
    }
}
```

Samotná varování (`messages.warning`) status nemění: odpověď jen s varováními má HTTP 200. HTTP 422 vznikne, jen když je neprázdné `messages.error`.

### Zpracování s chybami konfigurace – HTTP 422

```json
{
    "version": 2,
    "success": true,
    "html": "<p>Výsledné HTML</p>",
    "messages": {
        "error": [
            {
                "code": "INVALID_TEXY_CONFIG_VALUE",
                "message": "config.headingTop must be an integer between 1 and 6.",
                "params": { "reason": "range", "option": "headingTop", "min": 1, "max": 6 }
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
    "version": 2,
    "success": false,
    "html": null,
    "messages": {
        "error": [
            {
                "code": "INVALID_JSON",
                "message": "Invalid JSON."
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
| `version` | `int` | Verze kontraktu (vždy `2`). |
| `success` | `bool` | `true`, pokud bylo zpracování textu dokončeno a HTML je k dispozici; `false`, pokud dokončeno nebylo. |
| `html` | `string \| null` | Výsledné HTML (nebo `null` při chybě). |
| `messages.error` | `array` | Seznam chybových zpráv ve tvaru `{code, message}` nebo `{code, message, params}`. |
| `messages.warning` | `array` | Seznam varování ve tvaru `{code, message}` nebo `{code, message, params}`. |

**Pozn.:** Pole `success` popisuje výsledek zpracování textu, nikoli samotný HTTP status. Proto může mít odpověď HTTP 422 hodnotu `success: true`, pokud se podařilo vytvořit HTML.

## HTTP status kódy

| HTTP | Význam | Chování |
|---|---|---|
| 200 | OK | Požadavek i konfigurace jsou zpracovány. HTML je k dispozici. Samotná varování status nemění. |
| 400 | Bad Request | Chybný JSON, chybný základní požadavek, chybějící konfigurace, nepodporovaná verze, `null` v `text`, nebo chyba Texy. Další zpracování neproběhne. |
| 405 | Method Not Allowed | Jiná metoda než POST. |
| 413 | Content Too Large | Překročen limit velikosti celého HTTP těla, nebo limit velikosti vykresleného HTML (4 MiB). Text se nezkracuje; požadavek se odmítne a HTML je `null`. |
| 415 | Unsupported Media Type | Jiný Content-Type než `application/json; charset=utf-8`. |
| 422 | Unprocessable Content | Některé položky konfigurace jsou neplatné. Neplatné položky se vyřadí, zpracování pokračuje a HTML může být k dispozici. |
| 500 | Internal Server Error | Neočekávaná interní chyba, včetně chybějící nebo neplatné bezpečnostní konfigurace a rozbitého serverového stropu. HTML je `null`; klient nedostane interní podrobnosti ani výpis výjimky. |

## Hlavičky odpovědi

Endpoint posílá tyto hlavičky:

| Hlavička | Hodnota |
|---|---|
| `Content-Type` | `application/json; charset=utf-8` |
| `X-Content-Type-Options` | `nosniff` |
| `Cache-Control` | `no-store` |

## Prázdný text

Prázdný nebo chybějící `text` se považuje za prázdný řetězec. Endpoint v takovém případě **Texy nespouští** a vrací HTTP 200, `success: true` a `html: ""`.

**Pozn.:** Prázdný text (i jen bílé znaky) **přeskočí validaci konfigurace** — `Config::apply()` se nezavolá. Předtím ale proběhnou všechny ostatní kontroly: bezpečnostní konstanty, metoda, Content-Type, limity, parsování požadavku i načtení serverového stropu a mapy emotikonů. Whitespace, který se nevejde do limitu těla požadavku, tedy skončí HTTP 413 a rozbitý soubor stropu i emotikonů HTTP 500 i pro prázdný text.

## Překročení limitu

Endpoint má dva limity velikosti. `TEXYLA_MAX_REQUEST_SIZE` omezuje velikost celého HTTP těla v bajtech, tedy JSON včetně textu a konfigurace; vygenerovaný endpoint ho definuje jako 80 KiB = 81920 B a text i konfigurace se do něj musí vejít. Vykreslené HTML má pevný strop 4 MiB (`Endpoint::MAX_OUTPUT_BYTES`): konfigurace, kterou Texy do výstupu opakuje (např. `linkBaseUrl` před každým relativním odkazem, limit 512 B), tak nemůže z požadavku na limitu těla vyrobit neomezeně velkou odpověď. Klient odpověď čte po částech s vlastním stropem 9 MiB (celé JSON tělo; escapování může HTML v JSON až zdvojnásobit) a stahování po jeho překročení zruší. Pole `messages` je omezené: stejné zprávy se deduplikují a z každého druhu (error, warning) se posílá nejvýše 100 různých zpráv; teprve nad tento strop se zbytek nahradí jednou zprávou `MESSAGES_TRUNCATED` s počtem vynechaných v `params.omitted`. Samotná deduplikace zprávu `MESSAGES_TRUNCATED` nevyvolá.

Samostatný limit délky textu neexistuje. Dřívější konstanta `TEXYLA_MAX_INPUT_LENGTH` se od kontraktu verze 2 nepoužívá: endpoint ji nevyžaduje ani nečte a kód `INPUT_TOO_LARGE` už nevzniká. Starší vygenerovaný endpoint, který konstantu dál definuje, funguje beze změny – definice navíc je neškodná a lze ji odstranit. Limit, který má smysl pro uživatele (velikost databázového pole aplikace), patří na textareu jako `data-texyla-max-bytes` pro počítadlo bajtů v editoru; do endpointu se neposílá a endpoint ho nevynucuje (viz [Editor](editor.md)).

Při překročení limitu těla se požadavek odmítne s HTTP 413 a Texy se nespouští. Při překročení limitu výstupu se požadavek odmítne rovněž s HTTP 413 a kódem `OUTPUT_TOO_LARGE`, HTML je `null`. Text se nikdy tiše neořezává.

## Chybové kódy

Kódy jsou strojově čitelné identifikátory zpráv. Konkrétní seznam se může rozšiřovat.

### Chyby požadavku (HTTP 400)

| Kód | Význam |
|---|---|
| `INVALID_REQUEST` | Chybí nebo má nesprávný typ povinná část základního požadavku. Variantu určuje `params.reason`: `empty_body`, `not_object`, `text_not_string`, `texy_config_not_object`. |
| `INVALID_JSON` | Tělo požadavku není platný JSON. |
| `UNSUPPORTED_VERSION` | Nepodporovaná nebo chybějící verze kontraktu. Verze musí být celé číslo `2`. |

### Chyby metody a Content-Type (HTTP 405, 415)

| Kód | Význam |
|---|---|
| `METHOD_NOT_ALLOWED` | Jiná metoda než POST. |
| `UNSUPPORTED_MEDIA_TYPE` | Jiný Content-Type než `application/json; charset=utf-8`. |

### Chyby Texy (HTTP 400)

| Kód | Význam |
|---|---|
| `TEXY_INVALID_INPUT` | Texy odmítl vstup (např. neplatný UTF-8). |
| `TEXY_ERROR` | Obecná chyba při zpracování Texy. |

**Pozn.:** Klient dostane **obecnou zprávu** (`Invalid input text.` / `Text processing failed.`), ne interní detail výjimky. Detail se loguje přes `error_log()` (pokud `TEXYLA_LOG_ERRORS` je `true`). Běžné odmítnutí požadavku (400, 405, 413, 415) se neloguje.

### Chyby limitu (HTTP 413)

| Kód | Význam |
|---|---|
| `REQUEST_TOO_LARGE` | Celé HTTP tělo překročilo povolenou velikost. |
| `OUTPUT_TOO_LARGE` | Vykreslené HTML překročilo strop 4 MiB; `params.max` nese limit v bajtech. |

### Chyby konfigurace (HTTP 422)

Tyto kódy jdou do `messages.error`; odpověď má HTTP 422, HTML může být k dispozici.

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
| `INVALID_URL_POLICY` | `urlPolicy` není objekt. |
| `INVALID_URL_POLICY_VALUE` | Neplatná hodnota v `urlPolicy` (není seznam řetězců, nebo schéma mimo registr `url-schemes.json`). `params.reason` je `scheme_list`. |
| `INVALID_HTML_OUTPUT` | `htmlOutput` není objekt. |
| `INVALID_HTML_OUTPUT_VALUE` | Neplatná hodnota v `htmlOutput` (např. záporné `baseIndent` nebo neplatný název tagu). |

### Varování konfigurace a serverového stropu (HTTP 200)

Tyto kódy jdou do `messages.warning`. Samotná varování status nemění — odpověď má HTTP 200, pokud zároveň nevznikla žádná chyba z předchozího oddílu.

| Kód | Význam |
|---|---|
| `UNKNOWN_CONFIG_OPTION` | Neznámý klíč na top-level konfigurace; ignorován. |
| `UNKNOWN_TEXY_CONFIG_OPTION` | Neznámý klíč v `config`; ignorován. |
| `UNKNOWN_HTML_POLICY_OPTION` | Neznámý klíč v `htmlPolicy`; ignorován. |
| `UNKNOWN_URL_POLICY_OPTION` | Neznámý klíč v `urlPolicy`; ignorován. |
| `UNKNOWN_HTML_OUTPUT_OPTION` | Neznámý klíč v `htmlOutput` nebo v jeho mapách (`phraseTags`, třídové mapy); ignorován. Klientem poslané `imageBasePath` je takový neznámý klíč – nikdy se neaplikuje. |
| `UNKNOWN_SYNTAX` | Neznámá syntaxe v `allowedSyntax`; ignorována. |
| `SERVER_RESTRICTED_SYNTAX` | Syntaxe byla odebrána serverovým stropem. |
| `SERVER_RESTRICTED_HTML_POLICY` | HTML policy byla zúžena serverovým stropem. |
| `SERVER_RESTRICTED_URL_POLICY` | Ze seznamu `urlPolicy` bylo serverovým stropem odebráno schéma. |
| `SERVER_FORCED_CONFIG` | Hodnota `config` od klienta byla přebita serverovým stropem. Vznikne jen, když klient klíč poslal a hodnota se lišila; vynechaný klíč se vynutí tiše. |

### Interní chyby (HTTP 500)

| Kód | Význam |
|---|---|
| `INTERNAL_ERROR` | Neočekávaná interní chyba Endpointu, včetně chybějící nebo neplatné bezpečnostní konfigurace, rozbitého serverového stropu a neplatného souboru emotikonů. |

**Pozn.:** Zprávy určené klientovi nesmějí obsahovat interní podrobnosti, text výjimky, cesty na serveru ani stack trace.

## Verzování

- Požadavek i odpověď obsahují pole `version`.
- Aktuální verze kontraktu je `2`. Verze 2 přinesla kompletní přenos konfigurace (nové klíče `config`, bloky `urlPolicy` a `htmlOutput`) a zrušila samostatný limit délky textu.
- Při nekompatibilní změně kontraktu se verze zvýší.
- Nepodporovaná verze požadavku se odmítne s HTTP 400 a kódem `UNSUPPORTED_VERSION`. Klient stejně odmítne odpověď s jinou verzí, než podporuje.
- JavaScript a endpoint proto musí být ve stejné verzi: starý JS pošle verzi 1, kterou nový endpoint odmítne, a nový JS pošle verzi 2, kterou starý endpoint odmítne. Příkaz `vendor/bin/texyla publish` aktualizuje obojí spolu; upravený endpoint ale nepřepíše a novou verzi uloží vedle jako `*.new`, takže ji musíte sloučit ručně (viz [Publikace](publish.md)).
