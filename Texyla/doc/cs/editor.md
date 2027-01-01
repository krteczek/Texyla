# Editor, toolbar a náhled

JavaScriptová část Texyly. Vrstvy: `index` (veřejné API) → `library` (evidence instancí)
→ `instance` (jedna instance) → `toolbar`, `actions`, `selection`, `preview`, `theme`.

## Inicializace

```html
<script src="/texyla/texyla.js"></script>
```

`/texyla` je veřejná URL cesta odpovídající výchozímu cíli příkazu
`vendor/bin/texyla publish`, který `texyla.js` a `themes/` zapíše do
`public/texyla/` (viz [Publikace](publish.md)). Při publikaci jinam cestu
upravte podle skutečného umístění.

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
| `data-texyla-toolbar` | Volitelná JSON mapa toolbaru. Když je přítomna, úplně nahradí mapu zabudovanou v JavaScriptu; bez atributu se použije zabudovaná mapa. |
| `data-endpoint` | URL AJAX endpointu pro náhled. Chybějící atribut i prázdná hodnota `data-endpoint=""` znamenají chybějící endpoint a náhled nefunguje. |
| `data-theme` | Název tématu. V balíčku jsou jen `classic` (výchozí), `light` a `modern`; vlastní téma musí mít odpovídající adresář v publikovaných assetech (viz níže). |
| `data-assets-base` | Veřejná URL cesta k assetům (`themes/`, `lang/`, ikony, logo). Chybějící, prázdná nebo jen mezerová hodnota znamená výchozí `texyla`, tedy cestu relativní vůči URL stránky (přesněji vůči `document.baseURI`), nikoli vůči kořeni webu. |
| `data-assets-version` | Volitelná verze assetů (`?v=…`) proti zastaralé cache; připojuje se i k jazykovým balíčkům a `lang/index.json`. |
| `data-lang` | Jazyk rozhraní editoru: libovolný 2–3písmenný kód (např. `cs`, `en`, `de`). Bez atributu se použije výchozí `en`. Nesouvisí s typografickým `locale` Texy. Viz „Jazyky a jazykové balíčky“ níže. |
| `data-lang-list` | Volitelný seznam jazyků pro přepínač, oddělený čárkami (např. `cs,en,de`), v pořadí přepínání. Bez atributu se seznam bere z `lang/index.json` vytvořeného příkazem publish. Připraví ho parametr `$languages` metody `getAttributes()`, nebo ho aplikace napíše sama. |
| `data-lang-switch` | Pokud je atribut přítomen, toolbar zobrazí tlačítko pro přepnutí jazyka. Hodnota se nekontroluje: i `data-lang-switch="false"` a `data-lang-switch="0"` tlačítko zapnou, protože se testuje jen přítomnost atributu. |
| `data-texyla-max-bytes` | Volitelný limit počítadla bajtů: velikost databázového pole aplikace v bajtech jako kladné celé číslo. Připraví ho parametr `$maxBytes` metody `getAttributes()`, nebo ho aplikace napíše sama. Bez atributu (nebo s neplatnou hodnotou) se počítadlo nezobrazí. Viz „Počítadlo bajtů“ níže. |

Atributy připraví `Texyla\Editor::getAttributes()`. U jazyka je rozdíl mezi
ručním HTML a PHP důležitý: PHP přijme jen 2–3písmenný kód, takže hodnota
`en-US` přes PHP vůbec nevznikne — `getAttributes()` vyhodí
`InvalidArgumentException`; stejně dopadnou například `en_US` nebo
`english`. Libovolný platný kód, třeba `de` nebo `xx`, PHP propustí
a JavaScript pro něj zkusí načíst jazykový balíček (viz níže); když se to
nepodaří, tiše použije angličtinu. Neplatný tvar v ručně psaném HTML
JavaScript rovnou nahradí výchozí angličtinou.

Název tématu se v JavaScriptu validuje bez ohledu na velikost písmen, ale
dál se používá přesně tak, jak je napsaný. `data-theme="Classic"` tedy
projde, wrapper dostane třídu `texyla-theme-Classic` a CSS i ikony se budou
hledat pod `themes/Classic/…`, což na case-sensitive serveru nemusí existovat.
Ikony systémových tlačítek se hledají pod názvem tématu přesně tak, jak je
napsaný, takže pod `Classic` se nenajdou: tlačítko chyb i tlačítko jazyka
zůstanou u znaku, respektive zkratky jazyka. Používejte proto malá písmena
přesně podle názvu adresáře tématu.

## Jazyky a jazykové balíčky

Čeština (`cs`) a angličtina (`en`) jsou zapečené přímo v editoru a fungují
bez dalšího souboru. Slovenština (`sk`) se dodává jako hotový jazykový
balíček `lang/sk.json`. Další jazyk se přidává jazykovým balíčkem — jedním
souborem `lang/<kód>.json` v publikovaném adresáři assetů, tedy například
`public/texyla/lang/de.json` při výchozí publikaci. Editor ho načte
z `<data-assets-base>/lang/<kód>.json`; je-li nastavená verze assetů,
připojí k adrese `?v=<verze>` stejně jako u CSS a ikon. Po ruční úpravě
balíčku proto verzi assetů zvyšte (parametr `$assetsVersion`, atribut
`data-assets-version`), jinak může prohlížeč dál používat starou kopii
z cache.

Bez atributu `data-lang` je výchozí jazyk nově **angličtina** (`en`).
Dřívější výchozí čeština už neplatí: český web si `data-lang="cs"` nastaví
výslovně, přes PHP parametrem `$language` metody `getAttributes()` nebo
ručně v HTML. Angličtina je zároveň záloha pro všechny ostatní případy
níže.

Přepínač jazyka (`data-lang-switch`) cykluje přes seznam jazyků. Ten určuje
atribut `data-lang-list` (přes PHP parametr `$languages`); bez něj si editor
seznam vezme z `lang/index.json`, který generuje příkaz publish. Ručně
přidaný soubor bez publish přepínač sám nenajde — uveďte jeho kód
v `data-lang-list`, například `data-lang-list="cs,en,de"`. Samotný jazyk
z `data-lang` funguje i bez seznamu, seznam je potřeba jen pro přepínač.
Zapečené `cs` a `en` jsou v seznamu vždy, i když je atribut ani index
neuvádí. Při jazyku mimo `cs`/`en` se toolbar postaví až po načtení
balíčku, aby se neobjevil napůl přeložený; při selhání načtení se postaví
anglicky.

Načtené balíčky si editor drží v paměti stránky podle zdroje
(`data-assets-base` + `data-assets-version` + jazyk), každý nejvýše
256 KiB. Celkový strop cache zatím není: v dlouho běžící SPA, která
opakovaně vytváří editory s mnoha různými zdroji, může cache postupně
růst. Je to známá věc k řešení v 2.1 (například LRU), běžné stránky
se netýká.

### Formát balíčku

```json
{
  "format": 1,
  "language": "de",
  "name": "Deutsch",
  "texyla": "2.0",
  "strings": {
    "button.bold": "Fett",
    "button.bold.title": "Fettschrift (**Text**)",
    "counter.remaining": "Noch {remaining} B von {max} B",
    "message.REQUEST_TOO_LARGE": "Die Anfrage ist zu groß."
  }
}
```

- `format` — verze formátu balíčku; současná je `1`. Balíček s vyšším
  `format`, než editor zná, se odmítne a použije se angličtina.
- `language` — kód jazyka; musí souhlasit s názvem souboru i s vyžádaným
  kódem z `data-lang`, jinak se balíček odmítne.
- `name` — název jazyka v něm samém (např. `Deutsch`).
- `texyla` — volitelná verze Texyly, pro kterou balíček vznikl. Je jen
  informativní, editor ji nekontroluje.
- `strings` — plochá mapa klíč → přeložený řetězec. Klíče jsou tytéž jako
  v anglickém slovníku editoru (tlačítka `button.*`, dialogy `dialog.*`,
  zprávy `message.*` a další).

Balíček nemusí být úplný: chybějící klíč se doplní z angličtiny, takže
částečný překlad je použitelný a nové klíče novější verze editoru vyjdou
anglicky, dokud je balíček nedoplní. Klíče navíc, které editor nezná, se
ignorují. Placeholdery v řetězcích (`{remaining}`, `{max}`) zachovejte
přesně podle anglického originálu téhož klíče — názvy se nepřekládají,
pořadí v textu lze přizpůsobit jazyku. Řetězec s neznámým placeholderem
se zahodí a pro daný klíč se použije angličtina.

Když se balíček nepodaří načíst — soubor chybí, síť selže, JSON je
neplatný, nebo nesouhlasí `format`/`language` — editor pokračuje tiše
anglicky, bez chyby pro uživatele, a `getLanguage()` hlásí `en`, ne
vyžádaný kód. Totéž platí pro přepnutí na takový jazyk za běhu.

Balíček obsahuje vlajky češtiny, angličtiny a slovenštiny. Tlačítko
přepínače hledá v každém tématu `themes/<téma>/flags/<kód>.svg`; když
obrázek chybí, zůstane textová zkratka (`DE`). Vlastní vlajku si lze do
publikovaného adresáře doplnit ručně, publish cizí soubor nemaže (viz
[Publikace](publish.md)).

## Počítadlo bajtů

Textarea je jedno místo nastavení editoru: nese konfiguraci získanou z Texy (`data-texyla-config`) a případně i limit bajtů (`data-texyla-max-bytes`). Aplikace do limitu předává velikost svého databázového pole, například přes parametr `$maxBytes` metody `Editor::getAttributes()` (viz [Veřejné API](api.md)), nebo atribut napíše sama:

```php
$attributes = Texyla\editor()->getAttributes(
    $texy,
    '/texyla/texyla-endpoint.php',
    maxBytes: 65535,   // velikost pole v databázi, v bajtech
);
```

Je-li limit nastavený, editor pod textareou zobrazí počítadlo (`.texyla-byte-counter`), kolik bajtů zbývá: česky „Zbývá {zbývá} B z {limit} B“, po překročení „Překročeno o {přes} B (limit {limit} B)“ a prvek dostane třídu `.texyla-byte-counter--over`. Text je lokalizovaný podle jazyka rozhraní editoru a čísla se formátují podle něj; na prvku jsou i atributy `data-used` a `data-remaining` s počtem použitých a zbývajících bajtů (záporné při překročení).

- Počítají se **skutečné UTF-8 bajty** obsahu textarey (`TextEncoder`), ne znaky: české písmeno s diakritikou jsou 2 B, znak CJK 3 B, emoji 4 B. Rozhoduje tedy velikost v bajtech, jak ji uvidí databáze, ne počet znaků.
- Počítadlo se přepočítá při psaní (událost `input`, včetně úprav z toolbaru a dialogů) i při programovém `setValue()`.
- Počítadlo jen **varuje**. Nic nevynucuje: psaní, odeslání formuláře ani náhled neblokuje a text neořezává. Vynucení limitu při uložení je starost aplikace.
- Bez limitu se počítadlo nezobrazuje vůbec. Neplatná hodnota atributu (nečíselná, nula, záporná) počítadlo prostě nezapne; inicializace kvůli ní neselže. Naproti tomu PHP parametr `$maxBytes` menší než 1 vyhodí `InvalidArgumentException`.
- Limit se **neposílá do endpointu** a endpoint ho nezná ani nevynucuje; limity endpointu jsou velikost těla požadavku a strop 4 MiB na vykreslené HTML (viz [JSON kontrakt](json-contract.md)).
- V režimu náhledu je počítadlo skryté spolu s textareou a toolbarem; po `destroy()` zmizí s ostatním DOM instance.

## Toolbar

Toolbar se sestavuje **dynamicky** z `Texyla/config/toolbar.json`:
`buttons` definují tlačítka a jejich vazbu na syntaxe (`syntax` = musí být
povolené všechny, `syntaxAny` = stačí jedna), `layout` určuje pořadí.
`getAvailableButtons()` vyfiltruje tlačítka podle `allowedSyntax`
z konfigurace.

Je-li textarea `readonly` nebo `disabled` (včetně zakázaného nadřazeného `<fieldset>`), akční tlačítka toolbaru jsou deaktivovaná a žádná akce ani dialog text nezmění; náhled a stavová tlačítka zůstávají dostupné. Po odemčení textarey se tlačítka sama znovu aktivují. Atribut `maxlength` akce respektují jako nativní psaní: vkládaný text se na limitu ořízne.

Když má tlačítko obě pravidla, rozhoduje pouze `syntax` a `syntaxAny` se
úplně ignoruje. Tlačítko bez `syntax` i bez `syntaxAny` není vázané na
žádnou syntaxi a je dostupné vždy — pokud je `enabled: true` a je uvedené
v `layout` (u nadpisového slotu navíc záleží na `headingTop`, viz níže).
Prázdné pole `syntax: []` ani `syntaxAny: []` není způsob, jak pravidlo
vypnout; validace mapy prázdné pole odmítne, pravidlo se musí vynechat celé.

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

Publikovaná kopie mapy vzniká příkazem `vendor/bin/texyla publish` jako
`public/texyla/toolbar.json`. Lze ji editovat bez zásahu do JavaScriptu;
aplikace ji ale musí sama načíst a předat do atributu `data-texyla-toolbar`
(přes PHP jako pole parametru `$toolbar` metody `getAttributes()`, nebo
ručně jako JSON v HTML). Samotná publikace souboru editor nepřepne. Bez
tohoto atributu použije JavaScript mapu zabudovanou v balíčku.

### Omezení editace `toolbar.json`

- **Neplatná mapa shodí inicializaci, bez fallbacku.** Neplatný JSON
  v `data-texyla-toolbar` i strukturálně neplatná mapa (chybějící povinné
  pole, duplicitní `id`, odkaz layoutu na neznámé tlačítko, prázdný
  `layout` apod.) vyhodí chybu a editor nevznikne. Zabudovaná mapa se jako
  záloha nepoužije. Při hromadné inicializaci `initAll()` se chyba uloží do
  `getGlobalErrors()` a ostatní textarey se inicializují dál; přímé
  `Texyla.init()` chybu vyhodí volajícímu.
- **Každé tlačítko musí mít `icon`, `labelKey` a `titleKey`.** Klíče jsou
  povinné, i když se nakonec nepoužijí: `icon` musí být neprázdná cesta,
  nebo `null` (bez ikony), `labelKey` a `titleKey` musí být řetězce.
  Volitelný je jen `glyph` (chybějící nebo `null` = žádný znak).
- **Vlastní klíče překladů dodat nelze.** Jazykový balíček překládá jen
  známé klíče editoru; nový `labelKey`/`titleKey` proto nenajde překlad:
  popisek tlačítka spadne na jeho `id`, titulek na popisek, popisek podnabídky na samotný klíč, popisek pole dialogu na název pole a
  volba selectu na svou hodnotu. Vlastní tlačítko tak může mít vlastní `id`
  a znak, ale ne vlastní lokalizovaný text.
- **ID `table`, `image` a `span` jsou rezervovaná** pro vestavěné dialogy;
  vlastní tlačítka je nesmí používat. Implementace podle nich vestavěné
  dialogy pozná a jejich výsledek skládá v kódu, takže se pro tlačítka
  s těmito `id` `insert.template` ignoruje (u `span` v mapě ani není),
  protože tabulka generuje mřížku podle řádků a sloupců, obrázek musí
  zarovnáním uzavřít hranatou závorku a stylovaný text zapisuje styl do
  složených závorek. Editace šablony těchto tří tlačítek tedy nic nezmění;
  ostatní dialogy šablonu z mapy používají.

Nadpisy jsou čtyři samostatné buňky (sloty) s podtrženým zápisem
(`###`, `***`, `===`, `---`). Vkládají surové úrovně Texy 1–4; jejich
zobrazená úroveň se počítá z `config.headingTop`:

| `headingTop` | Tlačítka |
|---:|---|
| 1 | H1 H2 H3 H4 |
| 2 | H2 H3 H4 H5 |
| 3 | H3 H4 H5 H6 |
| 4 | H4 H5 H6 |
| 5 | H5 H6 |
| 6 | H6 |

Hodnota `headingTop` mimo rozsah 1–6 se v JavaScriptu tiše ořízne na
nejbližší mez (menší než 1 na 1, větší než 6 na 6); žádná chyba ani varování
v editoru nevznikne. (Endpoint takovou konfiguraci při náhledu odmítne,
toolbar se ale mezitím zobrazí s oříznutou hodnotou.)

Ikona i popisek se mění podle cílové úrovně. Ikona nadpisového slotu se
nebere z mapy, ale skládá se jako `icons-svg/Text heading <úroveň>.svg`
(například `icons-svg/Text heading 5.svg`) pod adresářem tématu. Když by
cílová úroveň přesáhla 6, slot se nezobrazí.

Typy tlačítek:

| Typ | Stav |
|---|---|
| `wrap` | Obalí výběr předponou a příponou. |
| `insert` | Vloží text na kurzor. |
| `dialog` | Otevře dialog s poli a vloží sestavenou syntaxi. |

Bílé znaky na krajích výběru zůstávají při obalení vně značek — slovo
označené dvojklikem i s následující mezerou dá po kurzívě `//omnis// iste`,
ne `//omnis //iste`. Totéž platí pro inline dialogy obalující výběr
(odkaz, zkratka, stylovaný text) a pro vložení obrázku; blokové dialogy
obsah výběru nemění. Výběr jen z bílých znaků vloží placeholder před ně.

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
| titulek dialogu | `dialog.<button.id>.title`, jinak překlad `labelKey` tlačítka, jinak `button.id` |
| popisek pole | `dialog.<název pole>` |
| tlačítka | `dialog.submit`, `dialog.cancel` |
| hláška validace | `dialog.required` |

Titulek se tedy odvozuje od `id` tlačítka, **ne** od `dialog.id`. U nadpisů
má tlačítko `id: "h1"` a dialog `id: "heading-h1"`, hledá se proto
`dialog.h1.title`; když překlad chybí, použije se popisek tlačítka
z `labelKey`. Stejně tak nové dialogy bez vlastního titulku v překladech
zobrazí popisek svého tlačítka.

Chování:

- Enter odešle dialog z jednořádkových polí; v poli
  typu `textarea` Enter vloží nový řádek a dialog neodešle — odeslat jde
  tlačítkem. Escape a klik mimo dialog zruší; Tab cyklí jen mezi prvky
  dialogu (modální chování).
- Validace je záměrně úzká a formulář má `novalidate`, takže prohlížeč
  vlastní kontrolu neprovádí. Kontroluje se jen to, že povinné pole není
  prázdné (po oříznutí mezer) a že číslo není `NaN` ani mimo rozsah
  `min`–`max`. **Formát URL se nekontroluje** — do pole `url` projde libovolný neprázdný
  text. Povinný `checkbox` je z validace vyjmutý: `required: true` u něj nic
  nevynutí a ani nedostane `aria-required`.
- Validace se zastaví u prvního neplatného pole: jen to dostane
  `aria-invalid` a fokus, další pole se v tomto průchodu neoznačí, i kdyby
  byla také neplatná.
- Pole `text` i pole `content` se předvyplní aktuálním výběrem; pokud
  dialog některé z nich má, vložení výběr nahradí, jinak se vkládá na
  kurzor. Ostatní pole začínají prázdná, číslo na `3`, checkbox zaškrtnutý
  a select na první volbě.
- Fokus se po zavření vrátí tam, odkud dialog vznikl, pokud je ten prvek
  stále v dokumentu. Výjimkou je `destroy()` instance s otevřeným dialogem:
  dialog se zavře a fokus se vrátí na tlačítko toolbaru, které se vzápětí
  odstraní, takže fokus typicky skončí na `body`.
- Každá instance má vlastní správce dialogů. Dvě instance tedy mohou mít
  otevřené dva dialogy zároveň a jeden Escape zavře oba, protože každý
  poslouchá klávesy na dokumentu zvlášť.
- Hostitelská stránka nesmí overlay dialogu sama odstraňovat z DOM. Když
  overlay zmizí zvenčí, zavření se nedokončí a promise dialogu zůstane
  nevyřešená — akce, která na výsledek čeká, se nikdy nevrátí a nepomůže
  ani pozdější `destroy()`.

Tabulka a obrázek se neskládají šablonou, ale v kódu (`dialog-forms.ts`) — tabulka potřebuje vygenerovat mřížku podle počtu řádků a sloupců a obrázek musí zarovnáním uzavřít hranatou závorku (`[* url .(popis) <]`). Stylovaný text se skládá také v kódu: Texy zapisuje styl do složených závorek (`.{color:red}`) a šablona by je zaměnila za placeholder.

Hotové dialogy: akronym (`acronym`), odkaz (`link`), rychlý odkaz
(`quicklink`), wiki odkaz (`wikilink`), markdown odkaz (`markdown-link`),
referenční odkaz (`reference-link`), čtyři podtržené nadpisy H1–H4
(`h1`–`h4`), obklopený nadpis (`heading-surrounded`), tabulka (`table`),
blok kódu (`block-code`), markdown blok kódu (`fenced-code`), obrázek
(`image`), referenční obrázek (`image-reference`), div blok (`block-div`),
textový blok (`block-text`), komentář (`block-comment`) a stylovaný text
(`span`). Jediný připravený, ale vypnutý dialog je `block-html` — `block/html` není v serverovém stropu (`texyla-security.json`), takže by ho endpoint nevykreslil.

### Ikona, znak, nebo text

Každé tlačítko má v `toolbar.json` tyto vrstvy:

| Pole | Význam |
|---|---|
| `glyph` | Výchozí znak (např. `B`, `▦`, `→`) – nezávisí na tématu. Volitelný; chybějící nebo `null` = žádný. |
| `icon` | Povinný klíč: cesta relativní ke kořeni tématu, např. `icons-svg/Text bold.svg`, nebo `null` = bez ikony. |
| `labelKey` | Povinný klíč textového labelu z překladů – použije se jako text tlačítka, když není znak ani ikona, a vždy jako text položky podnabídky. |
| `titleKey` | Povinný klíč titulku z překladů – přístupný název tlačítka. |

Instance vykreslí **ikonu i znak zároveň** a rozhodnutí nechá na CSS:

```css
/* výchozí: znaky */        .texyla-toolbar__icon { display: none; }
/* classic: ikony */        .texyla-theme-classic .texyla-toolbar__icon  { display: block; }
                            .texyla-theme-classic .texyla-toolbar__glyph { display: none; }
```

Když tlačítko ikonu nemá (`icon: null`) nebo se ikona nenačte, dostane
atribut `data-no-icon="1"` a CSS tématu má zobrazit jeho znak (viz kontrakt
témat níže). Téma tak nemusí mít kompletní sadu ikon a přesto je použitelné.
Pozor na kombinaci bez znaku: tlačítko s ikonou, ale bez `glyph`, po selhání
ikony dostane `data-no-icon`, ale nemá co zobrazit — zůstane prázdné
(přístupný název dál nese `aria-label`). Textový label se jako tlačítko
vykreslí jen tehdy, když chybí ikona i znak zároveň.

Přístupný název nese `aria-label` z `titleKey`; znak i ikona jsou dekorace
(`aria-hidden`, respektive prázdný `alt`).

### Podnabídka v toolbaru

Položka `submenu` v `layout` se vykreslí jako šipka. Panel se otevře najetím
myší, kliknutím, dotykem nebo klávesami Enter/Space/ArrowDown. Uvnitř panelu
fungují ArrowUp/ArrowDown, Home/End, Tab a Escape.

Zavírání a fokus mají přesná pravidla:

- Fokus se na šipku vrací **jen při zavření klávesou Escape** z panelu.
  Při zavření Tabem fokus pokračuje přirozeně dál, při kliknutí mimo
  podnabídku, výběru položky nebo přepnutí šipkou se fokus programově
  nevrací.
- Otevřená je vždy nejvýš jedna podnabídka **v rámci jedné instance**;
  otevření další zavře předchozí téže instance. Podnabídky různých instancí
  se navzájem nezavírají.
- Kliknutí mimo podnabídku ji zavře okamžitě. Odjetí myší nebo odchod
  fokusu z podnabídky ji zavře až po prodlevě 250 ms, takže krátké vyjetí
  myší panel nezavře; návrat myši prodlevu zruší.
- Po `destroy()` se zavřou všechny podnabídky instance.

Panel má `role="menu"`, položky `role="menuitem"` a šipka
`aria-haspopup` / `aria-expanded` / `aria-controls`.

Ikony v položkách podnabídky odpovídají `icon` tlačítka; vykreslí se ikona
i znak zároveň a CSS tématu rozhodne, co je vidět. Když ikona chybí nebo se
nenačte, položka dostane `data-no-icon="1"` a má se zobrazit její `glyph`;
textový popisek položky je vidět vždy.

### Chyby a o aplikaci

Vpravo v toolbaru jsou dvě stavová tlačítka:

- **chyby** (výstražný trojúhelník s vykřičníkem, `icons-svg/Error.svg`; v tématech bez ikon glyph ⚠) — zobrazí se, jen když instance nějaké chyby nebo varování má; klik otevře seznam se závažností, kódem a textem. Na tlačítku je odznak s počtem chyb a varování v seznamu a počet je i v `aria-label`.
- **o aplikaci** (logo Texyly) — verze, odkazy na dokumentaci a na `texyla.krteczek.cz`.

> **Výhrada k odkazům na dokumentaci:** odkazy v dialogu „O Texyle“ vedou na
> `<data-assets-base>/doc/cs/editor.md` a obdobné české soubory — vždy česky,
> bez ohledu na jazyk rozhraní. Publikovaný adresář ale `doc/` vůbec
> neobsahuje (`vendor/bin/texyla publish` kopíruje jen `texyla.js`,
> `texyla.png`, `toolbar.json`, `lang/`, témata a endpoint), takže v běžné instalaci
> tyto odkazy skončí na 404. Fungovaly by jen tehdy, když si aplikace
> adresář `doc/cs/` pod assets base sama ručně umístí. Odkaz na web
> `texyla.krteczek.cz` tím není dotčený.

Tlačítko jazyka (`data-lang-switch`) zobrazuje ve všech tématech vlajku
(`flags/<kód>.svg`, např. `flags/cs.svg`); chybí-li vlajka, zůstane zkratka
jazyka (`CS`, `EN`, `DE`, …).

Obě používají stejný dialogový mechanismus jako akce, takže se zavírají stejně (Escape, klik mimo, tlačítko).

## Náhled

Náhled je pod textareou a přepíná se tlačítkem `.texyla-preview-btn`.

- Tlačítko přepne editor ↔ náhled; v režimu náhledu je textarea i toolbar skrytý.
- Bez endpointu (chybějící nebo prázdný `data-endpoint`) se editor ani
  toolbar neskryjí: viditelný zůstane editor i toolbar a pod nimi se jen
  otevře panel s chybou chybějícího endpointu.
- Požadavek se posílá při každém přepnutí do náhledu, ne během psaní.
  Náhled se tedy sám neobnovuje — obnovení je vždy vyžádané.
- Během načítání panel ukazuje „Načítám…“ a tlačítko zůstává aktivní, takže se lze kdykoli vrátit do editoru; návrat rozběhnutý požadavek zruší. Požadavek má timeout 15 sekund.
- Prázdné HTML se zobrazí jako „Žádný obsah“.
- Pod vykresleným HTML je rozbalovací „Zdrojové HTML“ (`.texyla-preview-source`), takže je vidět přesně to, co endpoint vrátil.
- Chyba se zobrazí v panelu jako `.texyla-error`; **obsah textarea zůstává nedotčen**. Chybou je: chybějící endpoint, síťová chyba (endpoint nedostupný), timeout po 15 sekundách, HTTP chyba, neplatný JSON, neplatný kontrakt (včetně nepodporované verze) a strukturovaná odpověď se `success: false`.
- Strukturovaná chybová odpověď se zpracuje i pro jiné HTTP statusy než
  422: když odpověď s chybovým statusem nese platný kontrakt se
  `success: false`, zobrazí se její první zpráva (lokalizovaně podle kódu)
  a všechny zprávy se zapíšou do seznamu chyb. Teprve odpověď bez platného
  kontraktu, nebo se `success: true` na chybovém statusu, skončí jako
  obecná HTTP chyba.
- Zastaralá odpověď se zahodí a po `destroy()` náhled do DOM nezasahuje.

Programová změna obsahu náhled neobnoví:

```javascript
editor.setValue('Nový obsah');
editor.refreshPreview();   // explicitní požadavek na nový náhled
editor.getLanguage();      // aktuální jazyk rozhraní, např. 'cs'
editor.setLanguage('en'); // přepne jazyk (toolbar a dialogy se sestaví znovu)
```

`refreshPreview()` náhled pouze vytvoří a vykreslí do panelu; nepřepíná režim.
Volání při skrytém panelu proto požadavek normálně odešle a výsledek (nebo
chybu, včetně chybějícího endpointu) vykreslí do skrytého panelu — uživatel
ho uvidí až po přepnutí do náhledu, které ale pošle požadavek nový.

`setLanguage()` má vedlejší účinky, se kterými je třeba počítat:

- Běžící požadavek na náhled zruší a zahodí i režim náhledu: po přepnutí
  jazyka je vidět editor (textarea i toolbar), panel náhledu je skrytý a
  prázdný, i když byl předtím náhled zobrazený.
- Přepnutí na jazyk mimo zapečené `cs`/`en` načte jeho balíček
  z `lang/<kód>.json`; když se to nepodaří, nebo je kód neplatný, editor
  tiše přejde na angličtinu a žádná chyba pro uživatele nevznikne. Atribut
  `data-lang` se neaktualizuje ani při úspěšném
  přepnutí; zůstává v něm původní hodnota z HTML, takže z atributu nelze
  poznat aktuální jazyk (ten vrací `getLanguage()`).
- Když přestavba toolbaru při přepnutí selže, instance přejde do stavu
  `failed` a chyba se vyhodí volajícímu. Pokud navíc selže i následný
  úklid po neúspěšné přestavbě, jeho chyba původní chybu přestavby překryje
  a volající uvidí jen tu úklidovou.

Úpravy z toolbaru a dialogů se chovají jako psaní: vysílají na textarea
bublající událost `input`, takže ji zachytí i formulář. Nativní undo
historie prohlížeče (Ctrl+Z) ale **není garantovaná**: funguje jen tehdy,
když se úprava provede přes `document.execCommand('insertText')`. Když
`execCommand` není k dispozici, selže, nebo se vkládá prázdný text, použije
se záložní cesta přes `setRangeText` (případně přímé přepsání `value`) a
událost `input` se vyšle ručně — u této cesty záleží na prohlížeči, zda
úpravu do undo historie zapíše. Ručně vyslaná událost má vždy
`inputType: 'insertText'` a `data` s vkládaným textem, i když šlo o
nahrazení výběru nebo smazání; hostitelská aplikace z `inputType` druh
úpravy nepozná. Naproti tomu `setValue()` událost `input` nevysílá — volá ho hostitelská aplikace, která o změně ví.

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
    <div class="texyla-byte-counter" data-used="…" data-remaining="…">Zbývá … B z … B</div>
    <button class="texyla-preview-btn">Náhled</button>
    <div class="texyla-preview" hidden>
        <div class="texyla-preview-rendered">…</div>
    </div>
</div>
```

Počítadlo `.texyla-byte-counter` ve struktuře je jen tehdy, když je nastavený `data-texyla-max-bytes`.

Téma se aplikuje dvěma způsoby:

1. třídou `texyla-theme-<název>` na wrapperu,
2. načtením `CSS` z `<assets-base>/themes/<název>/theme.css`.

CSS se vkládá jednou pro konkrétní URL včetně verze: porovnává se absolutní
URL odkazu, takže staticky vložený stejný soubor v HTML se znovu nevkládá a
další instance se stejným tématem a verzí nic nepřidají. Jiná verze
(`?v=…`), jiná assets base nebo jiné téma ale znamenají jinou URL a další
`<link>` se vloží — na stránce tak může být víc verzí téhož tématu zároveň.
Vložený odkaz nese atribut `data-texyla-theme="<název>"`.

Ikony se načítají z `<assets-base>/themes/<název>/<cesta z mapy>`; všechna tři témata používají `icons-svg/`. Chybí-li nebo se nenačte `data-theme`, JavaScript použije `classic`.
Logo v tlačítku „o aplikaci“ a v dialogu se načítá z `<assets-base>/texyla.png`,
tedy mimo adresář tématu, a to ve všech tématech.

### Témata v balíčku

| Téma | Tlačítka | Poznámka |
|---|---|---|
| `classic` | SVG ikony | vzhled původní Texyly od Jana Marka; výchozí téma, znak slouží jako záloha |
| `light` | SVG ikony | světlé téma; vlastní Tabler SVG ikony (MIT, viz `NOTICE`) a vlajky, znak jako záloha |
| `modern` | SVG ikony | vlastní Tabler SVG ikony (MIT, viz `NOTICE`) a vlajky; světlý i tmavý režim (`prefers-color-scheme`), v tmavém režimu se ikony invertují, znak jako záloha |

Všechna témata potřebují své `theme.css` a ikony v publikovaném adresáři
a editor k nim vždy načítá i logo `texyla.png` z assets base. Tlačítko,
pro které téma ikonu nemá, kreslí znak (glyph) jako zálohu.

Téma ovlivňuje pouze vzhled, nikdy funkčnost. Nové téma se nezakládá
v balíčku, ale v publikovaném adresáři aplikace:

1. vytvořte `<assets-base>/themes/moje/theme.css` (například
   `public/texyla/themes/moje/theme.css`), případně i ikony v cestách,
   na které odkazuje mapa toolbaru,
2. nastavte `data-theme="moje"` přesně v tomto tvaru, včetně velikosti
   písmen.

Běžná publikace vlastní téma v cílovém adresáři nezná: neaktualizuje ho, ale ani
ho nemaže, protože odstraňuje jen soubory evidované ve svém manifestu.
Údržba vlastního tématu je proto na aplikaci.

### Kontrakt CSS tématu

Téma musí ostylovat všechny prvky, které instance vytváří, jinak zůstanou
bez vzhledu. Všechna pravidla se píšou pod `.texyla-theme-<název>`:

- **Wrapper a textarea:** `.texyla-wrap`, `textarea[data-texyla]` a pravidlo
  pro `[hidden]`, které musí přebít ostatní `display` pravidla tématu —
  režim náhledu skrývá textareu, toolbar i panel právě atributem `hidden`.
- **Toolbar:** `.texyla-toolbar`, `.texyla-toolbar__btn` (včetně variant
  `--text`, `--submenu`, `--errors`, `--about`, `--language`),
  `.texyla-toolbar__icon`, `.texyla-toolbar__glyph` (i `--wide`),
  `.texyla-toolbar__separator`, `.texyla-toolbar__label`,
  `.texyla-toolbar__system`, `.texyla-toolbar__badge` (odznak s počtem
  chyb), `.texyla-toolbar__logo` a `.texyla-toolbar__flag`.
- **Podnabídka:** `.texyla-toolbar__submenu`,
  `.texyla-toolbar__submenu-arrow`, `.texyla-toolbar__menu-panel`,
  `.texyla-toolbar__menu-item`, `.texyla-toolbar__menu-icon`,
  `.texyla-toolbar__menu-glyph`, `.texyla-toolbar__menu-label`.
- **Počítadlo bajtů:** `.texyla-byte-counter` a její varianta `.texyla-byte-counter--over` pro překročený limit (všechna tři témata v balíčku je stylují).
- **Náhled:** `.texyla-preview-btn`, `.texyla-preview`,
  `.texyla-preview-rendered`, `.texyla-empty`, `.texyla-error`,
  `.texyla-preview-source-details`, `.texyla-preview-source-label`,
  `.texyla-preview-source`.
- **Dialogy:** `.texyla-dialog-overlay`, `.texyla-dialog`,
  `.texyla-dialog__title`, `.texyla-dialog__form`, `.texyla-dialog__field`,
  `.texyla-dialog__label`, `.texyla-dialog__input` (včetně
  `[aria-invalid="true"]`), `.texyla-dialog__error`,
  `.texyla-dialog__footer`, `.texyla-dialog__button` (i `--submit` a
  `--cancel`), `.texyla-dialog__content`.
- **Dialog „o aplikaci“ a seznam chyb:** `.texyla-about` a její prvky
  (`__head`, `__logo`, `__name`, `__version`, `__tagline`, `__heading`,
  `__links`, `__website`), `.texyla-errors` a její prvky (`__list`,
  `__item`, `__item--error`, `__item--warning`, `__head`, `__severity`,
  `__code`, `__message`, `__empty`, `__help`).

Součástí kontraktu je i záloha `data-no-icon`: tlačítko toolbaru, položka
podnabídky i systémová tlačítka s ikonou (chyby, jazyk v classic) dostanou
`data-no-icon="1"`, když ikonu nemají nebo se nenačte. Téma, které kreslí
ikony a znaky skrývá, proto musí mít pravidla, která pod `[data-no-icon]`
ikonu skryjí a znak zobrazí, pro tlačítka i pro položky podnabídky:

```css
.texyla-theme-moje .texyla-toolbar__btn[data-no-icon] .texyla-toolbar__icon,
.texyla-theme-moje .texyla-toolbar__menu-item[data-no-icon] .texyla-toolbar__menu-icon { display: none; }
.texyla-theme-moje .texyla-toolbar__btn[data-no-icon] .texyla-toolbar__glyph,
.texyla-theme-moje .texyla-toolbar__menu-item[data-no-icon] .texyla-toolbar__menu-glyph { display: inline-block; }
```

Téma může použít vlastní ikony (a znaky skrýt), nebo nemít žádné ikony
a nechat kreslit znaky — pak musí ikony skrýt plošně. Všechna tři témata
v balíčku kreslí ikony a znak nechávají jen jako zálohu.

## Destroy a obnova

`destroy()` zruší běžící náhled, zavře dialogy a podnabídky, odstraní
toolbar, panel náhledu i wrapper a textareu vrátí na její původní místo.
Obnova původního stavu má ale přesné hranice:

- Obnovuje se jen to, co instance sama změnila na textaree: marker
  `data-texyla`, pokud ho instance přidala (marker z PHP zůstává), a
  `hidden` textarey, pokud byla skrytá kvůli náhledu (vrátí se hodnota
  před inicializací). Ostatní atributy ani obsah textarey se nemění.
- Odkaz na CSS tématu v `<head>` po `destroy()` zůstává. Sdílí ho celá
  stránka a instance ho neodstraňuje, ani když byla poslední.
- Když hostitelská stránka mezitím wrapper z dokumentu odstranila,
  textarea zůstane odpojená: `destroy()` ji z wrapperu vyjme, ale nemá ji
  kam vrátit, takže se v dokumentu znovu neobjeví. Wrapper proto stránka
  nesmí sama přesouvat ani mazat.
- Chyba při úklidu v `destroy()` se vyhodí volajícímu až po dokončení
  evidence; instance je i tak považovaná za zničenou. Naproti tomu
  `destroyAll()` chyby jednotlivých instancí jen zaloguje do konzole a
  pokračuje dál — volající se o nich z návratové hodnoty nedozví.

## Chyby a varování

Instance sbírá chyby a varování (`getErrors()`). Zdroj (`source`) rozlišuje
`config`, `endpoint`, `texy`, `instance` a `external`. Zprávy z PHP se
do seznamu promítnou při inicializaci (varování z konfigurace) a po každém
požadavku na náhled.

Staré chyby ze seznamu samy nezmizí: úspěšný náhled, přepnutí jazyka ani
oprava příčiny je neodstraní a odznak na tlačítku chyb dál ukazuje jejich
počet. Seznam vyčistí až explicitní `clearErrors()` (přesné duplicity se
do seznamu nepřidávají, takže opakovaný stejný náhled počet nenafoukne).

Inicializační a akční chyby jsou natvrdo česky i v anglickém rozhraní:
validace konfigurace a mapy toolbaru, neznámý typ akce, chybějící definice
dialogu i selhání sestavení textu z dialogu mají české texty bez překladu,
takže se v EN UI zobrazí česky. Lokalizované jsou naproti tomu zprávy
s kódem, pro který existuje překlad `message.<KÓD>` (například chybějící
endpoint, síťová chyba nebo timeout náhledu).

Chyba z hromadné inicializace (`initAll()`) je v `getGlobalErrors()` a v poli
`element` nese textareu, které se týká — takže je dohledatelné, která z nich
selhala. `clearGlobalErrors()` je z API odstraní; hodí se při dynamickém
vytváření a rušení editorů, aby chyby nedržely reference na staré textarey.
