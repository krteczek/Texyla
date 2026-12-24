# Texyla – specifikace životního cyklu editoru

**Verze:** 1.0  
**Projekt:** Texyla  
**Stav:** Schválená pravidla životního cyklu; otevřené zůstávají pouze výslovně uvedené implementační kontrakty.

---

## 1. Účel

Tento dokument definuje životní cyklus jedné instance editoru Texyla.

Stanovuje:

- jak instance vzniká,
- jak probíhá její inicializace,
- kdy je připravena k použití,
- jak funguje během používání,
- jak se ukončuje,
- jak se uvolňují její prostředky,
- za jakých podmínek ji lze znovu inicializovat.

Životní cyklus musí podporovat více nezávislých editorů na jedné stránce.

## 2. Základní pravidla

1. Každá textarea může mít nejvýše jednu aktivní instanci Texyly.
2. Každá instance má vlastní stav a konfiguraci.
3. Instance nesmí ovlivňovat jiné instance.
4. Inicializace nesmí vytvářet duplicitní DOM prvky ani posluchače událostí.
5. Ukončení musí uvolnit prostředky vytvořené danou instancí; výjimkou je sdílený `<link>` se styly tématu, který na stránce zůstává (viz 9.1).
6. Po ukončení musí být možné stejnou textarea znovu inicializovat, pokud je opět vložená v DOM a splňuje předpoklady inicializace (viz oddíl 4 a 9.1).
7. Chyba jedné instance nesmí automaticky ukončit ostatní instance.
8. Interní stav životního cyklu není součástí veřejného API.

## 3. Interní stavy instance

Instance používá následující interní stavy:

| Stav | Význam |
|---|---|
| `created` | Instance byla vytvořena, inicializace ještě nezačala. |
| `initializing` | Probíhá kontrola vstupů, konfigurace a příprava editoru. |
| `ready` | Editor je kompletně připravený k použití. |
| `destroying` | Probíhá ukončování instance a uvolňování prostředků. |
| `destroyed` | Instance byla ukončena. |
| `failed` | Inicializace skončila chybou. |

Stavy jsou interní. Okolní aplikace je nebude přímo měnit ani používat jako součást veřejného API.

## 4. Inicializace

Veřejná metoda:

```javascript
const editor = Texyla.init(textarea);
// Ekvivalentně, bez jakéhokoli účinku navíc:
// const editor = Texyla.init(textarea, options);
```

Druhý parametr `options` má typ `TexylaOptions`, což je v současnosti **prázdné rozhraní**: nemá žádné rozpoznávané vlastnosti a předaný objekt nemá na inicializaci žádný účinek. Editor se konfiguruje atributy `data-*` na textaree (zejména `data-texyla-config`), nikoli přes `options`. Totéž platí pro `options` u `initAll()` (viz oddíl 5).

Předpoklady inicializace:

- První parametr musí být `HTMLTextAreaElement`; `null` nebo jiný typ vyvolá `TypeError`.
- Textarea musí mít rodičovský element (`parentNode` nesmí být `null`), protože se před ni vkládá wrapper editoru. Odpojená (detached) textarea bez rodiče inicializaci ukončí výjimkou; okolní aplikace ji musí nejprve vložit do DOM.
- Atribut `data-texyla-config` je povinný a musí obsahovat platnou konfiguraci podle kontraktu (JSON objekt s bloky `allowedSyntax`, `warnings`, `config`, `htmlPolicy`, `urlPolicy` a `htmlOutput`). Chybějící atribut, neplatný JSON nebo neplatná struktura vyvolají výjimku; žádná výchozí konfigurace se tiše nenahrazuje. Je-li přítomen atribut `data-texyla-toolbar`, musí rovněž obsahovat platný JSON a platnou mapu toolbaru.
- Atribut `data-endpoint` naproti tomu chybět smí (jeho hodnota je pak `null`) a smí být i prázdný: inicializace proběhne, instance ohlásí varování `MISSING_ENDPOINT` a pouze náhled nebude fungovat.
- Ostatní atributy (`data-theme`, `data-assets-base`, `data-assets-version`, `data-lang`, `data-lang-switch` apod.) se čtou při vytvoření instance; jejich pozdější změna už běžící instanci neovlivní (viz 4.3).

Skript knihovny se na stránku vkládá právě jednou. První načtení vytvoří globální objekt `window.Texyla` a automaticky zavolá `initAll()` (po `DOMContentLoaded`, případně hned, je-li dokument už načtený). **Druhé načtení skriptu vyhodí chybu** (`window.Texyla` již existuje), původní API nepřepíše a nic znovu neinicializuje; již vytvořené instance zůstávají funkční. Bez prohlížečového prostředí (`window`) načtení rovněž vyhodí chybu.

### 4.1 Inicializace a externí jazykový balíček

`Texyla.init()` nevrací `Promise` a nevyžaduje `async/await`. Konfigurace
i mapa toolbaru se validují synchronně, takže neplatná konfigurace nebo
mapa vyhodí výjimku přímo z `init()` a instance nevznikne.

Jediná asynchronní část inicializace je načtení externího jazykového
balíčku (`data-lang` mimo zapečené `cs`/`en`): `init()` vrátí instanci ve
stavu `initializing` a DOM editoru se postaví až po načtení balíčku, aby se
toolbar neobjevil napůl přeložený; při selhání načtení se postaví anglicky.
Teprve pak instance přejde do stavu `ready`. Kdyby sestavení DOM po načtení
balíčku selhalo, instance se odstraní z registru a chyba se zapíše do
`getGlobalErrors()` jako `INIT_FAILED` — mrtvá instance v registru
nezůstane. Návratové pole `initAll()` je snímek: může obsahovat instanci
ve stavu `initializing`, která později selže a z registru zmizí.

Asynchronní zůstávají i operace, které přirozeně vyžadují komunikaci se serverem, například vytváření náhledu.

### 4.2 Kontrola a příprava

Inicializace zahrnuje zejména:

1. ověření vstupního elementu,
2. kontrolu, zda již nad textarea existuje instance,
3. načtení a kontrolu konfigurace,
4. získání povolených syntaxí,
5. přípravu interního stavu instance,
6. vytvoření DOM struktury editoru,
7. sestavení toolbaru podle povolené syntaxe,
8. přípravu dialogů a náhledu,
9. aplikaci zvoleného tématu,
10. registraci interních posluchačů potřebných pro funkčnost editoru.

Po úspěšném dokončení všech povinných kroků přejde instance do stavu `ready`.

### 4.3 Opakované zavolání

Pokud je nad stejnou textareou zavolána metoda `init()` opakovaně, vrátí již existující aktivní instanci.

Nesmí:

- vytvořit druhou instanci,
- přidávat duplicitní DOM prvky,
- registrovat duplicitní posluchače,
- automaticky měnit konfiguraci existující instance.

Opakované zavolání ignoruje i mezitím změněné atributy textarey (`data-texyla-config`, `data-endpoint`, `data-theme`, `data-lang` atd.) a předané `options`: konfigurace se znovu nečte ani nevaliduje, takže vrátí existující instanci i tehdy, když byl atribut `data-texyla-config` mezitím odstraněn nebo poškozen. Opakované zavolání `init()` tedy není způsob, jak změnit konfiguraci již existujícího editoru; změněné atributy se uplatní až po `destroy()` a nové inicializaci.

### 4.4 Chyba při inicializaci

Pokud inicializace selže:

1. inicializace se zastaví,
2. Texyla uklidí všechny prostředky, které během neúspěšné inicializace vytvořila,
3. odstraní vytvořené DOM prvky a posluchače,
4. zruší zahájené asynchronní operace, pokud je to možné,
5. původní textarea a její obsah zůstanou zachovány,
6. instance přejde do interního stavu `failed`,
7. metoda `init()` oznámí chybu vyvoláním výjimky (`throw`).

Volající může chybu zachytit pomocí `try/catch`.

Výjimky se používají pro skutečně chybové stavy, nikoli jako běžný způsob řízení toku programu.

## 5. Inicializace více editorů

Metoda `Texyla.initAll(root, options)` inicializuje odpovídající editory v zadaném kořeni DOM; bez parametru `root` se prohledává celý dokument. Parametr `options` je stejně jako u `init()` prázdný a bez účinku (viz oddíl 4).

`initAll()` prohledává pouze potomky kořene (`textarea[data-texyla-config]` uvnitř `root`). **Je-li samotný kořen textarea, neinicializuje se**; okolní aplikace ji musí inicializovat zvlášť voláním `Texyla.init(root)`, nebo předat jejího rodiče.

Chyba při inicializaci jedné textarea nesmí zastavit zpracování dalších textarea.

Platí:

- chyba se zachytí na úrovni konkrétní instance,
- inicializace dalších textarea pokračuje,
- úspěšně vytvořené instance zůstanou funkční,
- neúspěšná textarea zůstane zachována v původním stavu,
- chyby nesmějí být tiše ignorovány.

Vývojář musí být schopen zjistit, která textarea selhala a proč.

`initAll()` vrací pole instancí pro úspěšně zpracované textarea — **nově vytvořené i již dříve existující** (opakovaná inicializace vrací existující instanci, viz 4.3), takže návratová hodnota není seznam pouze nových editorů. Selhané textarea v poli nejsou; jejich chyby se ukládají do `getGlobalErrors()` (každá nese v poli `element` textareu, které se týká) a zároveň se logují do konzole.

## 6. Dynamicky přidávané editory

Texyla nebude automaticky sledovat změny DOM.

Nebude používat `MutationObserver` ani jiný mechanismus pro automatické vyhledávání a inicializaci nově přidaných textarea.

Pokud okolní aplikace dynamicky přidá novou textarea, musí sama explicitně zavolat:

```javascript
const editor = Texyla.init(textarea);
```

Platí tedy:

- žádné automatické sledování DOM,
- žádné automatické inicializování nově přidaných textarea,
- žádná zbytečná režie při sledování stránky,
- plná kontrola nad inicializací zůstává okolní aplikaci.

## 7. Změny obsahu a aktualizace náhledu

Texyla nebude sledovat změny hodnoty textarea prováděné okolní aplikací.

Nebude sledovat celý DOM ani instalovat další mechanismy, které by automaticky zjišťovaly změny provedené mimo editor.

Platí jednotné pravidlo pro všechny programové změny obsahu:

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

Metoda `refreshPreview()` je explicitním požadavkem na vytvoření nového náhledu. Nemění, zda je náhled zobrazený; v režimu editace načte náhled do skrytého panelu a následné přepnutí do náhledu pošle požadavek znovu.

**Ani běžné psaní uživatele do editoru náhled automaticky neaktualizuje** a neposílá žádný požadavek na server. Požadavek na náhled se posílá pouze:

- při přepnutí z editace do náhledu tlačítkem náhledu, nebo
- při explicitním zavolání `editor.refreshPreview()`.

Návrat z náhledu do editace běžící požadavek ruší; další přepnutí do náhledu pošle nový požadavek s aktuálním obsahem. Po dobu zobrazeného náhledu jsou textarea i toolbar skryté, takže v editoru nelze psát.

## 8. Asynchronní operace

Náhled a další případné požadavky na server mohou probíhat asynchronně.

Musí platit:

- odpověď patří vždy konkrétní instanci a konkrétnímu požadavku,
- zastaralá odpověď nesmí přepsat novější náhled,
- odpověď nesmí po ukončení instance měnit její DOM,
- při ukončení instance se musí podle možností zrušit probíhající požadavky,
- případné chyby se předávají pouze příslušné instanci.

Pro rušení požadavků lze použít například `AbortController`.

Každá instance spravuje své požadavky nezávisle.

### 8.1 Přepnutí jazyka (`setLanguage`)

`editor.setLanguage(language)` přepne jazyk rozhraní editoru; hodnota se ořezává a převádí na malá písmena.

- **Neznámý jazyk se tiše ignoruje**: metoda skončí bez výjimky i varování, jazyk ani DOM se nezmění. Stejně tak je bez účinku přepnutí na již nastavený jazyk.
- Přepnutí na jiný známý jazyk přestaví toolbar, dialogy a náhled. Obsah textarey zůstává zachován.
- Přestavba **ruší běžící požadavek na náhled a ukončuje režim náhledu**: editor se vrátí do režimu editace, zobrazený náhled se zahodí a nový se automaticky nenačte. Náhled je třeba znovu vyžádat přepnutím do náhledu nebo `refreshPreview()`.
- Pokud přestavba selže, DOM instance se uklidí, ale **původní chyba přestavby se k volajícímu nedostane**: je překryta chybou neplatného přechodu stavu (`ready → failed`), případně chybou samotného úklidu. Jazyk přitom už je přepnutý (`getLanguage()` vrací nový jazyk) a instance zůstává v evidenci, takže opakované `init()` nad stejnou textareou vrátí tuto nefunkční instanci místo nového pokusu. Nápravou je `editor.destroy()` a následná nová inicializace.

## 9. Ukončení instance

Ukončení lze vyvolat:

```javascript
editor.destroy();
```

nebo:

```javascript
Texyla.destroy(textarea);
```

Ukončení musí být idempotentní.

První zavolání provede kompletní ukončení instance. Každé další zavolání nad již ukončenou instancí bezpečně skončí bez výjimky, varování nebo vedlejších účinků. Totéž platí pro `Texyla.destroy(textarea)`, pokud nad textareou žádná instance neexistuje: je to tichá operace bez účinku.

První ukončení však výjimku vyvolat může: pokud úklid DOM selže, instance přesto přejde do stavu `destroyed`, odstraní se z evidence a teprve potom se chyba úklidu předá volajícímu. Další zavolání `destroy()` už pak skončí tiše.

Při prvním ukončení musí instance:

1. přejít do stavu `destroying`,
2. zabránit zahájení dalších interních operací,
3. ukončit nebo zrušit probíhající asynchronní operace, pokud je to možné,
4. odebrat vlastní posluchače událostí,
5. odstranit vlastní DOM prvky,
6. vrátit textarea z wrapperu podle pravidel v 9.1,
7. uvolnit vlastní prostředky,
8. odstranit se z evidence aktivních instancí,
9. přejít do stavu `destroyed`.

Ukončení jedné instance nesmí zasáhnout ostatní editory.

### 9.1 Obnovení původní textarea

Po ukončení se odstraní toolbar, dialogy, náhled i wrapper a textarea se vyjme z wrapperu. Obnovení původního stavu má však tyto přesné hranice:

- Odstraní se pouze marker `data-texyla`, a to jen pokud ho přidala sama Texyla. Marker, který na textaree byl už před inicializací (např. od PHP), zůstává.
- Vlastnost `hidden` se obnoví pouze tehdy, byl-li v okamžiku `destroy()` zobrazený náhled: nastaví se na hodnotu zachycenou při vytvoření instance, čímž přepíše i případnou mezitímní změnu okolní aplikace. Nebyl-li náhled zobrazený, `destroy()` na `hidden` nesahá.
- Ostatní atributy, třídy a styly textarey se neobnovují. Texyla třídy ani styly textarey nemění, takže změny provedené okolní aplikací (včetně `data-texyla-config` a dalších atributů `data-*`) po ukončení zůstávají.
- `<link>` se styly tématu, který Texyla vložila do hlavičky dokumentu, se neodstraňuje; je sdílený a deduplikovaný mezi instancemi a zůstává i po `destroyAll()`.
- Aktuální textový obsah textarea, její DOM element a identita zůstávají zachovány.
- Pozice textarey: je-li textarea uvnitř wrapperu a wrapper má rodiče, textarea se vloží před wrapper, tedy na místo, kde wrapper právě je — přesunula-li okolní aplikace wrapper, vrátí se textarea na jeho nové místo, ne nutně na původní.
- **Odstranila-li okolní aplikace wrapper z dokumentu**, textarea se z něj pouze vyjme a zůstane odpojená mimo dokument; na původní místo se nevrátí. Před novou inicializací ji okolní aplikace musí sama znovu vložit do DOM (viz předpoklady v oddílu 4). Přesunula-li okolní aplikace samotnou textarea mimo wrapper, `destroy()` ji nikam nepřesouvá.

Po obnovení musí být možné stejnou textarea znovu inicializovat, je-li vložená v DOM a má platnou konfiguraci.

### 9.2 Metody po ukončení

Odkaz na ukončenou instanci lze dál držet; její metody se chovají takto:

- `destroy()` je tichá operace bez účinku (viz oddíl 9).
- `refreshPreview()` je tichá operace bez účinku: nepošle žádný požadavek a neohlásí chybu.
- `getValue()`, `setValue(text)`, `focus()` a `getElement()` dál pracují přímo s textareou.
- `getErrors()`, `clearErrors()` a `addError(...)` dál pracují se zachovaným seznamem chyb instance, jen už nemají žádné UI.
- `getLanguage()` vrací poslední nastavený jazyk. `setLanguage()` se známým jazykem změní pouze uloženou hodnotu jazyka, bez přestavby DOM a bez chyby; neznámý jazyk tiše ignoruje jako obvykle.
- `Texyla.getInstance(textarea)` po ukončení vrací `null` a nové `Texyla.init(textarea)` vytvoří novou instanci, která znovu načte atributy textarey.

## 10. Ukončení více instancí

Metoda `Texyla.destroyAll()` se pokusí ukončit všechny aktivní instance.

Chyba při ukončení jedné instance nesmí zabránit pokusu o ukončení ostatních instancí. `destroyAll()` takovou chybu zachytí, zaloguje ji do konzole (`console.error`) a pokračuje další instancí; samo kvůli chybě jedné instance výjimku nevyvolá a chyby neukládá do `getGlobalErrors()`.

Každá instance se ukončuje nezávisle. Sdílený `<link>` tématu zůstává i po `destroyAll()` (viz 9.1).

## 11. Izolace chyb a asynchronních operací

Chyba jedné instance nesmí ukončit ani poškodit ostatní instance.

To platí pro:

- inicializaci,
- běžný provoz,
- komunikaci s endpointem,
- aktualizaci náhledu,
- ukončení instance.

Pozdní asynchronní odpověď nesmí změnit DOM ukončené instance ani přepsat novější výsledek náhledu.

## 12. Stav otevřených bodů

1. `initAll()` vrací pole instancí pro úspěšně zpracované textarea, včetně již dříve existujících; chyby z hromadné inicializace sbírá `getGlobalErrors()` a `clearGlobalErrors()` je vymaže.
2. Chyba `INIT_FAILED` nese v poli `element` odkaz na konkrétní textareu.
3. Opakovaný `init()` po neúspěšné inicializaci zkouší inicializaci znovu; neúspěšná instance se z evidence odstraní. Výjimkou je selhaná přestavba při `setLanguage()`, po níž instance v evidenci zůstává (viz 8.1).
4. `destroy()` odstraní jen marker `data-texyla`, který sám přidal, a `hidden` obnoví jen při zobrazeném náhledu; třídy, styly ani ostatní atributy textarey nemění, `<link>` tématu nechává na stránce a při okolní aplikací odstraněném wrapperu nechá textarea odpojenou mimo dokument (viz 9.1).

---

**Cíl:** Životní cyklus musí být předvídatelný, bezpečný a nezávislý na konkrétní podobě toolbaru, dialogů nebo tématu.
