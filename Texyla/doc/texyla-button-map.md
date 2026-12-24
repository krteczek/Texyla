# Texyla – mapování funkcí editoru a syntaxe Texy 4

Je to pracovní technická dokumentace k mapování syntaxe Texy 4 na funkce editoru. Není to ADR – tedy záznam jednoho definitivního architektonického rozhodnutí. Je to podklad, ke kterému se budeme vracet při návrhu i implementaci.

**Stav dokumentu:** pracovní technická specifikace
**Projekt:** Texyla
**Cílová platforma:** PHP 8.4+, Texy 4
**Zdroj pravdy pro kód:** `krteczek/Texyla`, větev `develop`

> **Aktualizace po Fázi 1:** aktuální mapa tlačítek a layoutu je
> `Texyla/config/toolbar.json`. Podnabídky už nejsou pojmenovaná menu
> s vlastním triggerem, ale položky `submenu` v uspořádaném `layout`.
> Text níže je historický záznam auditu, ne popis současné implementace.

---

## 1. Účel dokumentu

Tento dokument zachycuje dosavadní poznatky a rozhodnutí týkající se mapování syntaxe Texy 4 na funkce editoru Texyla.

Jeho cílem je zabránit tomu, abychom při pokračování vývoje znovu zkoumali již ověřené věci nebo opakovali již vyřešené diskuse.

Dokument popisuje:

- vztah mezi konfigurací Texy a dostupností tlačítek;
- přenos konfigurace z PHP do JavaScriptu;
- rozdíl mezi syntaxí, akcí editoru, tlačítkem, dropdownem, dialogem a tématem;
- pravidla pro nadpisy;
- pracovní přehled dalších syntaxí a jejich závislostí;
- známé nesoulady v aktuálním kódu;
- další kroky a neověřené oblasti.

**Důležité:** Nejde o finální implementační specifikaci všech tlačítek. Pracovní mapa musí být ještě ověřena proti skutečné syntaxi Texy 4 a aktuálnímu kódu Texyly.

## 2. Základní princip

**Texy je autoritou pro to, jaká syntaxe je povolena. Texyla podle této informace zpřístupňuje odpovídající funkce editoru.**

Texyla nesmí nezávisle předpokládat, že určitá syntaxe existuje nebo je povolena.

Rozhodující je konfigurace konkrétní instance Texy, nikoli pevně zakódovaný seznam možností editoru.

Z toho vyplývá:

1. Texy poskytuje informaci o povolených syntaxích.
2. PHP část Texyly tuto informaci získá.
3. Konfigurace se předá do HTML editoru.
4. JavaScript ji načte.
5. Mapa funkcí určí, které akce jsou dostupné.
6. Editor zobrazí pouze odpovídající tlačítka a nabídky.

## 3. Ověřený tok konfigurace

V aktuálním repozitáři byl ověřen následující tok:

```text
Texy instance
    |
    v
Texyla\Config::extract($texy)
    |
    | získá $texy->allowedSyntax
    v
Texyla\Editor::getAttributes()
    |
    | vytvoří data-texyla-config
    v
HTML textarea
    |
    | data-texyla
    | data-texyla-config
    | data-endpoint
    | data-theme
    | data-assets-base
    v
JavaScript: parseConfig()
    |
    | načte textarea.dataset.texylaConfig
    | ověří config.allowedSyntax
    v
config.allowedSyntax
    |
    v
mapa akcí editoru
```

### 3.1 PHP část

`Texyla\Config::extract($texy)` získává konfiguraci z instance Texy.

Mezi předávanými údaji je:

```php
$texy->allowedSyntax
```

`Texyla\Editor::getAttributes()` následně připravuje HTML atributy editoru.

Konfigurace se předává v atributu:

```html
data-texyla-config="..."
```

### 3.2 JavaScript část

Funkce `parseConfig()` v `texyla.js` načítá JSON z:

```js
textarea.dataset.texylaConfig
```

Následně kontroluje dostupnost:

```js
config.allowedSyntax
```

Konfigurace je následně dostupná jako objekt `texyConfig` a její část `allowedSyntax` jako `allowed`.

Příklad:

```js
config.allowedSyntax['heading/surrounded']
config.allowedSyntax['heading/underlined']
```

Tím máme ověřeno, že JavaScript má k dispozici skutečnou konfiguraci Texy.

## 4. Zjištěný nesoulad v současném kódu

V repozitáři byly nalezeny dva různé mechanismy:

### Novější mapa

Soubor:

```text
Texyla/Js/config/buttons-map.js
```

Obsahuje deklarativní mapu akcí, včetně vlastností:

```js
syntax
syntaxAny
```

### Starší mechanismus

Soubor:

```text
Texyla/Js/texyla.js
```

Stále obsahuje starší struktury:

```js
BUTTONS
ORDER
```

A funkce `buildToolbar()` pracuje se starším vyhodnocováním:

```js
allowed[key]
```

### Problém

Novější mapa deklaruje závislosti na konkrétních syntaxích, ale starší mechanismus je nevyhodnocuje.

Samotná existence `buttons-map.js` neznamená, že ji editor skutečně používá.

**Je nutné sjednotit mechanismus tak, aby vykreslování toolbaru vycházelo z jedné deklarativní mapy akcí a skutečné konfigurace Texy.**

Před implementací je nutné znovu ověřit aktuální načítání JavaScriptových souborů v `public/texyla/index.php`.

## 5. Pravidla vyhodnocování syntaxe

Mapa akcí potřebuje umět vyhodnotit dva základní typy závislostí.

### 5.1 `syntax`

Akce vyžaduje všechny uvedené syntaxe.

Například:

```js
{
    syntax: [
        'blocks',
        'block/code'
    ]
}
```

Akce je dostupná pouze tehdy, když jsou povoleny obě syntaxe.

Logika:

```js
const available = required.every(
    key => allowed[key] === true
);
```

### 5.2 `syntaxAny`

Akce vyžaduje alespoň jednu z uvedených syntaxí.

Například:

```js
{
    syntaxAny: [
        'heading/surrounded',
        'heading/underlined'
    ]
}
```

Logika:

```js
const available = alternatives.some(
    key => allowed[key] === true
);
```

### 5.3 Kombinace

Pokud akce obsahuje současně `syntax` a `syntaxAny`, musí platit obě podmínky:

- všechny povinné syntaxe jsou povoleny;
- alespoň jedna z alternativních syntaxí je povolena.

Tato pravidla jsou návrhem jednotného mechanismu pro mapu akcí.

## 6. Nadpisy – ověřená pravidla

Nadpisy jsou důležitým příkladem toho, proč musí Texyla vycházet z konfigurace Texy.

Texy 4 rozlišuje dvě samostatné syntaxe:

| Syntaxe | Význam |
|---|---|
| `heading/surrounded` | Nadpis ohraničený znaky |
| `heading/underlined` | Nadpis tvořený textem a podtržením |

Nejde o dvě úrovně nadpisů, ale o dva různé způsoby zápisu.

### 6.1 Dostupnost tlačítek

Rozhoduje výhradně konfigurace `allowedSyntax`.

| `heading/surrounded` | `heading/underlined` | Výsledek |
|---|---|---|
| true | true | Dostupné obě akce |
| true | false | Dostupná pouze surrounded |
| false | true | Dostupná pouze underlined |
| false | false | Žádná akce nadpisu |

Příklad:

```js
const surrounded =
    allowed['heading/surrounded'] === true;

const underlined =
    allowed['heading/underlined'] === true;
```

### 6.2 Dostupnost syntaxe není úroveň nadpisu

Je nutné oddělit dvě otázky:

1. Smí editor používat daný způsob zápisu nadpisu?
2. Jaká výsledná úroveň nadpisu se vytvoří?

První otázku řeší `allowedSyntax`.

Druhá otázka souvisí s nastavením nadpisového modulu Texy.

V dosavadním auditu bylo zjištěno, že `Config::extract()` předává `headingTop`, ale nebylo potvrzeno předávání těchto hodnot:

- `headingBalancing`
- `headingMoreMeansHigher`

Je nutné ověřit jejich přesný význam v Texy 4 a rozhodnout, zda a jak mají být předávány do JavaScriptu.

**Nesmíme automaticky předpokládat, že tlačítko H1 až H6 může vždy vytvořit přesně odpovídající HTML úroveň.**

## 7. Přehled syntaxí Texy 4

Následující přehled vychází z dokumentace Texy 4 a z dosavadního ověřování. Je to katalog syntaxí, nikoli hotová mapa tlačítek.

### 7.1 Inline formátování

| Syntax ID | Výchozí stav | Zápis |
|---|---:|---|
| `phrase/strong` | zapnuto | `**tučně**` |
| `phrase/em` | zapnuto | `//kurzíva//` |
| `phrase/em-alt` | zapnuto | `*kurzíva*` |
| `phrase/strong+em` | zapnuto | `***tučně a kurzívou***` |
| `phrase/code` | zapnuto | `` `kód` `` |
| `phrase/sup-alt` | zapnuto | `x^2` |
| `phrase/sub-alt` | zapnuto | `O_2` |
| `phrase/sup` | vypnuto | `^^horní index^^` |
| `phrase/sub` | vypnuto | `__dolní index__` |
| `phrase/ins` | vypnuto | `++vložený text++` |
| `phrase/del` | vypnuto | `--odstraněný text--` |
| `phrase/quote` | zapnuto | `>>citace<<` |
| `phrase/span` | zapnuto | `"text .{color:blue}"` |
| `phrase/span-alt` | zapnuto | `~text .{color:blue}~` |
| `phrase/acronym` | zapnuto | `"et al."((and others))` |
| `phrase/acronym-alt` | zapnuto | `NBA((National Basketball Association))` |
| `phrase/notexy` | zapnuto | `''doslovný text''` |
| `phrase/link` | zapnuto | `"text":https://example.com` |
| `phrase/quicklink` | zapnuto | `word:[url]` |
| `phrase/wikilink` | zapnuto | `[text | url]` |
| `phrase/markdown` | zapnuto | `[text](url)` |

### 7.2 Bloková syntaxe

| Syntax ID | Výchozí stav | Význam |
|---|---:|---|
| `blocks` | zapnuto | Základní bloková syntaxe |
| `block/default` | zapnuto | Výchozí blok |
| `block/pre` | zapnuto | Předformátovaný text |
| `block/code` | zapnuto | Kódový blok |
| `block/html` | zapnuto | HTML blok |
| `block/text` | zapnuto | Textový blok |
| `block/texysource` | vypnuto | Zdrojový zápis Texy |
| `block/comment` | zapnuto | Komentář |
| `block/div` | zapnuto | Obecný div |
| `fenced-code` | zapnuto | Markdown blok kódu |

Příklad kódového bloku:

```text
/--code php
echo 'Hello world';
\--
```

Před implementací je třeba ověřit přesný výstup a podporované parametry podle používané verze Texy.

### 7.3 Nadpisy, seznamy a další bloky

| Syntax ID | Výchozí stav | Význam |
|---|---:|---|
| `heading/underlined` | zapnuto | Podtržené nadpisy |
| `heading/surrounded` | zapnuto | Ohraničené nadpisy |
| `horizline` | zapnuto | Vodorovná čára |
| `blockquote` | zapnuto | Citace |
| `list` | zapnuto | Seznam |
| `list/decimal` | zapnuto | Číselný seznam |
| `list/roman` | zapnuto | Římské číslování |
| `list/alpha` | zapnuto | Písmenné číslování |
| `list/definition` | zapnuto | Definiční seznam |
| `table` | zapnuto | Tabulka |
| `figure` | zapnuto | Obrázek s popiskem |
| `image` | zapnuto | Obrázek |
| `image/definition` | zapnuto | Definice obrázku |
| `link/definition` | zapnuto | Definice odkazu |
| `link/reference` | vypnuto | Odkaz na referenci |

Výchozí stav neznamená, že je syntaxe povolena v konkrétní instanci Texy. O tom vždy rozhoduje skutečná konfigurace.

## 8. Automatické URL a e-mailové odkazy

Texy umí automaticky rozpoznávat URL a e-mailové adresy.

Relevantní syntaxe:

- `link/url`
- `link/email`

Tyto funkce ale **nebudou tlačítky ani položkami dropdownu**.

Důvod: jde o automatické chování parseru, nikoli o akci, kterou uživatel musí vyvolat.

Texy si rozpoznávání řeší sama podle své konfigurace.

## 9. Akce editoru versus syntaxe Texy

Je nutné rozlišovat několik pojmů.

### Syntaxe

Pravidlo, podle kterého Texy zpracovává vstupní text.

Příklad:

```text
**tučný text**
```

### Akce

Operace, kterou může uživatel v editoru vyvolat.

Příklad: vložit tučné formátování do vybraného textu.

### Tlačítko

Vizuální ovládací prvek, kterým uživatel vyvolá akci.

### Dropdown

Rozbalovací nabídka, která sdružuje několik souvisejících akcí.

Příklady:

- seznamy;
- bloky;
- odkazy;
- obrázky.

### Dialog

Vyskakovací okno, které získá od uživatele potřebné údaje.

Příklad: vytvoření odkazu pomocí textu odkazu a URL.

### Téma

Vzhled editoru, tlačítek, dropdownů a dialogů.

Téma nesmí měnit funkčnost ani syntaktické chování akcí.

## 10. Dialogy – pracovní návrh

Dialogy budou používat společný mechanismus, ale každá akce bude mít vlastní definici polí a validace.

Dosavadní pracovní seznam:

| Akce | Pole |
|---|---|
| Odkaz | Text odkazu, URL |
| Definice odkazu | Název reference, URL |
| Obrázek | URL/cesta, alternativní text, případně rozměry a zarovnání |
| Obrázek s popiskem | Obrázek, alternativní text, popisek |
| Definice obrázku | Název, URL, případné rozměry a další parametry |
| Nadpis | Text, způsob zápisu, případně úroveň podle možností Texy |
| Zkratka | Text zkratky, vysvětlení |
| Span | Text a podporované modifikátory |
| Definiční seznam | Termín a popis |
| Kódový blok | Jazyk, obsah kódu |
| Div blok | Obsah a případné modifikátory |
| Tabulka | Počet řádků, sloupců, záhlaví |

Tento seznam je pracovní. Přesné syntaktické šablony a validace musí být ověřeny.

### 10.1 Odkazy

Dialog odkazu má dvě základní pole:

- Text odkazu
- URL

Očekávaný výstup:

```text
"text":https://example.com
```

### 10.2 Obrázky

Texy podporuje více parametrů obrázku, například alternativní text, rozměry, zarovnání a odkazování.

Příklad:

```text
[* photo.jpg .(Alternativní text) *]
```

Příklad obrázku s popiskem:

```text
[* photo.jpg *] *** Popisek obrázku
```

Přesné varianty musí být ověřeny proti dokumentaci používané verze Texy.

## 11. Historická inspirace – původní Texyla

Původní projekt:

`janmarek/Texyla`

Byl použit jako historický zdroj pro ověření původních tlačítek a jejich záměru.

Původní Texyla oddělovala funkce, ikony a lokalizované názvy. Při dalším návrhu je důležité zachovat tento princip.

Historické mapování:

| Funkce | Původní zápis |
|---|---|
| Tučně | `**text**` |
| Kurzíva | `*text*` |
| Přeškrtnutí | `--text--` |
| Dolní index | `__text__` |
| Horní index | `^^text^^` |
| Doslovný text | `''text''` |
| Řádkový kód | `` `text` `` |
| Odkaz | `"text":url` |
| Zkratka | `slovo((vysvětlení))` |
| Citace | `> text` |
| Nečíslovaný seznam | `- položka` |
| Číslovaný seznam | `1) položka` |

Toto mapování je historická reference, nikoli automaticky platná specifikace Texy 4.

Při auditu tlačítek je nutné porovnávat vždy tři věci:

1. Ikonu.
2. Popis funkce.
3. Skutečně vloženou syntaxi.

Nesmíme předpokládat, že původní ikona nebo její název odpovídají současné funkci.

## 12. Témata editoru

Témata jsou prezentační vrstva.

Funkčnost editoru, akce, toolbar, dialogy a syntaktické chování jsou společné.

### Classic

- Výchozí distribuované téma.
- Tradiční vzhled.
- Toolbar tlačítka 24 × 24 px.
- Ikony 16 × 16 px.
- Výška toolbaru 24 px.
- Oddělovače 5 × 24 px.
- Logo Texyla 60 × 24 px.

### Light

Světlé téma (přejmenované bývalé `default`) s Tabler SVG ikonami (MIT)
a vlajkami; tlačítka bez ikony kreslí glyph.

### Modern

Moderní vzhled s Tabler SVG ikonami (MIT) a vlajkami, světlý i tmavý
režim; v tmavém režimu se ikony invertují. Tlačítka bez ikony kreslí glyph.

### classic1

Odstraněn; zůstávají motivy `classic` (výchozí), `light` a `modern`.

### Společné prvky

Logo Texyla a jeho About dialog mají být dostupné ve všech tématech.

Téma určuje jejich vzhled, nikoli funkčnost.

## 13. Zdroje a ověřené podklady

Při dosavadním ověřování byly použity:

- Texy 4 syntaxe:
  https://github.com/dg/texy/blob/master/docs/syntax.md
- Texy 4 implementace syntaxe:
  https://github.com/dg/texy/blob/master/src/Syntax.php
- Texy 4 konfigurace:
  https://github.com/dg/texy/blob/master/docs/configuration.md
- Texy 4 upgrade dokumentace:
  https://github.com/dg/texy/blob/master/docs/upgrading.md
- Původní Texyla:
  https://github.com/janmarek/Texyla
- Aktuální Texyla:
  https://github.com/krteczek/Texyla

Repozitář Texyla používá závislost:

```json
"texy/texy": "^4.0"
```

Protože v repozitáři nebyl nalezen `composer.lock`, nelze z toho samotného určit přesnou nainstalovanou verzi Texy.

Před finální implementací je nutné ověřit syntaxi proti skutečně používané verzi.

## 14. Co je ověřeno a co ještě ne

### Ověřeno

- Konfigurace Texy se získává přes `Config::extract()`.
- `allowedSyntax` se předává do JSON konfigurace editoru.
- JavaScript konfiguraci načítá přes `parseConfig()`.
- JavaScript má přístup k `config.allowedSyntax`.
- Texy rozlišuje `heading/surrounded` a `heading/underlined`.
- Současný kód obsahuje nesoulad mezi novou mapou a starým mechanismem vykreslování toolbaru.
- Automatické URL a e-mailové odkazy nemají být tlačítky.
- Témata mají měnit vzhled, nikoli funkčnost.

### K ověření

- Přesné nastavení nadpisů a přenos `headingTop`, `headingBalancing`, `headingMoreMeansHigher`.
- Úplné syntaktické závislosti jednotlivých akcí.
- Přesné šablony pro všechny dialogy.
- Chování modifikátorů při vkládání.
- Přesné mapování ikon na akce.
- Aktuální načítání všech souborů mapy v `public/texyla/index.php`.
- Přesná verze Texy instalovaná v prostředí.

### Zatím nerozhodnuto

- Finální struktura kompletní mapy tlačítek.
- Finální rozdělení akcí do dropdownů.
- Finální seznam a vzhled dialogů.
- Finální sada ikon.

## 15. Doporučený další postup

1. Znovu načíst aktuální `main` repozitáře Texyla.
2. Ověřit aktuální `buttons-map.js`, `texyla.js` a načítání skriptů v demo.
3. Dokončit úplnou mapu akcí a jejich syntaktických závislostí.
4. U každé akce ověřit syntaxi Texy 4.
5. U každé akce určit, zda jde o přímé vložení, obalení textu, dialog, dropdown nebo jinou operaci.
6. Zkontrolovat ikonu, popis a výsledný vložený kód.
7. Teprve po schválení mapy sjednotit implementaci JavaScriptu.

## 16. Pravidlo práce s repozitářem

Tento dokument je pracovní specifikace.

Žádné změny v GitHubu, commity ani úpravy zdrojových souborů se neprovádějí bez výslovného souhlasu vlastníka projektu.

Při každém novém auditu je nutné vycházet z aktuální větve `main`, nikoli ze starších výpisů nebo z paměti.

---

**Závěrečný princip:** Texy určuje, co lze použít. Texyla určuje, jak pohodlně to uživatel použije. Téma určuje, jak to bude vypadat.


