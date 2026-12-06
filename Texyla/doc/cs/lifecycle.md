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
5. Ukončení musí uvolnit prostředky vytvořené danou instancí.
6. Po ukončení musí být možné stejnou textarea znovu inicializovat.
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
const editor = Texyla.init(textarea, options);
```

### 4.1 Synchronní inicializace

`Texyla.init()` je synchronní.

- Vrátí objekt instance až po dokončení inicializace.
- Po návratu musí být editor připravený k použití.
- Inicializace nevrací `Promise` a nevyžaduje `async/await`.
- Všechny JavaScriptové části potřebné pro inicializaci musí být načteny před zavoláním metody.
- Konfigurace a potřebné údaje musí být dostupné synchronně.

Asynchronní zůstávají operace, které přirozeně vyžadují komunikaci se serverem, například vytváření náhledu.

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

Opakované zavolání `init()` není způsob, jak změnit konfiguraci již existujícího editoru.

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

Metoda `Texyla.initAll(root, options)` inicializuje odpovídající editory v zadaném kořeni DOM.

Chyba při inicializaci jedné textarea nesmí zastavit zpracování dalších textarea.

Platí:

- chyba se zachytí na úrovni konkrétní instance,
- inicializace dalších textarea pokračuje,
- úspěšně vytvořené instance zůstanou funkční,
- neúspěšná textarea zůstane zachována v původním stavu,
- chyby nesmějí být tiše ignorovány.

Vývojář musí být schopen zjistit, která textarea selhala a proč.

`initAll()` vrací pole vytvořených instancí a chyby ukládá do `getGlobalErrors()`; každá chyba nese v poli `element` textareu, které se týká.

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

Metoda `refreshPreview()` je explicitním požadavkem na vytvoření nového náhledu.

Běžné psaní uživatele do editoru se řídí standardním mechanismem automatické aktualizace náhledu. Toto pravidlo se týká programových změn obsahu prováděných okolní aplikací nebo přes veřejné API.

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

První zavolání provede kompletní ukončení instance. Každé další zavolání nad již ukončenou instancí bezpečně skončí bez výjimky, varování nebo vedlejších účinků.

Při prvním ukončení musí instance:

1. přejít do stavu `destroying`,
2. zabránit zahájení dalších interních operací,
3. ukončit nebo zrušit probíhající asynchronní operace, pokud je to možné,
4. odebrat vlastní posluchače událostí,
5. odstranit vlastní DOM prvky,
6. obnovit původní stav textarea,
7. uvolnit vlastní prostředky,
8. odstranit se z evidence aktivních instancí,
9. přejít do stavu `destroyed`.

Ukončení jedné instance nesmí zasáhnout ostatní editory.

### 9.1 Obnovení původní textarea

Po ukončení musí být textarea vrácena do původního stavu.

To znamená:

- odstranit toolbar a všechny prvky vytvořené Texylou,
- odstranit vlastní dialogy a náhled,
- obnovit původní atributy textarea,
- obnovit původní CSS styly a třídy, které Texyla změnila,
- zachovat aktuální textový obsah textarea,
- zachovat původní DOM element a jeho identitu,
- zachovat změny okolní aplikace, které Texyla sama neprovedla.

Texyla nesmí při obnovování původního stavu přepsat změny, které mezitím provedla okolní aplikace a které nejsou její vlastní.

Po obnovení musí být možné stejnou textarea znovu inicializovat.

## 10. Ukončení více instancí

Metoda `Texyla.destroyAll()` se pokusí ukončit všechny aktivní instance.

Chyba při ukončení jedné instance nesmí zabránit pokusu o ukončení ostatních instancí.

Každá instance se ukončuje nezávisle.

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

1. `initAll()` vrací pole vytvořených instancí; chyby z hromadné inicializace sbírá `getGlobalErrors()` a `clearGlobalErrors()` je vymaže.
2. Chyba `INIT_FAILED` nese v poli `element` odkaz na konkrétní textareu.
3. Opakovaný `init()` po neúspěšné inicializaci zkouší inicializaci znovu; neúspěšná instance se z evidence odstraní.
4. `destroy()` vrátí textareu na původní místo a odstraní jen atribut `data-texyla`, který sám přidal; třídy ani styly textarey nemění.

---

**Cíl:** Životní cyklus musí být předvídatelný, bezpečný a nezávislý na konkrétní podobě toolbaru, dialogů nebo tématu.