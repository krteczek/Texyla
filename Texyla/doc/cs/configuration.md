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

**Validace:** Každá syntaxe musí být v `Texyla/config/valid-syntax-keys.json`. Pokud není:
- V `Config::extract()` se přesune do `warnings` (kód `unknown-syntax`).
- V `Config::apply()` se přesune do `messages.warning` (kód `UNKNOWN_SYNTAX`).

**Důležité:** Výchozí stav po `Config::apply()` je **vše zakázáno**. Musíte explicitně povolit to, co chcete.

**Pozn.:** Registr `valid-syntax-keys.json` je jediný zdroj pravdy pro PHP i TypeScript. Obsahuje všechny nativní syntaxe Texy 4. Uživatelské syntaxe (mimo registr) se v Texyle nepodporují – jsou ignorovány s varováním.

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
| `locale` | `string` | Typografický jazyk Texy (`cs`, `en`, …). Musí být klíčem z `Config::$locales` Texy, jinak chyba `INVALID_TEXY_CONFIG_VALUE`. Nesouvisí s jazykem rozhraní editoru (`data-lang`). |
| `typography` | `bool` | Typografické úpravy (uvozovky, pomlčky) |
| `hyphenation` | `bool` | Dělení dlouhých slov |
| `hyphenationWordLimit` | `int` | Limit pro dělení slov, celé číslo 0 až 1000 |
| `headingTop` | `int` | Nevyšší úroveň nadpisu (1–6) |
| `headingIds` | `bool` | Generovat `id` pro nadpisy |
| `headingIdPrefix` | `string` | Prefix pro `id` nadpisů, nejvýše 64 znaků |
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

Hodnota u tagu je seznam povolených atributů. Význam hodnot (stejný jako v Texy 4):

- seznam (`["href", "title"]`) – jen vyjmenované atributy,
- `true` – libovolné atributy,
- `false`, `""` nebo jiný řetězec – tag je povolený, ale bez atributů.

Serverový strop hodnoty čte stejně a výsledkem je vždy průnik. Prázdný řetězec tedy ve stropu atributy nepovoluje.

Názvy tagů a atributů se porovnávají bez ohledu na velikost písmen, stejně jako v Texy a v HTML (`A` a `a` je tentýž tag). Ve výsledku zůstává zápis, který poslal klient. Názvy tříd a stylů v `allowedClasses` a `allowedStyles` se naopak porovnávají přesně.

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

## `endpoint-content-type.json`

Definuje Content-Type hlavičky pro HTTP komunikaci mezi JS a PHP endpointem.

**Cesta:** `Texyla/config/endpoint-content-type.json`

```json
{
    "request": "application/json; charset=utf-8",
    "response": "application/json; charset=utf-8"
}
```

**Použití:**
- PHP: `Config::loadEndpointContentType()`
- TS: `getEndpointRequestContentType()` / `getEndpointResponseContentType()` (v `endpoint-content-type.ts`)

**Důležité:** Hodnota musí být **přesně** `application/json; charset=utf-8`. Endpoint odmítne jiný Content-Type (HTTP 415).
```

