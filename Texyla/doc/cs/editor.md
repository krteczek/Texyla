# Editor, toolbar a náhled

JavaScriptová část Texyly. Vrstvy: `index` (veřejné API) → `library` (evidence instancí)
→ `instance` (jedna instance) → `toolbar`, `actions`, `selection`, `preview`, `theme`.

## Inicializace

```html
<script src="assets/texyla.js"></script>
```

`assets` je veřejná URL cesta, na kterou aplikace publikuje `texyla.js`
a `themes/`; příkaz `vendor/bin/texyla publish` je zapíše do `public/texyla/`, tedy `assets` je `/texyla` (viz [Publikace](publish.md)).

Po načtení skript sám inicializuje všechny `<textarea data-texyla-config="…">`
ve stránce. Dynamicky přidané editory se inicializují ručně:

```javascript
const editor = Texyla.init(document.querySelector('#novy-editor'));
```

`init()` je synchronní a u stejné textarey vrací existující instanci.

## Atributy textarea

| Atribut | Význam |
|---|---|
| `data-texyla` | Marker pro CSS tématu. PHP ho posílá, instance ho doplní, pokud chybí. |
| `data-texyla-config` | JSON konfigurace Texy (výstup `Config::toJson()`). |
| `data-endpoint` | URL AJAX endpointu pro náhled. Bez něj náhled nefunguje. |
| `data-theme` | Název tématu (`default`, `classic`, …). |
| `data-assets-base` | Veřejná URL cesta k assetům (`themes/`, ikony). Výchozí `texyla`. |
| `data-assets-version` | Volitelná verze assetů (`?v=…`) proti zastaralé cache. |
| `data-lang` | Jazyk rozhraní editoru (`cs`, `en`). Bez atributu nebo při neznámé hodnotě se použije výchozí `cs`. Nesouvisí s typografickým `locale` Texy. |
| `data-lang-switch` | Pokud je přítomen, toolbar zobrazí tlačítko pro přepnutí jazyka. |

Atributy připraví `Texyla\Editor::getAttributes()`.

## Toolbar

Toolbar se sestavuje **dynamicky**: `button-map.json` definuje tlačítka
a jejich vazbu na syntaxe (`syntax` = musí být povolené všechny,
`syntaxAny` = stačí jedna), `getAvailableButtons()` vyfiltruje podle
`allowedSyntax` z konfigurace.

Pořadí určují skupiny v `button-map.json`; mezi skupinami se vkládá oddělovač.
Tlačítka seznamů se sdružují do menu **Seznamy**: odrážky, číslovaný, římský,
abecední a definiční.

Typy tlačítek:

| Typ | Stav |
|---|---|
| `wrap` | Obalí výběr předponou a příponou. |
| `insert` | Vloží text na kurzor. |
| `dialog` | Otevře dialog s poli a vloží sestavenou syntaxi. |

### Dialogy

Dialog je společný mechanismus. Pole definuje `button-map.json` v `dialog.fields`, výslednou syntaxi skládá `insert.template`:

```json
{
  "id": "link",
  "insert": { "template": "\"{text}\":{url}" },
  "dialog": {
    "id": "link",
    "fields": [
      { "name": "text", "type": "text", "required": true },
      { "name": "url",  "type": "url",  "required": true }
    ]
  }
}
```

Typy polí: `text`, `url`, `number` (s `min`/`max`), `textarea`, `select` (s `options`) a `checkbox`.

Popisky se berou z překladů podle konvence — není je potřeba psát do mapy:

| Co | Klíč |
|---|---|
| titulek dialogu | `dialog.<id>.title` |
| popisek pole | `dialog.<název pole>` |
| tlačítka | `dialog.submit`, `dialog.cancel` |
| hláška validace | `dialog.required` |

Chování:

- Enter odešle, Escape a klik mimo dialog zruší,
- povinná pole se ověří před vložením a označí se `aria-invalid`,
- fokus se po zavření vrátí tam, odkud dialog vznikl,
- `destroy()` instance otevřený dialog zavře,
- textové pole `text` se předvyplní aktuálním výběrem; pokud ho dialog má, vložení výběr nahradí, jinak se vkládá na kurzor.

Tabulka a obrázek se neskládají šablonou, ale v kódu (`dialog-forms.ts`) — tabulka potřebuje vygenerovat mřížku podle počtu řádků a sloupců a obrázek musí zarovnáním uzavřít hranatou závorku (`[* url .(popis) <]`). Stylovaný text se skládá také v kódu: Texy zapisuje styl do složených závorek (`.{color:red}`) a šablona by je zaměnila za placeholder.

Hotové dialogy: akronym, odkaz, nadpis obklopený i podtržený, tabulka, blok kódu, obrázek a stylovaný text. Jediný připravený, ale vypnutý dialog je `block-html` — `block/html` není v serverovém stropu (`texyla-security.json`), takže by ho endpoint nevykreslil.

### Ikona, znak, nebo text

Každé tlačítko má v `button-map.json` tři volitelné vrstvy:

| Pole | Význam |
|---|---|
| `glyph` | Výchozí znak (např. `B`, `▦`, `→`) – nezávisí na tématu. `null` = žádný. |
| `icon` | Název souboru v `themes/<téma>/icons/` – volitelné. |
| `labelKey` | Textový label z překladů – použije se, když není znak ani ikona. |

Instance vykreslí **ikonu i znak zároveň** a rozhodnutí nechá na CSS:

```css
/* výchozí: znaky */        .texyla-toolbar__icon { display: none; }
/* classic: ikony */        .texyla-theme-classic .texyla-toolbar__icon  { display: block; }
                            .texyla-theme-classic .texyla-toolbar__glyph { display: none; }
```

Když tlačítko ikonu nemá (nebo se nenačte), dostane atribut `data-no-icon`
a zobrazí se jeho znak. Téma tak nemusí mít kompletní sadu ikon a přesto
je použitelné.

Přístupný název nese `aria-label` z `titleKey`; znak i ikona jsou dekorace
(`aria-hidden`, respektive prázdný `alt`).

### Menu v toolbaru

Tlačítka, která mají v `button-map.json` vyplněné `menu`, se nevysypou naplocho — seskupí se do rozbalovacího menu. Trigger nese znak první dostupné položky a šipku.

Chování: klik otevře panel, Escape nebo klik mimo zavře, otevřené je vždy nejvýš jedno menu. Po `destroy()` se otevřená menu zavřou. Panel má `role="menu"`, položky `role="menuitem"` a trigger `aria-haspopup` / `aria-expanded`.

### Chyby a o aplikaci

Vpravo v toolbaru jsou dvě stavová tlačítka:

- **chyby** (⚠ s počtem) — zobrazí se, jen když instance nějaké chyby nebo varování má; klik otevře seznam se závažností, kódem a textem,
- **o aplikaci** (logo Texyly) — verze, odkazy na dokumentaci a na `texyla.krteczek.cz`.

Obě používají stejný dialogový mechanismus jako akce, takže se zavírají stejně (Escape, klik mimo, tlačítko).

## Náhled

Náhled je pod textareou a přepíná se tlačítkem `.texyla-preview-btn`.

- Tlačítko přepne editor ↔ náhled; v režimu náhledu je textarea i toolbar skrytý.
- Požadavek se posílá při každém přepnutí do náhledu, ne během psaní.
  Náhled se tedy sám neobnovuje — obnovení je vždy vyžádané.
- Během načítání je tlačítko zamčené a panel ukazuje „Načítám…“.
- Prázdné HTML se zobrazí jako „Žádný obsah“.
- Pod vykresleným HTML je rozbalovací „Zdrojové HTML“ (`.texyla-preview-source`), takže je vidět přesně to, co endpoint vrátil.
- Chyba (HTTP, neplatný JSON, neplatný kontrakt, `success: false`)
  se zobrazí v panelu jako `.texyla-error`; **obsah textarea zůstává nedotčen**.
- Zastaralá odpověď se zahodí a po `destroy()` náhled do DOM nezasahuje.

Programová změna obsahu náhled neobnoví:

```javascript
editor.setValue('Nový obsah');
editor.refreshPreview();   // explicitní požadavek na nový náhled
editor.getLanguage();      // aktuální jazyk rozhraní, např. 'cs'
editor.setLanguage('en'); // přepne jazyk (toolbar a dialogy se sestaví znovu)
```

`refreshPreview()` náhled pouze vytvoří a vykreslí do panelu; nepřepíná režim.

Komunikace se serverem (`endpoint-client`) je oddělená od vykreslení (`preview`),
takže obojí jde testovat samostatně.

## Třídy a témata

Instance vytváří tuto strukturu:

```html
<div class="texyla-wrap texyla-theme-classic">
    <div class="texyla-toolbar" role="toolbar">
        <button class="texyla-toolbar__btn" data-button-id="bold" aria-label="Tučné">
            <img class="texyla-toolbar__icon" alt="">
            <span class="texyla-toolbar__glyph" aria-hidden="true">B</span>
        </button>
        <span class="texyla-toolbar__separator" aria-hidden="true"></span>
        <button class="texyla-toolbar__btn texyla-toolbar__btn--text">…</button>
    </div>
    <textarea data-texyla="1" …></textarea>
    <button class="texyla-preview-btn">Náhled</button>
    <div class="texyla-preview" hidden>
        <div class="texyla-preview-rendered">…</div>
    </div>
</div>
```

Téma se aplikuje dvěma způsoby:

1. třídou `texyla-theme-<název>` na wrapperu,
2. načtením `CSS` z `<assets-base>/themes/<název>/theme.css` (jednou za stránku;
   pokud je stejný soubor už v HTML staticky, nic se nevkládá).

Ikony se načítají z `<assets-base>/themes/<název>/icons/`.

### Témata v balíčku

| Téma | Tlačítka | Poznámka |
|---|---|---|
| `default` | znaky | bez assetů, výchozí |
| `classic` | PNG ikony | vzhled původní Texyly od Jana Marka; znak slouží jako záloha |
| `modern` | znaky | bez assetů, světlý i tmavý režim (`prefers-color-scheme`) |
| `classic1` | — | záložní kopie, nemění se |

Téma ovlivňuje pouze vzhled, nikdy funkčnost. Nové téma:

1. vytvořte `Texyla/themes/moje/theme.css`,
2. nastavte `data-theme="moje"`.

Téma může použít vlastní ikony (a znaky skrýt), nebo nemít žádné assety
a nechat kreslit znaky — stačí dvě CSS pravidla popsaná výše.

## Chyby a varování

Instance sbírá chyby a varování (`getErrors()`). Zdroj (`source`) rozlišuje
`config`, `endpoint`, `texy`, `instance` a `external`. Zprávy z PHP se
do seznamu promítnou při inicializaci (varování z konfigurace) a po každém
požadavku na náhled.

Chyba z hromadné inicializace (`initAll()`) je v `getGlobalErrors()` a v poli
`element` nese textareu, které se týká — takže je dohledatelné, která z nich
selhala. `clearGlobalErrors()` je z API odstraní; hodí se při dynamickém
vytváření a rušení editorů, aby chyby nedržely reference na staré textarey.
