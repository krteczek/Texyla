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

**Content-Type:** Požadavek musí mít `Content-Type: application/json; charset=utf-8` (přesně). Jiný Content-Type → HTTP 415.

**Metoda:** Jen `POST`. Jiná metoda → HTTP 405.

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
- `params` je **volitelné** pole s proměnnými částmi zprávy (řetězce nebo čísla). Chybí, když zpráva žádnou proměnnou část nemá. Klient hodnoty dosazuje do překladu místo `{název}`. Položka `reason` rozlišuje varianty téhož kódu, například `INVALID_TEXY_CONFIG_VALUE` má `reason` rovno `boolean`, `string`, `locale`, `max_length` nebo `range`.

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
                "code": "INVALID_CONFIG_ITEM",
                "message": "Nepodporovaná položka konfigurace byla vynechána."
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
| `messages.error` | `array` | Seznam chybových zpráv ve tvaru `{code, message}` nebo `{code, message, params}`. |
| `messages.warning` | `array` | Seznam varování ve tvaru `{code, message}` nebo `{code, message, params}`. |

**Pozn.:** Pole `success` popisuje výsledek zpracování textu, nikoli samotný HTTP status. Proto může mít odpověď HTTP 422 hodnotu `success: true`, pokud se podařilo vytvořit HTML.

## HTTP status kódy

| HTTP | Význam | Chování |
|---|---|---|
| 200 | OK | Požadavek i konfigurace jsou zpracovány. HTML je k dispozici. |
| 400 | Bad Request | Chybný JSON, chybný základní požadavek, chybějící konfigurace, nepodporovaná verze, `null` v `text`, nebo chyba Texy. Další zpracování neproběhne. |
| 405 | Method Not Allowed | Jiná metoda než POST. |
| 413 | Content Too Large | Překročen limit celého HTTP požadavku nebo limit délky textu. Text se nezkracuje; požadavek se odmítne a HTML je `null`. |
| 415 | Unsupported Media Type | Jiný Content-Type než `application/json; charset=utf-8`. |
| 422 | Unprocessable Content | Některé položky konfigurace jsou neplatné nebo nepodporované. Neplatné položky se vyřadí, zpracování pokračuje a HTML může být k dispozici. |
| 500 | Internal Server Error | Neočekávaná interní chyba. HTML je `null`; klient nedostane interní podrobnosti ani výpis výjimky. |

## Hlavičky odpovědi

Endpoint posílá tyto hlavičky:

| Hlavička | Hodnota |
|---|---|
| `Content-Type` | `application/json; charset=utf-8` |
| `X-Content-Type-Options` | `nosniff` |
| `Cache-Control` | `no-store` |

## Prázdný text

Prázdný nebo chybějící `text` se považuje za prázdný řetězec. Endpoint v takovém případě **Texy nespouští** a vrací HTTP 200, `success: true` a `html: ""`.

**Pozn.:** Prázdný text (i jen bílé znaky) **přeskočí validaci konfigurace** — `Config::apply()` se nezavolá.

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
| `INVALID_REQUEST` | Chybí nebo má nesprávný typ povinná část základního požadavku. Variantu určuje `params.reason`: `empty_body`, `not_object`, `text_not_string`, `texy_config_not_object`. |
| `INVALID_JSON` | Tělo požadavku není platný JSON. |
| `UNSUPPORTED_VERSION` | Nepodporovaná nebo chybějící verze kontraktu. |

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

### Chyby serverového stropu (HTTP 422)

| Kód | Význam |
|---|---|
| `SERVER_RESTRICTED_SYNTAX` | Syntaxe byla odebrána serverovým stropem. |
| `SERVER_RESTRICTED_HTML_POLICY` | HTML policy byla zúžena serverovým stropem. |
| `SERVER_FORCED_CONFIG` | Konfigurace byla přebita serverovým stropem. |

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
