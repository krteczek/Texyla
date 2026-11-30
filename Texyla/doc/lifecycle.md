# Texyla – specifikace životního cyklu editoru

**Verze:** 0.1 – pracovní návrh  
**Projekt:** Texyla  
**Stav:** Návrh k projednání a schválení

---

## 1. Účel

Tento dokument definuje životní cyklus jedné instance editoru Texyla.

Cílem je stanovit:

- jak instance vzniká,
- jak probíhá její inicializace,
- kdy je připravena k použití,
- jak funguje během používání,
- jak se ukončuje,
- jak se uvolňují její prostředky,
- zda a za jakých podmínek ji lze znovu inicializovat.

Životní cyklus musí být navržen tak, aby podporoval více nezávislých editorů na jedné stránce.

## 2. Základní pravidla

1. Každá textarea může mít nejvýše jednu aktivní instanci Texyly.
2. Každá instance má vlastní stav a konfiguraci.
3. Instance nesmí ovlivňovat jiné instance.
4. Inicializace musí být bezpečná a nesmí vytvářet duplicitní DOM prvky ani posluchače událostí.
5. Ukončení musí uvolnit prostředky vytvořené danou instancí.
6. Po ukončení musí být možné stejnou textarea znovu inicializovat.
7. Chyba jedné instance nesmí automaticky ukončit ostatní instance.
8. Interní stav životního cyklu nebude součástí veřejného API.

## 3. Stavy instance

Navržené interní stavy:

| Stav | Význam |
|---|---|
| `created` | Instance byla vytvořena, inicializace ještě nezačala. |
| `initializing` | Probíhá kontrola vstupů, konfigurace a příprava editoru. |
| `ready` | Editor je kompletně připravený k použití. |
| `destroying` | Probíhá ukončování instance a uvolňování prostředků. |
| `destroyed` | Instance byla ukončena. |
| `failed` | Inicializace nebo nezbytná část přípravy selhala. |

Stavy jsou interní. Okolní aplikace je nebude přímo měnit.

## 4. Vytvoření instance

Životní cyklus začíná voláním:

```javascript
const editor = Texyla.init(textarea, options);
```

Při vytvoření musí knihovna:

1. ověřit, že vstup je platný DOM element textarea,
2. zjistit, zda již nad textarea existuje instance,
3. pokud existuje, vrátit existující instanci,
4. pokud neexistuje, vytvořit novou instanci,
5. přiřadit jí vlastní interní identifikaci,
6. připravit její vlastní stav.

Vytvoření instance ještě automaticky neznamená, že je editor připravený k použití.

## 5. Inicializace

Inicializace probíhá v několika logických krocích.

### 5.1 Kontrola vstupu

- Ověření elementu textarea.
- Kontrola, zda není element již obsazen jinou instancí.
- Kontrola potřebných atributů.
- Kontrola dostupnosti potřebné konfigurace.

### 5.2 Načtení konfigurace

- Načtení konfigurace předané PHP částí.
- Kontrola její struktury.
- Získání seznamu povolených syntaxí.
- Kontrola potřebných údajů pro endpoint a téma.

Texyla nesmí nahrazovat chybějící konfiguraci svévolně odhadnutými hodnotami, pokud jsou dané údaje nezbytné pro správnou funkčnost.

### 5.3 Příprava instance

- Vytvoření interního stavu.
- Příprava editoru a jeho DOM struktury.
- Vytvoření toolbaru podle povolené syntaxe.
- Příprava dialogů.
- Aplikace zvoleného tématu.
- Příprava náhledu.
- Registrace vlastních posluchačů událostí.

### 5.4 Dokončení inicializace

Po úspěšném dokončení všech povinných kroků přejde instance do stavu `ready`.

Teprve potom se považuje za plně použitelnou.

Vyvolá se událost:

`texyla-ready`

Událost musí být navázána na příslušnou textarea.

## 6. Používání editoru

Ve stavu `ready` může uživatel editor běžně používat.

Instance spravuje:

- textový obsah,
- kurzor a výběr textu,
- toolbar,
- akce a dialogy,
- náhled,
- vlastní události,
- vlastní konfiguraci.

Veškeré operace se vztahují pouze k dané instanci.

Změna obsahu jedné instance nesmí ovlivnit obsah nebo stav jiné instance.

## 7. Asynchronní operace

Náhled a další případné požadavky na server mohou probíhat asynchronně.

Musí platit:

- odpověď patří vždy konkrétní instanci a konkrétnímu požadavku,
- zastaralá odpověď nesmí přepsat novější náhled,
- odpověď nesmí po ukončení instance měnit její DOM,
- při ukončení instance se musí podle možností zrušit probíhající požadavky,
- případné chyby se předávají pouze příslušné instanci.

Doporučuje se používat mechanismus umožňující zrušení požadavků, například `AbortController`.

## 8. Ukončení instance

Ukončení lze vyvolat:

```javascript
editor.destroy();
```

nebo:

```javascript
Texyla.destroy(textarea);
```

Při ukončení musí instance:

1. přejít do stavu `destroying`,
2. zabránit zahájení dalších interních operací,
3. ukončit nebo zrušit probíhající asynchronní operace,
4. odebrat vlastní posluchače událostí,
5. odstranit vlastní DOM prvky,
6. uvolnit vlastní prostředky,
7. odstranit se z evidence aktivních instancí,
8. přejít do stavu `destroyed`.

Vyvolá se událost:

`texyla-destroy`

Ukončení jedné instance nesmí zasáhnout ostatní editory.

## 9. Zachování původní textarea

Při ukončení musí zůstat zachována původní textarea.

Zásady:

- textarea se nemaže,
- její aktuální textový obsah se zachová,
- její původní identita v DOM se zachová,
- nesmí zůstat nefunkční části toolbaru nebo dialogů,
- nesmí zůstat aktivní posluchače událostí vytvořené ukončenou instancí.

Po ukončení musí být možné textarea znovu použít.

## 10. Opakovaná inicializace

Opakované zavolání:

```javascript
Texyla.init(textarea);
```

nad již inicializovanou textarea nesmí vytvořit druhou instanci.

Doporučené chování:

- vrátit existující instanci,
- nepřidávat další DOM prvky,
- neregistrovat duplicitní posluchače událostí,
- neměnit automaticky konfiguraci existující instance.

Pokud chce okolní aplikace změnit konfiguraci, musí být pro takový případ definován samostatný postup. Nesmí se spoléhat na opakované volání `init()`.

Po `destroy()` lze stejnou textarea znovu inicializovat jako novou instanci.

## 11. Chyba inicializace

Pokud inicializace selže, instance nesmí zůstat v napůl funkčním stavu.

Požadované chování:

- zastavit další inicializační kroky,
- odstranit již vytvořené DOM prvky,
- odebrat již registrované posluchače,
- zrušit zahájené asynchronní operace,
- uvolnit prostředky,
- uvést instanci do stavu `failed`,
- předat srozumitelnou informaci o chybě.

Chyba jedné instance nesmí zabránit inicializaci ostatních editorů.

Přesný způsob oznamování chyby a možnost opakování inicializace budou stanoveny v kontraktu chyb.

## 12. Více editorů na jedné stránce

Každá instance má vlastní životní cyklus.

Například:

- editor A může být ve stavu `ready`,
- editor B se může právě inicializovat,
- editor C může být ukončován.

Tyto operace musí probíhat nezávisle.

`Texyla.destroyAll()` ukončí všechny aktivní instance, ale chyba při ukončení jedné nesmí zabránit pokusu o ukončení ostatních.

## 13. Dynamicky přidávané editory

Texyla musí umožnit inicializaci editorů, které byly přidány do DOM až po načtení stránky.

Okolní aplikace může po vytvoření nové textarea zavolat:

```javascript
Texyla.init(textarea);
```

Automatické sledování změn DOM pomocí `MutationObserver` zatím není rozhodnuto.

Není požadováno, aby knihovna bez výslovného nastavení automaticky sledovala všechny změny stránky.

## 14. Závazné zásady

- Jedna textarea = nejvýše jedna aktivní instance.
- Každá instance má vlastní stav.
- Inicializace musí být bezpečná a opakovatelná.
- Chyba jedné instance nesmí poškodit ostatní.
- Ukončení musí uvolnit prostředky.
- Původní textarea a její obsah musí zůstat zachovány.
- Po ukončení musí být možná nová inicializace.
- Pozdní asynchronní odpovědi nesmí zasahovat do ukončené instance.

## 15. Otevřené otázky

Před implementací je nutné rozhodnout:

1. Má být `init()` synchronní, nebo asynchronní?
2. Jak se bude veřejnému API oznamovat chyba inicializace?
3. Má `initAll()` pokračovat při chybě jedné textarea a vracet také informace o chybách?
4. Má být povoleno ruční opakování inicializace po stavu `failed`?
5. Má Texyla automaticky sledovat dynamické změny DOM, nebo se bude inicializace vždy vyvolávat ručně?
6. Jak přesně se bude řešit ukončení při probíhajícím náhledu?
7. Jaké chování bude mít opakované volání `destroy()`?

---

**Cíl:** Životní cyklus musí být předvídatelný, bezpečný a nezávislý na konkrétní podobě toolbaru, dialogů nebo tématu.

### Doplnění – synchronní inicializace

Veřejná metoda `Texyla.init()` bude synchronní.

- Vrátí objekt instance až po dokončení inicializace.
- Po návratu z `Texyla.init()` musí být editor připravený k použití.
- Inicializace nebude vyžadovat `Promise` ani `async/await`.
- Všechny JavaScriptové části potřebné pro inicializaci musí být načteny před jejím zavoláním.
- Konfigurace a potřebné údaje musí být dostupné bez asynchronního načítání.
- Asynchronní operace, například komunikace s PHP endpointem při generování náhledu, zůstávají asynchronní.

Příklad:

```javascript
const editor = Texyla.init(textarea);
editor.focus();
```

### Doplnění – chybové stavy a výjimky

Veřejná metoda `Texyla.init()` používá standardní JavaScriptové výjimky.

Pokud inicializace selže:

1. Inicializace se okamžitě zastaví.
2. Texyla provede úklid všech prostředků, které již vytvořila.
3. Původní textarea a její obsah zůstanou zachovány.
4. Chyba bude oznámena vyvoláním výjimky (`throw`).
5. Volající může chybu zachytit pomocí `try/catch`.
6. Chyba jedné instance nesmí ovlivnit ostatní instance.

Příklad:

```javascript
try {
    const editor = Texyla.init(textarea);
    editor.focus();
} catch (error) {
    console.error('Texyla: inicializace se nezdařila.', error);
}
```

Výjimky se používají pro skutečně chybové stavy, nikoli jako běžný způsob řízení toku programu.

Pokud inicializace selže, nesmí zůstat částečně funkční instance ani neuklizené prostředky.

## Doplnění – chování `initAll()` při chybě

Metoda `Texyla.initAll()` musí izolovat chyby jednotlivých editorů.

Pokud inicializace některé textarea selže:

1. Chyba se zachytí na úrovni dané instance.
2. Inicializace dalších textarea pokračuje.
3. Úspěšně vytvořené instance zůstanou funkční.
4. Neúspěšná textarea zůstane zachována v původním stavu.
5. Chyba musí být předána volajícímu tak, aby vývojář mohl zjistit, který editor selhal a proč.

`initAll()` nesmí chyby tiše ignorovat.

Samostatné `Texyla.init()` nadále při chybě vyvolá výjimku.

Přesný formát výsledku `initAll()` a způsob předávání chyb budou stanoveny v kontraktu veřejného API.

### Doplnění – opakované ukončení instance

Metoda `destroy()` musí být idempotentní.

- První zavolání provede kompletní ukončení instance.
- Každé další zavolání nad již ukončenou instancí bezpečně skončí.
- Opakované volání nevyvolá výjimku ani varování.
- Nesmí dojít k opakovanému odstraňování DOM prvků nebo uvolňování prostředků.
- Ukončená instance nesmí znovu aktivovat svou původní funkčnost.

Stejné pravidlo platí pro `Texyla.destroy(textarea)`.

**Opakované ukončení je bezpečná operace bez vedlejších účinků.**

### Doplnění – dynamicky přidávané editory

Texyla nebude automaticky sledovat změny DOM pomocí `MutationObserver`.

Pokud okolní aplikace dynamicky přidá novou textarea, musí sama zavolat:

```javascript
const editor = Texyla.init(textarea);
```

Platí tedy:

- žádné automatické sledování DOM,
- žádné automatické inicializování nově přidaných textarea,
- žádná zbytečná režie při sledování stránky,
- plná kontrola nad inicializací zůstává okolní aplikaci.

**Texyla reaguje pouze na explicitní volání svého veřejného API.**

### Doplnění – obnovení původní textarea

Po ukončení instance musí Texyla obnovit původní stav textarea.

To znamená:

- odstranit toolbar a všechny prvky vytvořené Texylou,
- odstranit vlastní dialogy a náhled,
- obnovit původní atributy textarea,
- obnovit původní CSS styly a třídy, které Texyla změnila,
- zachovat aktuální textový obsah textarea,
- zachovat původní DOM element a jeho identitu.

Texyla nesmí odstranit ani přepsat změny, které do textarea mezitím provedla okolní aplikace, pokud nepatří mezi změny vytvořené samotnou Texylou.

Po obnovení musí být možné stejnou textarea znovu inicializovat.

### Doplnění – změna obsahu z okolní aplikace

Pokud okolní aplikace změní obsah původní textarea, Texyla nebude změnu automaticky sledovat ani automaticky obnovovat náhled.

Okolní aplikace musí aktualizaci náhledu vyžádat prostřednictvím veřejného API:

```javascript
textarea.value = 'Nový obsah';
editor.refreshPreview();
```

Platí:

- Texyla nebude sledovat změny hodnoty textarea provedené okolní aplikací.
- Aktualizace náhledu proběhne až po explicitním zavolání `refreshPreview()`.
- Texyla nebude kvůli této funkci instalovat další sledovací mechanismy.
- Chování zůstane předvídatelné a pod kontrolou okolní aplikace.

# Texyla – životní cyklus JavaScriptu

**Verze:** 0.1 – pracovní specifikace

## 1. Základní principy

- Jedna textarea může mít nejvýše jednu aktivní instanci Texyly.
- Každá instance má vlastní stav a konfiguraci.
- Jednotlivé instance jsou na sobě nezávislé.
- Chyba jedné instance nesmí ovlivnit ostatní.
- Inicializace musí být bezpečná a nesmí vytvářet duplicitní DOM prvky ani posluchače událostí.
- Zničení instance musí uvolnit prostředky, které Texyla vytvořila.
- Po zničení instance musí být možné nad stejnou textareou vytvořit novou instanci.

## 2. Interní stavy instance

Instance používá následující interní stavy:

- `created` – instance byla vytvořena.
- `initializing` – probíhá inicializace.
- `ready` – editor je připravený k použití.
- `destroying` – probíhá ukončení instance.
- `destroyed` – instance byla ukončena.
- `failed` – inicializace skončila chybou.

Tyto stavy jsou interní implementační záležitostí. Nejsou součástí veřejného API.

## 3. Inicializace

### 3.1 Synchronní inicializace

Metoda `Texyla.init(textarea, options)` je synchronní.

Po jejím návratu musí být editor kompletně připravený k použití. Inicializace nesmí vracet Promise ani vyžadovat `async/await`.

Všechny potřebné JavaScriptové části a konfigurační údaje musí být dostupné před zavoláním metody.

Asynchronní zůstává pouze komunikace s PHP endpointem, například při vytváření náhledu.

### 3.2 Opakované zavolání

Pokud je nad stejnou textareou zavolána metoda `init()` opakovaně, vrátí již existující instanci.

Nesmí vytvořit další instanci, přidávat duplicitní DOM prvky ani instalovat další posluchače událostí.

Opakované zavolání samo o sobě nemění konfiguraci existující instance.

### 3.3 Chyba při inicializaci

Pokud inicializace selže:

- metoda `init()` vyvolá výjimku (`throw`),
- Texyla uklidí všechny prostředky, které během neúspěšné inicializace vytvořila,
- původní textarea a její obsah zůstanou zachovány,
- instance přejde do interního stavu `failed`.

Výjimky se používají pro chybové stavy, nikoli jako běžný způsob řízení toku programu.

## 4. Inicializace více editorů

Metoda `Texyla.initAll(root, options)` inicializuje všechny odpovídající editory v zadaném kořeni DOM.

Chyba při inicializaci jedné textarey nesmí zastavit zpracování dalších textarea.

Metoda musí pokračovat i po chybě některé instance. Úspěšně inicializované instance musí být možné získat a chyby nesmějí být tiše ignorovány.

Konkrétní návratový formát a způsob předávání chyb bude upřesněn v kontraktu veřejného API.

## 5. Dynamicky přidané editory

Texyla nebude automaticky sledovat změny DOM.

Nebude používat `MutationObserver` ani jiný mechanismus pro automatické vyhledávání nově přidaných textarea.

Pokud okolní aplikace dynamicky přidá novou textarea, musí sama explicitně zavolat:

```javascript
Texyla.init(textarea);
```

Tím se předejde zbytečné režii a nepředvídatelnému automatickému chování.

## 6. Změny obsahu a aktualizace náhledu

Texyla nebude sledovat změny hodnoty textarea prováděné okolní aplikací.

Nebude sledovat celý DOM ani instalovat další mechanismy, které by automaticky zjišťovaly změny provedené mimo editor.

Platí jednotné pravidlo pro všechny změny obsahu provedené zvenčí:

- změna `textarea.value` sama o sobě neobnoví náhled,
- volání `editor.setValue(text)` samo o sobě neobnoví náhled,
- obnovení náhledu musí okolní aplikace vyžádat explicitním zavoláním `editor.refreshPreview()`.

Příklad změny hodnoty přímo přes textarea:

```javascript
textarea.value = 'Nový obsah';
editor.refreshPreview();
```

Příklad změny hodnoty přes veřejné API instance:

```javascript
editor.setValue('Nový obsah');
editor.refreshPreview();
```

Metoda `setValue(text)` tedy nastaví obsah editoru, ale sama nespouští aktualizaci náhledu.

Metoda `refreshPreview()` je explicitním požadavkem na vytvoření nového náhledu.

Běžné psaní uživatele do editoru se řídí standardním mechanismem automatické aktualizace náhledu. Toto pravidlo se týká programových změn obsahu prováděných okolní aplikací nebo přes veřejné API.

## 7. Zničení instance

Metoda `editor.destroy()` a odpovídající veřejná metoda `Texyla.destroy(textarea)` musí být bezpečné a idempotentní.

První zavolání instanci ukončí. Každé další zavolání nad již zničenou instancí bezpečně nic neprovede.

Zničení nesmí vyvolat výjimku ani varování jen proto, že instance již byla zničena.

### 7.1 Obnovení původní textarea

Po zničení musí být textarea vrácena do původního stavu:

- odstraní se toolbar, dialogy, náhled a další DOM prvky vytvořené Texylou,
- obnoví se původní atributy, CSS styly a třídy, které Texyla změnila,
- zachová se aktuální textový obsah textarea,
- zachová se identita původního DOM elementu,
- zachovají se změny okolní aplikace, které Texyla sama neprovedla.

Texyla nesmí při obnovování původního stavu přepsat změny, které mezitím provedla okolní aplikace.

Po zničení musí být možné nad stejnou textareou znovu zavolat `Texyla.init()`.

### 7.2 Zničení více instancí

Metoda `Texyla.destroyAll()` se pokusí ukončit všechny aktivní instance.

Chyba při ukončení jedné instance nesmí zabránit pokusu o ukončení ostatních instancí.

## 8. Asynchronní požadavky

Asynchronní požadavky, zejména požadavky na vytvoření náhledu, musí být izolované v rámci konkrétní instance.

Platí následující pravidla:

- Odpověď na starší požadavek nesmí přepsat výsledek novějšího požadavku.
- Odpověď nesmí měnit DOM instance, která již byla zničena.
- Při zničení instance se mají probíhající požadavky podle možností zrušit, například pomocí `AbortController`.
- Každá instance musí samostatně spravovat své požadavky a jejich výsledky.

## 9. Izolace chyb

Chyba jedné instance nesmí ukončit ani poškodit ostatní instance.

To platí pro inicializaci, běžný provoz i zničení.

Při hromadné inicializaci nebo zničení musí Texyla pokračovat ve zpracování ostatních instancí i tehdy, když některá operace selže.

## 10. Otevřené body

Následující otázky zatím nemají definitivní kontrakt:

1. Jak přesně bude `initAll()` vracet úspěšně inicializované instance a informace o chybách?
2. Jakým způsobem bude chyba konkrétní textarea v `initAll()` identifikována a předána volajícímu?
3. Jak se bude postupovat při opakovaném zavolání `init()` nad textareou, jejíž předchozí inicializace skončila stavem `failed`?
4. Jak přesně bude implementováno obnovení původních atributů, stylů a tříd tak, aby Texyla nepřepsala změny okolní aplikace?

