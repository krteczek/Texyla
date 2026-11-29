```markdown
# JSON kontrakt (verze 1)

Komunikace mezi JavaScriptem a PHP endpointem.

## Požadavek (JS → PHP)

```json
{
    "version": 1,
    "text": "Aktuální obsah textarea",
    "texyConfig": {
        "allowedSyntax": { ... },
        "config": { ... },
        "htmlPolicy": { ... }
    }
}
```

| Pole | Typ | Význam |
|---|---|---|
| `version` | `int` | Verze kontraktu. Aktuálně `1`. |
| `text` | `string` | Aktuální text z textarea |
| `texyConfig` | `object` | Serializovatelná konfigurace Texy (viz [Konfigurace](configuration.md)) |

**Poznámka:** `texyConfig` je přesně to, co je v `data-texyla-config` u textarea (výstup `Config::toJson()`).

## Odpověď (PHP → JS)

### Úspěch

```json
{
    "version": 1,
    "success": true,
    "html": "<p>Výsledný HTML</p>",
    "errors": [],
    "warnings": []
}
```

### Chyba

```json
{
    "version": 1,
    "success": false,
    "html": null,
    "errors": [
        { "code": "INVALID_CONFIG", "message": "allowedSyntax must be an object." }
    ],
    "warnings": []
}
```

| Pole | Typ | Význam |
|---|---|---|
| `version` | `int` | Verze kontraktu (vždy `1`) |
| `success` | `bool` | `true` = úspěch, `false` = chyba |
| `html` | `string\|null` | HTML výstup (null při chybě) |
| `errors` | `array` | Seznam chyb (`[{code, message}]`) |
| `warnings` | `array` | Seznam varování (`[{code, message}]`) |

## HTTP status kódy

| Kód | Význam |
|---|---|
| 200 | Úspěch i aplikační chyba (klient čte `success`) |
| 400 | Nevalidní JSON, nevalidní vstup, nevalidní konfigurace |
| 500 | Neočekávaná interní chyba |

## Chybové kódy

| Kód | Význam |
|---|---|
| `INVALID_REQUEST` | Chybí nebo má špatný typ `text` / `texyConfig` |
| `INVALID_JSON` | Tělo požadavku není validní JSON |
| `UNSUPPORTED_VERSION` | Nepodporovaná verze kontraktu |
| `INVALID_CONFIG` | Nevalidní struktura `texyConfig` |
| `INTERNAL_ERROR` | Neočekávaná chyba v endpointu |

## Verzování

- `version` v požadavku i odpovědi.
- Při změně kontraktu se `version` zvýší.
- Staré verze mohou být odmítnuty s `UNSUPPORTED_VERSION`.
```
