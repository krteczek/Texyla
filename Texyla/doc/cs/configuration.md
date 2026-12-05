```markdown
# Konfigurace

Texyla přenáší konfiguraci Texy 4 přes JSON. JSON obsahuje **jen serializovatelná data** – žádné callbacky, vlastní renderery ani AST průchody.

## Struktura

```json
{
    "allowedSyntax": {
        "phrase/strong": true,
        "phrase/em": true,
        "heading/surrounded": true
    },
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

Mapa `název syntaxe → bool`. Povoluje/zakazuje jednotlivé syntaxe Texy 4.

**Klíče** odpovídají konstantám `Texy\Syntax`. Kompletní seznam najdete v `vendor/texy/texy/src/Syntax.php`.

**Důležité:** Výchozí stav po `Config::apply()` je **vše zakázáno**. Musíte explicitně povolit to, co chcete.

**Pozor na závislosti:** zápis odkazu `"text":https://…` vyžaduje kromě `phrase/link` i **`phrase/span`** – bez něj Texy uvozovky pouze přetypografuje a odkaz zůstane jako text. Podobně číslovaný seznam potřebuje `list/decimal` (samotné `list` nestačí) a blok kódu `/--code … \--` potřebuje `blocks`.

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
```