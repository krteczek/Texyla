# Texyla – specifikace veřejného API

**Verze:** 1.1  
**Projekt:** Texyla  
**Stav:** Schválený minimalistický směr; otevřené zůstávají pouze výslovně uvedené detaily kontraktů.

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

Schválené veřejné rozhraní:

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

Synchronně inicializuje jeden editor nad existující HTML textarea.

Parametry:

- `textarea` – DOM element textarea.
- `options` – nepovinné možnosti inicializace.

Výsledek:

- vrátí objekt instance editoru,
- při opakovaném zavolání nad již inicializovanou textarea vrátí existující instanci,
- nevytvoří druhou instanci nad stejným elementem.

Po úspěšném návratu je editor připravený k použití.

Při chybě inicializace metoda vyvolá výjimku (`throw`). Před jejím vyvoláním musí Texyla uklidit prostředky vytvořené během neúspěšné inicializace.

### `initAll(root, options)`

Vyhledá a inicializuje všechny odpovídající editory v určeném kontejneru.

Parametry:

- `root` – kořenový DOM element, ve kterém se mají editory hledat; pokud není zadán, použije se výchozí dokument.
- `options` – nepovinné společné možnosti inicializace.

Požadavky:

- nesmí vytvářet duplicitní instance,
- musí umožnit inicializaci editorů v konkrétní části stránky,
- chyba jedné textarea nesmí zastavit inicializaci dalších,
- úspěšně vytvořené instance musí zůstat funkční,
- chyby nesmějí být tiše ignorovány.

Přesný návratový formát a způsob předávání chyb budou stanoveny samostatným kontraktem. Musí být možné zjistit, která textarea selhala a proč.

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
- obnovit původní stav textarea při zachování jejího aktuálního obsahu.

Po ukončení musí být možné stejnou textarea znovu inicializovat.

Pokud instance neexistuje nebo již byla ukončena, operace musí bezpečně skončit bez vedlejších účinků.

### `destroyAll()`

Pokusí se ukončit všechny aktivní instance knihovny Texyla.

Provede stejné uvolnění prostředků jako `destroy()` pro každou instanci.

Chyba při ukončení jedné instance nesmí zabránit pokusu o ukončení ostatních.

## 4. Rozhraní instance editoru

Každá inicializovaná textarea získá vlastní objekt instance.

Schválené veřejné rozhraní:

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

Nastaví nový textový obsah editoru a promítne jej do textové plochy.

Metoda sama nevyžádá aktualizaci náhledu.

Pokud okolní aplikace potřebuje po programové změně obsahu obnovit náhled, musí následně explicitně zavolat `refreshPreview()`.

### `focus()`

Zaměří textovou plochu editoru.

### `refreshPreview()`

Vyžádá aktualizaci náhledu aktuálního obsahu editoru.

Metoda musí respektovat aktuální konfiguraci a endpoint dané instance.

### `getElement()`

Vrátí původní HTML element textarea, nad kterým byla instance vytvořena.

### `destroy()`

Ukončí konkrétní instanci.

Funkčně odpovídá globální metodě `Texyla.destroy()` pro danou instanci.

Opakované volání musí být bezpečné a idempotentní.

## 5. Programové změny obsahu a náhled

Texyla nebude automaticky sledovat programové změny hodnoty textarea prováděné okolní aplikací.

Platí jednotné pravidlo:

- `editor.setValue(text)` pouze nastaví obsah.
- Přímé `textarea.value = text` pouze změní hodnotu textarea.
- Ani jedna z těchto operací sama neobnoví náhled.
- Okolní aplikace musí obnovu vyžádat explicitně.

Příklad:

```javascript
editor.setValue('Nový obsah');
editor.refreshPreview();
```

Nebo:

```javascript
textarea.value = 'Nový obsah';
editor.refreshPreview();
```

Běžné psaní uživatele uvnitř editoru může nadále používat standardní automatický mechanismus aktualizace náhledu.

## 6. Oddělení knihovny a instance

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
- manipulaci s toolbarem,
- přímé ovládání interních modulů,
- změnu interní konfigurace,
- přístup k interním DOM elementům editoru.

Tyto funkce zůstávají interní součástí knihovny.

V první verzi nebude knihovna poskytovat ani vlastní veřejné DOM události. Okolní aplikace může používat své vlastní události a standardní DOM mechanismy.

Pokud se v budoucnu objeví skutečná potřeba rozšířit veřejné API, bude to samostatné rozhodnutí.

## 9. Zásady kompatibility

Veřejné API je smlouvou mezi Texylou a okolním prostředím.

Změny interní implementace nesmí vyžadovat změny v kódu, který používá veřejné API.

Změny veřejného API musí být vědomé, zdokumentované a odpovídat verzování knihovny.

## 10. Rozhodnuto a k dopracování

### Rozhodnuto

- Jediný globální identifikátor `window.Texyla`.
- Minimalistické veřejné API.
- Oddělení knihovny a jednotlivých instancí.
- Podpora více editorů na jedné stránce.
- Synchronní `init()`.
- Opakované `init()` vrací existující instanci.
- `init()` při chybě vyvolá výjimku a uklidí vytvořené prostředky.
- `initAll()` pokračuje i po chybě jedné instance.
- `destroy()` je idempotentní.
- `setValue()` samo neobnovuje náhled.
- Programová změna `textarea.value` sama neobnovuje náhled.
- Aktualizace náhledu po programové změně je explicitní.
- Žádné veřejné vlastní DOM události v první verzi.
- Žádné veřejné ovládání jednotlivých tlačítek a dialogů.
- Žádné zpřístupnění interních modulů.

### K dopracování

- Přesný návratový kontrakt a chybové stavy `initAll()`.
- Přesný obsah `options`.
- Přesné chování při neplatném vstupu.
- Postup při opakovaném `init()` po neúspěšné inicializaci.

## 11. Závěrečné pravidlo

Veřejné API má zůstat co nejmenší.

Interní implementace se může vyvíjet a měnit, aniž by tím byla narušena komunikace s okolním JavaScriptem.

**Texyla má být snadno použitelná zvenčí, ale její vnitřní fungování má zůstat její vlastní věcí.**