JSON kontrakt (verze 1)

Komunikace mezi JavaScriptovou částí Texyly a PHP Endpointem probíhá přes JSON.

Požadavek (JS → PHP)

{
    "version": 1,
    "text": "Aktuální obsah textarea",
    "texyConfig": {
        "allowedSyntax": {},
        "config": {},
        "htmlPolicy": {}
    }
}

Pole| Typ| Význam
"version"| "int"| Verze kontraktu. Aktuálně "1".
"text"| "string"| Zdrojový text z textarea. Chybějící nebo prázdný text se považuje za prázdný řetězec.
"texyConfig"| "object"| Konfigurace Texy pro konkrétní editor (viz "Konfigurace" (configuration.md)).

"texyConfig" odpovídá konfiguraci předané konkrétní instanci editoru prostřednictvím "data-texyla-config" (výstup "Config::toJson()"). Každý editor může mít vlastní konfiguraci.

Chybějící "texyConfig", chybný JSON, neplatný základní formát požadavku nebo nepodporovaná verze kontraktu znamenají HTTP 400. Chybějící "text" samo o sobě chybou není.

Odpověď (PHP → JS)

Každá odpověď Endpointu používá společnou strukturu zpráv:

{
    "error": [],
    "warning": []
}

V kompletní odpovědi je tato struktura v poli "messages". Každá zpráva obsahuje kód a text určený pro další zpracování nebo zobrazení:

{
    "code": "UNKNOWN_SYNTAX",
    "message": "Konfigurace obsahuje nepodporovanou syntaxi."
}

Úspěšné zpracování – HTTP 200

{
    "version": 1,
    "success": true,
    "html": "<p>Výsledné HTML</p>",
    "messages": {
        "error": [],
        "warning": []
    }
}

Zpracování s chybami konfigurace – HTTP 422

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

HTTP 422 znamená, že požadavek obsahoval chybnou nebo nepodporovanou část konfigurace. Neplatné položky se vyřadí, platné položky se použijí a zpracování textu pokračuje. Pokud nezůstane žádná použitelná položka, použije se bezpečná výchozí konfigurace. HTML proto může být k dispozici i při HTTP 422.

Chyba požadavku nebo zpracování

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

Při chybě, která zabrání vytvoření HTML, je "success" nastavena na "false" a "html" na "null". Odpověď může obsahovat zprávy nashromážděné před vznikem chyby.

Význam polí odpovědi

Pole| Typ| Význam
"version"| "int"| Verze kontraktu (vždy "1").
"success"| "bool"| "true", pokud bylo zpracování textu dokončeno a HTML je k dispozici; "false", pokud dokončeno nebylo.
"html"| `string| null`
"messages.error"| "array"| Seznam chybových zpráv ve tvaru "{code, message}".
"messages.warning"| "array"| Seznam varování ve tvaru "{code, message}".

Pole "success" popisuje výsledek zpracování textu, nikoli samotný HTTP status. Proto může mít odpověď HTTP 422 hodnotu "success: true", pokud se podařilo vytvořit HTML.

HTTP status kódy

HTTP| Význam| Chování
200| OK| Požadavek i konfigurace jsou zpracovány. HTML je k dispozici.
400| Bad Request| Chybný JSON, chybný základní požadavek, chybějící konfigurace nebo nepodporovaná verze. Další zpracování neproběhne.
413| Content Too Large| Překročen limit celého HTTP požadavku nebo limit délky textu. Text se nezkracuje; požadavek se odmítne a HTML je "null".
422| Unprocessable Content| Některé položky konfigurace jsou neplatné nebo nepodporované. Neplatné položky se vyřadí, zpracování pokračuje a HTML může být k dispozici.
500| Internal Server Error| Neočekávaná interní chyba. HTML je "null"; klient nedostane interní podrobnosti ani výpis výjimky.

Prázdný text

Prázdný nebo chybějící "text" se považuje za prázdný řetězec. Endpoint v takovém případě Texy nespouští a vrací HTTP 200, "success: true" a "html: """.

Překročení limitů

Endpoint používá dva nezávislé limity:

- "TEXYLA_MAX_REQUEST_SIZE" omezuje velikost celého HTTP těla v bajtech, tedy JSON včetně textu a konfigurace.
- "TEXYLA_MAX_INPUT_LENGTH" omezuje délku samotného textu v počtu znaků.

Při překročení kteréhokoli limitu se požadavek odmítne s HTTP 413. Text se nikdy tiše neořezává a Texy se nespouští.

Chybové kódy

Kódy jsou strojově čitelné identifikátory zpráv. Konkrétní seznam se může rozšiřovat.

Kód| Význam
"INVALID_REQUEST"| Chybí nebo má nesprávný typ povinná část základního požadavku.
"INVALID_JSON"| Tělo požadavku není platný JSON.
"UNSUPPORTED_VERSION"| Nepodporovaná nebo chybějící verze kontraktu.
"INVALID_CONFIG"| Neplatná struktura konfigurace.
"INVALID_CONFIG_ITEM"| Neplatná položka konfigurace byla vyřazena.
"UNKNOWN_SYNTAX"| Konfigurace obsahuje nepodporovanou syntaxi.
"REQUEST_TOO_LARGE"| Celé HTTP tělo překročilo povolenou velikost.
"INPUT_TOO_LONG"| Text překročil povolenou délku.
"INTERNAL_ERROR"| Neočekávaná interní chyba Endpointu.

Zprávy určené klientovi nesmějí obsahovat interní podrobnosti, text výjimky, cesty na serveru ani stack trace.

Verzování

- Požadavek i odpověď obsahují pole "version".
- Aktuální verze kontraktu je "1".
- Při nekompatibilní změně kontraktu se verze zvýší.
- Nepodporovaná verze požadavku se odmítne s HTTP 400 a kódem "UNSUPPORTED_VERSION".