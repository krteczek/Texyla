# Texyla – specifikace veřejného API

**Verze:** 1.0 – návrh veřejného API  
**Projekt:** Texyla  
**Stav:** Schválený minimalistický směr, detaily kontraktů k dopracování

---

## 1. Účel veřejného API

Veřejné API představuje jediný oficiální způsob, kterým může okolní JavaScript komunikovat s knihovnou Texyla a jejími instancemi editoru.

API musí být:

- malé a přehledné,
- stabilní,
- nezávislé na interní implementaci,
- použitelné v běžných webových stránkách i dalších integracích,
- připravené na více editorů na jedné stránce.

Veřejné API nesmí odhalovat interní moduly, pomocné funkce ani implementační detaily.

## 2. Globální objekt

Jediným globálním identifikátorem knihovny bude:

`window.Texyla`

Žádné další globální objekty nebo proměnné Texyla nebudou vytvářeny.

Globální objekt představuje knihovnu jako celek, nikoli konkrétní instanci editoru.

Pokud `window.Texyla` již existuje, nová knihovna jej nesmí přepsat ani s ním automaticky slučovat vlastní obsah. Musí bezpečně odmítnout inicializaci a oznámit konflikt.

## 3. Rozhraní globálního objektu

Navržené veřejné rozhraní:

```javascript
window.Texyla = {
    version,

    init(textarea, options),
    initAll(root, options),

    getInstance(textarea),
    getInstances(),

    destroy(textarea),
    destroyAll()
};
```

### `version`

Vrací verzi knihovny Texyla.

### `init(textarea, options)`

Inicializuje jeden editor nad existující HTML textarea.

Parametry:

- `textarea` – DOM element textarea.
- `options` – nepovinné možnosti inicializace.

Výsledek:

- vrátí objekt instance editoru,
- při opakovaném zavolání nad již inicializovanou textarea vrátí existující instanci,
- nevytvoří druhou instanci nad stejným elementem.

Neplatný vstup musí být bezpečně odmítnut.

### `initAll(root, options)`

Vyhledá a inicializuje všechny odpovídající editory v určeném kontejneru.

Parametry:

- `root` – kořenový DOM element, ve kterém se mají editory hledat; pokud není zadán, použije se výchozí dokument.
- `options` – nepovinné společné možnosti inicializace.

Výsledek:

- vrátí seznam inicializovaných nebo již existujících instancí,
- nesmí vytvářet duplicitní instance,
- musí umožnit inicializaci editorů v konkrétní části stránky.

### `getInstance(textarea)`

Vrátí existující instanci editoru navázanou na danou textarea.

Pokud instance neexistuje, vrátí `null`.

### `getInstances()`

Vrátí seznam všech aktivních instancí knihovny Texyla.

Vrácený seznam nesmí umožňovat přímou změnu interní evidence instancí.

### `destroy(textarea)`

Ukončí instanci editoru navázanou na danou textarea.

Při ukončení musí:

- odstranit vlastní DOM prvky editoru,
- odebrat vlastní posluchače událostí,
- ukončit vlastní procesy a požadavky, pokud je to možné,
- uvolnit prostředky instance,
- zachovat původní textarea a její obsah.

Po ukončení musí být možné stejnou textarea znovu inicializovat.

Pokud instance neexistuje, operace musí bezpečně skončit bez vedlejších účinků.

### `destroyAll()`

Ukončí všechny aktivní instance knihovny Texyla.

Provede stejné uvolnění prostředků jako `destroy()` pro každou instanci.

## 4. Rozhraní instance editoru

Každá inicializovaná textarea získá vlastní objekt instance.

Navržené veřejné rozhraní:

```javascript
editor.getValue()
editor.setValue(text)

editor.focus()
editor.refreshPreview()

editor.getElement()

editor.destroy()
```

### `getValue()`

Vrátí aktuální textový obsah editoru.

### `setValue(text)`

Nastaví nový textový obsah editoru.

Změna musí být správně promítnuta do textové plochy. Chování vůči události `input` a automatickému obnovení náhledu bude upřesněno v implementačním kontraktu.

### `focus()`

Zaměří textovou plochu editoru.

### `refreshPreview()`

Vyžádá aktualizaci náhledu obsahu.

Metoda musí respektovat aktuální konfiguraci a endpoint dané instance.

### `getElement()`

Vrátí původní HTML element textarea, nad kterým byla instance vytvořena.

### `destroy()`

Ukončí konkrétní instanci.

Funkčně odpovídá globální metodě `Texyla.destroy()` pro danou instanci.

## 5. Oddělení knihovny a instance

Je nutné důsledně rozlišovat:

**Knihovna `Texyla`:**

- spravuje inicializaci,
- eviduje aktivní instance,
- poskytuje veřejné API,
- zajišťuje společné prostředky knihovny.

**Instance `editor`:**

- spravuje vlastní obsah,
- vlastní konfiguraci,
- vlastní výběr textu,
- vlastní toolbar,
- vlastní dialogy,
- vlastní náhled,
- vlastní stav a téma.

Jedna instance nesmí měnit stav jiné instance.

## 6. Události

Pro komunikaci s okolním prostředím se použijí standardní DOM události.

Vlastní události budou mít prefix `texyla-`.

Předběžně se počítá s událostmi:

- `texyla-ready`
- `texyla-destroy`
- `texyla-change`
- `texyla-preview-start`
- `texyla-preview-success`
- `texyla-preview-error`

Události budou navázány na příslušnou textarea, aby bylo jednoznačné, které instance se týkají.

Konkrétní obsah `event.detail`, okamžik vyvolání a přesný seznam událostí budou popsány v samostatné specifikaci událostí.

## 7. Možnosti inicializace (`options`)

Parametr `options` je nepovinný.

Jeho přesný obsah zatím není stanoven.

Musí však platit:

- nesmí umožnit obejít bezpečnostní pravidla Texy,
- nesmí nahrazovat konfiguraci syntaxe získanou z PHP části,
- nesmí umožnit přímý zásah do interního stavu knihovny,
- musí být definován samostatně a dokumentován.

Před implementací bude nutné určit, které možnosti skutečně patří do veřejného API a které mají být výhradně součástí serverové konfigurace.

## 8. Co veřejné API záměrně neobsahuje

Minimalistické API nebude poskytovat veřejné metody pro:

- vkládání jednotlivých druhů syntaxe,
- obalování vybraného textu,
- přímé spouštění tlačítek,
- otevírání interních dialogů,
- manipulaci s toolbaru,
- přímé ovládání interních modulů,
- změnu interní konfigurace,
- přístup k interním DOM elementům editoru.

Tyto funkce zůstávají interní součástí knihovny.

Pokud se v budoucnu objeví skutečná potřeba rozšířit veřejné API, bude to samostatné rozhodnutí. Není cílem předem zveřejnit každou interní funkci.

## 9. Zásady kompatibility

Veřejné API je smlouvou mezi Texylou a okolním prostředím.

Změny interní implementace nesmí vyžadovat změny v kódu, který používá veřejné API.

Změny veřejného API musí být vědomé, zdokumentované a odpovídat verzování knihovny.

## 10. Co je rozhodnuto a co zbývá dopracovat

### Rozhodnuto

- Jediný globální identifikátor `window.Texyla`.
- Minimalistické veřejné API.
- Oddělení knihovny a jednotlivých instancí.
- Podpora více editorů na jedné stránce.
- Veřejné metody pro inicializaci, získání instance a ukončení.
- Základní metody instance pro práci s obsahem a náhledem.
- Žádné veřejné ovládání jednotlivých tlačítek a dialogů.
- Žádné zpřístupnění interních modulů.

### K dopracování

- Přesný návratový kontrakt a chybové stavy metod.
- Přesný obsah `options`.
- Chování při dynamickém přidávání editorů.
- Přesná definice životního cyklu instance.
- Obsah a okamžiky vyvolání událostí.
- Chování při chybě inicializace.
- Přesný kontrakt při opakovaném `destroy()`.

## 11. Závěrečné pravidlo

Veřejné API má zůstat co nejmenší.

Interní implementace se může vyvíjet a měnit, aniž by tím byla narušena komunikace s okolním JavaScriptem.

**Texyla má být snadno použitelná zvenčí, ale její vnitřní fungování má zůstat její vlastní věcí.**