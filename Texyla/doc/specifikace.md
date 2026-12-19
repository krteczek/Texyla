# Texyla – specifikace nové JavaScriptové části

**Verze:** 0.2  
**Projekt:** Texyla  
**Technologie:** PHP 8.4+, Texy 4.0, JavaScript  
**Stav:** Základní směr a pravidla jsou schválené; některé technické kontrakty se dopracují před implementací.

---

## 1. Základní rozhodnutí

Nová JavaScriptová část Texyly vznikne **od čistého začátku**.

Současný `texyla.js` nebude předmětem refaktoringu ani mechanického rozdělení na moduly. Bude sloužit pouze jako historický zdroj informací a inspirace.

Zachováme užitečné znalosti, funkce a zkušenosti, nikoli nutně současnou implementaci.

Cílem je vytvořit čistou, přehlednou, izolovanou a rozšiřitelnou JavaScriptovou knihovnu.

## 2. Izolace JavaScriptu

Texyla musí mít vlastní uzavřený prostor, který nebude kolidovat s okolním JavaScriptem.

Základní pravidla:

- Jediný globální identifikátor knihovny bude `window.Texyla`.
- Žádné další globální proměnné.
- Všechny interní funkce, konstanty a moduly zůstanou v uzavřeném prostoru.
- Texyla nebude rozšiřovat cizí objekty ani prototypy.
- Nebude záviset na jQuery ani jiné externí JavaScriptové knihovně.
- Pokud `window.Texyla` již existuje, knihovna jej nesmí tiše přepsat.
- Veřejné API bude jasně definované a oddělené od interní implementace.

Izolace se týká také CSS a DOM selektorů. Vlastní CSS třídy a selektory budou používat prefix `texyla-`.

## 3. Instance editoru

Knihovna musí podporovat více editorů na jedné stránce.

Každá instance bude mít vlastní:

- konfiguraci,
- stav,
- výběr textu,
- toolbar,
- dialogy,
- náhled,
- téma.

Instance nesmí nechtěně ovlivňovat jinou instanci.

Globální objekt `Texyla` představuje knihovnu, nikoli konkrétní editor.

## 4. Konfigurace a Texy

Texy je autoritou pro informace o povolené syntaxi.

Texyla nebude sama odhadovat, co je povoleno. Dostane konfiguraci od PHP části a podle ní sestaví odpovídající uživatelské rozhraní.

Ověřený současný tok konfigurace:

1. `Texyla\Config::extract($texy)` získá konfiguraci instance Texy.
2. `Editor::getAttributes()` připraví atributy editoru.
3. Konfigurace se předá v `data-texyla-config`.
4. JavaScript ji načte a zpracuje.
5. `config.allowedSyntax` určuje dostupné syntaktické možnosti.

Nová implementace musí tento princip zachovat, případně po dohodě upravit datový kontrakt.

### Vyhodnocování syntaxe

- `syntax`: všechny uvedené syntaktické prvky musí být povolené.
- `syntaxAny`: musí být povolený alespoň jeden z uvedených prvků.
- Pokud potřebná syntaxe není povolena, příslušná akce nebude dostupná.

Automatické rozpoznávání URL a e-mailů zajišťuje Texy. **Nebudou proto existovat odpovídající tlačítka v toolbaru.**

## 5. Uživatelské rozhraní

Funkčnost editoru musí být oddělena od jeho vzhledu.

Základní prvky:

- toolbar,
- tlačítka,
- rozbalovací nabídky,
- dialogy,
- textová plocha,
- náhled,
- informační a chybová hlášení.

### Tlačítka

Tlačítko reprezentuje konkrétní akci.

Akce může například:

- obalit vybraný text syntaxí,
- vložit nový obsah,
- otevřít dialog,
- otevřít rozbalovací nabídku,
- změnit stav editoru.

### Rozbalovací nabídky

Některé související akce budou sdruženy pod společné tlačítko.

Příklady:

- různé typy seznamů,
- typy bloků,
- odkazy,
- obrázky.

Dropdown je součást uživatelského rozhraní, nikoli součást syntaxe Texy.

### Dialogy

Dialogy budou mít společný technický mechanismus.

Jednotlivé akce ale budou definovat vlastní:

- pole,
- výchozí hodnoty,
- validaci,
- způsob sestavení výsledné syntaxe.

Příklady dialogů:

- odkaz – text odkazu a URL,
- obrázek – URL, alternativní text a případné další vlastnosti,
- tabulka – řádky, sloupce a záhlaví,
- kódový blok – jazyk a obsah,
- nadpis – typ syntaxe a úroveň.

## 6. Nadpisy

Dostupnost nadpisů se odvozuje z `allowedSyntax`.

Rozlišujeme dvě samostatné syntaxe:

- `heading/surrounded`
- `heading/underlined`

Pokud je povolena pouze jedna, nabídne se pouze odpovídající způsob zápisu. Pokud nejsou povoleny žádné, ovládání nadpisů nebude dostupné.

Dostupnost syntaxe není totéž co úroveň nadpisu H1–H6.

Před implementací je nutné ověřit význam a přenos nastavení:

- `headingTop`
- `headingBalancing`
- `headingMoreMeansHigher`

## 7. Témata

Téma ovlivňuje pouze vzhled editoru. Nesmí měnit jeho funkčnost.

Plánovaná témata:

- **Classic** – výchozí téma distribuované s Texylou.
- **Light** – světlé téma s Tabler SVG ikonami (MIT), volitelné.
- **Modern** – moderní vzhled s Tabler SVG ikonami (MIT), světlý i tmavý režim, volitelné.

Motivy `classic1` a `default` byly odstraněny (`default` se přejmenoval na `light`); zůstávají `classic` (výchozí), `light` a `modern`.

Všechna témata používají společnou funkčnost, ale mohou mít vlastní podobu toolbaru, ikon, dropdownů a dialogů.

## 8. Náhled

Náhled komunikuje s PHP endpointem.

Musí správně zpracovat:

- úspěšnou odpověď,
- HTTP chybu,
- neplatný JSON,
- chybu serveru,
- neplatnou odpověď podle očekávaného kontraktu.

Komunikace a zpracování odpovědi musí být oddělené od vykreslování náhledu.

Požadavky na náhled musí být izolované v rámci konkrétní instance. Zastaralá odpověď nesmí přepsat novější výsledek a odpověď nesmí měnit DOM již ukončené instance.

### Programové změny obsahu

Texyla nebude sledovat změny hodnoty textarea prováděné okolní aplikací.

Platí:

- `editor.setValue(text)` nastaví obsah, ale samo neobnoví náhled.
- Přímá změna `textarea.value` sama neobnoví náhled.
- Okolní aplikace musí po programové změně explicitně zavolat `editor.refreshPreview()`.

Běžné psaní uživatele v editoru může nadále používat standardní automatický mechanismus aktualizace náhledu.

## 9. Veřejné API

Veřejné API bude dostupné přes `window.Texyla`.

Schválený minimalistický směr zahrnuje:

- inicializaci jednoho editoru,
- inicializaci více editorů,
- získání instance,
- získání seznamu instancí,
- ukončení jedné nebo všech instancí.

Instance nabídne základní metody pro práci s obsahem, zaměření editoru, aktualizaci náhledu, získání původní textarea a ukončení instance.

Přesný kontrakt je popsán v samostatném dokumentu `api.md`.

## 10. Životní cyklus instance

Životní cyklus musí definovat:

- synchronní inicializaci,
- chování při opakovaném volání `init()`,
- chybové stavy a úklid prostředků,
- inicializaci více editorů,
- explicitní inicializaci dynamicky přidaných editorů,
- programové změny obsahu,
- bezpečné ukončení instance,
- zachování původní textarea,
- izolaci asynchronních požadavků.

Texyla nebude automaticky sledovat změny DOM pomocí `MutationObserver`. Dynamicky přidané editory inicializuje okolní aplikace explicitním voláním veřejného API.

Podrobnosti stanovuje `lifecycle.md`.

## 11. Předběžné rozdělení odpovědností

Následující rozdělení je pracovní návrh, nikoli definitivní architektura:

- Core – veřejné API a koordinace.
- Config – načtení a kontrola konfigurace.
- Editor – práce s textovou plochou a obsahem.
- Selection – práce s výběrem textu a kurzorem.
- Toolbar – sestavení a správa toolbaru.
- Actions – jednotlivé akce a jejich provedení.
- Dialogs – společný mechanismus dialogů.
- Preview – komunikace s endpointem a vykreslení náhledu.
- Theme – načtení a aplikace tématu.

Finální rozdělení vznikne až po dokončení návrhu chování a datových rozhraní. Nejde o povinnost vytvořit každý modul jako samostatný soubor.

## 12. Zásady implementace

- Žádné zbytečné závislosti.
- Žádné skryté globální proměnné.
- Žádné rozšiřování cizích objektů nebo prototypů.
- Žádné vzájemné závislosti mezi tématem a funkčností.
- Žádné předpokládání povolené syntaxe bez kontroly konfigurace.
- Každá instance musí být samostatná.
- Moduly musí mít jasně vymezenou odpovědnost.
- Chyby musí být srozumitelně předávány.
- Veřejné API musí být stabilní a dokumentované.
- Vlastní DOM události nejsou součástí první verze.

## 13. Co zbývá dopracovat

Všechny body z dřívější verze specifikace jsou rozhodnuté:

1. Distribuční formát: jeden IIFE bundle `Texyla/Js/texyla.js`.
2. Definice tlačítek a layoutu: `Texyla/config/toolbar.json`.
3. Mapa syntaxí: `Texyla/config/valid-syntax-keys.json`.
4. Dialogy: `dialog.fields` a `insert.template`, viz `doc/cs/editor.md`.
5. Chyby a hromadná inicializace: `getErrors()` a `getGlobalErrors()`.
6. Komunikace s endpointem: `doc/cs/json-contract.md`.
7. Témata: `themes/<název>/theme.css` a atribut `data-theme`.

Zbývá jen `block-html`: tlačítko je připravené, ale `block/html` není v serverovém stropu.

## 14. Pracovní postup

1. Dokončit a ověřit mapu funkcí, syntaxí a tlačítek.
2. Navrhnout rozhraní jednotlivých částí.
3. Stanovit datové kontrakty.
4. Připravit minimální funkční základ.
5. Postupně implementovat jednotlivé části.
6. Ověřit více instancí, izolaci, konfiguraci a témata.
7. Doplnit testy a dokumentaci.

**Důležité:** Současný JavaScript je historická reference. Nová implementace se nebude muset přizpůsobovat jeho vnitřní struktuře.

**Změny v GitHubu se provádějí až po výslovném schválení.**