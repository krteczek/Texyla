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

Toolbar se sestavuje **dynamicky** z `Texyla/config/toolbar.json`:
`buttons` definují tlačítka a jejich vazbu na syntaxe (`syntax` = musí být
povolené všechny, `syntaxAny` = stačí jedna), `layout` určuje pořadí.
`getAvailableButtons()` vyfiltruje tlačítka podle `allowedSyntax`
z konfigurace.

`layout` je uspořádaný seznam položek:

| Typ | Význam |
|---|---|
| `button` | Odkaz na tlačítko podle `id`. |
| `separator` | Oddělovač. |
| `label` | Popisek sekce (`toolbar.insert`, `toolbar.other`). |
| `submenu` | Podnabídka: seznam `items` a `labelKey` pro přístupný název. |

Podnabídka se v klasickém tématu kreslí jako samostatná 15px buňka se šipkou
hned za předchozí položkou. Když hostitelské tlačítko není dostupné, šipka
zůstane na svém místě, aby se položky podnabídky neztratily.

Publikovaná kopie mapy vzniká příkazem `php bin/texyla publish` jako
`public/texyla/toolbar.json`. Lze ji editovat bez zásahu do JavaScriptu;
aplikace ji předá do atributu `data-texyla-toolbar`. Bez tohoto atributu
použije JavaScript mapu zabudovanou v balíčku.

Nadpisy jsou čtyři samostatné buňky (sloty) s podtrženým zápisem
(`###`, `***`, `===`, `---`). Vkládají surové úrovně Texy 1–4; jejich
zobrazená úroveň se počítá z `config.headingTop`:

| `headingTop` | Tlačítka |
|---:|---|
| 1 | H1 H2 H3 H4 |
| 2 | H2 H3 H4 H5 |
| 3 | H3 H4 H5 H6 |
| 6 | H6 |

Ikona i popisek se mění podle cílové úrovně (`h1.svg`–`h6.svg`). Když
by cílová úroveň přesáhla 6, slot se nezobrazí.

Typy tlačítek:

| Typ | Stav |
|---|---|
| `wrap` | Obalí výběr předponou a příponou. |
| `insert` | Vloží text na kurzor. |
| `dialog` | Otevře dialog s poli a vloží sestavenou syntaxi. |

### Dialogy

Dialog je společný mechanismus. Pole definuje `toolbar.json` v `dialog.fields`, výslednou syntaxi skládá `insert.template`:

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

- Enter odešle, Escape a klik mimo dialog zruší; Tab cyklí jen mezi prvky dialogu (modální chování),
- povinná pole se ověří před vložením a označí se `aria-invalid`,
- fokus se po zavření vrátí tam, odkud dialog vznikl,
- `destroy()` instance otevřený dialog zavře,
- textové pole `text` se předvyplní aktuálním výběrem; pokud ho dialog má, vložení výběr nahradí, jinak se vkládá na kurzor.

Tabulka a obrázek se neskládají šablonou, ale v kódu (`dialog-forms.ts`) — tabulka potřebuje vygenerovat mřížku podle počtu řádků a sloupců a obrázek musí zarovnáním uzavřít hranatou závorku (`[* url .(popis) <]`). Stylovaný text se skládá také v kódu: Texy zapisuje styl do složených závorek (`.{color:red}`) a šablona by je zaměnila za placeholder.

Hotové dialogy: akronym, odkaz, čtyři podtržené nadpisy H1–H4, obklopený nadpis, tabulka, blok kódu, obrázek a stylovaný text. Jediný připravený, ale vypnutý dialog je `block-html` — `block/html` není v serverovém stropu (`texyla-security.json`), takže by ho endpoint nevykreslil.

### Ikona, znak, nebo text

Každé tlačítko má v `toolbar.json` tři volitelné vrstvy:

| Pole | Význam |
|---|---|
| `glyph` | Výchozí znak (např. `B`, `▦`, `→`) – nezávisí na tématu. `null` = žádný. |
| `icon` | Cesta relativní ke kořeni tématu, např. `icons-svg/Text bold.svg` – volitelné. |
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

### Podnabídka v toolbaru

Položka `submenu` v `layout` se vykreslí jako šipka. Panel se otevře najetím
myší, kliknutím, dotykem nebo klávesami Enter/Space/ArrowDown. Uvnitř panelu
fungují ArrowUp/ArrowDown, Home/End, Tab a Escape; fokus se po zavření vrací
na šipku. Otevřená je vždy nejvýš jedna podnabídka, po `destroy()` se zavřou
všechny. Panel má `role="menu"`, položky `role="menuitem"` a šipka
`aria-haspopup` / `aria-expanded` / `aria-controls`.

Ikony v položkách podnabídky odpovídají `icon` tlačítka; když ikona chybí,
použije se `glyph`.

### Chyby a o aplikaci

Vpravo v toolbaru jsou dvě stavová tlačítka:

- **chyby** (výstražný trojúhelník s vykřičníkem, `icons-svg/Error.svg`; v tématech bez ikon glyph ⚠) — zobrazí se, jen když instance nějaké chyby nebo varování má; klik otevře seznam se závažností, kódem a textem,
- **o aplikaci** (logo Texyly) — verze, odkazy na dokumentaci a na `texyla.krteczek.cz`.

Tlačítko jazyka (`data-lang-switch`) zobrazuje v classic tématu vlajku
(`flags/cs.svg`, `flags/en.svg`), v ostatních tématech zkratku `CS`/`EN`.

Obě používají stejný dialogový mechanismus jako akce, takže se zavírají stejně (Escape, klik mimo, tlačítko).

## Náhled

Náhled je pod textareou a přepíná se tlačítkem `.texyla-preview-btn`.

- Tlačítko přepne editor ↔ náhled; v režimu náhledu je textarea i toolbar skrytý.
- Požadavek se posílá při každém přepnutí do náhledu, ne během psaní.
  Náhled se tedy sám neobnovuje — obnovení je vždy vyžádané.
- Během načítání panel ukazuje „Načítám…“ a tlačítko zůstává aktivní, takže se lze kdykoli vrátit do editoru; návrat rozběhnutý požadavek zruší. Požadavek má timeout 15 sekund.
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

Úpravy z toolbaru a dialogů se chovají jako psaní: vysílají na textarea
událost `input` (bublající, takže ji zachytí i formulář) a jdou vrátit
přes nativní undo historii prohlížeče (Ctrl+Z). Naproti tomu `setValue()`
událost `input` nevysílá — volá ho hostitelská aplikace, která o změně ví.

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

Ikony se načítají z `<assets-base>/themes/<název>/<cesta z mapy>`; classic používá `icons-svg/`.

### Témata v balíčku

| Téma | Tlačítka | Poznámka |
|---|---|---|
| `default` | znaky | bez assetů, výchozí |
| `classic` | SVG ikony | vzhled původní Texyly od Jana Marka; znak slouží jako záloha |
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
