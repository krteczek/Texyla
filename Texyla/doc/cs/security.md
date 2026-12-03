Bezpečnost Texyly

1. Účel a odpovědnost

Texyla je editor textu založený na syntaxi Texy 4.

Jejím úkolem je umožnit uživateli upravovat text a zobrazovat jeho průběžný náhled. Texyla není systém pro ukládání, správu ani publikování obsahu.

Bezpečnostní odpovědnost je rozdělena mezi Texylu, Texy, hostitelskou aplikaci a infrastrukturu, na které Endpoint běží.

Texyla

Texyla zajišťuje:

- uživatelské rozhraní editoru,
- práci s textem v textarea,
- načítání a validaci konfigurace jednotlivých editorů,
- předávání textu k vytvoření náhledu,
- omezení velikosti požadavku a délky vstupního textu,
- bezpečné předávání výsledku náhledu klientovi.

Texyla sama neurčuje, zda je obsah vhodný pro publikování.

Texy

Texy zpracovává vstupní text podle své konfigurace.

Konfigurace Texy určuje, které syntaxe jsou povolené a jak se zpracovávají HTML prvky.

Texyla nesmí považovat uživatelský text za důvěryhodný pouze proto, že prošel editorem.

Hostitelská aplikace

Hostitelská aplikace odpovídá za:

- oprávnění uživatele upravovat obsah a konfiguraci,
- rozhodnutí, jakou konfiguraci smí konkrétní editor používat,
- ukládání obsahu,
- rozhodnutí, zda a kde bude obsah publikován,
- bezpečné produkční vykreslení obsahu,
- ochranu svých databázových a aplikačních rozhraní.

Endpoint může obsluhovat více editorů. Každý editor může mít vlastní konfiguraci Texy a vlastní "htmlPolicy". Samotný Endpoint proto nesmí předpokládat, že všechny editory používají stejná oprávnění nebo stejnou HTML politiku.

Infrastruktura

Provozovatel hostingu nebo správce infrastruktury odpovídá za ochranu HTTP provozu, omezení zátěže a síťovou ochranu služby. Aplikační limity Texyly nenahrazují ochranu webserveru, reverzní proxy ani firewallu.

2. Povinná konfigurace bezpečnostních limitů a logování

Před použitím Endpointu musí hostitelská aplikace definovat následující PHP konstanty:

define('TEXYLA_MAX_INPUT_LENGTH', 65536);
define('TEXYLA_MAX_REQUEST_SIZE', 1048576);
define('TEXYLA_LOG_ERRORS', false);

Uvedené číselné hodnoty jsou pouze příkladem nastavení, nikoli pevně stanoveným limitem Texyly. Konkrétní hodnoty volí hostitelská aplikace podle svého prostředí a očekávaného použití.

Všechny tři konstanty jsou povinné. Texyla pro ně neposkytuje implicitní výchozí hodnoty. Při chybějící nebo neplatné definici musí být chyba konfigurace odhalena při inicializaci Endpointu, ještě před zpracováním požadavku.

"TEXYLA_MAX_INPUT_LENGTH"

Maximální délka samotného uživatelského textu, měřená v počtu znaků.

"TEXYLA_MAX_REQUEST_SIZE"

Maximální velikost celého HTTP těla, měřená v bajtech. Limit zahrnuje JSON, text i konfiguraci.

Vstupní proud se musí číst omezeně, nejvýše do nastaveného limitu plus jednoho bajtu, aby bylo možné bezpečně zjistit překročení limitu. Není přípustné nejprve načíst neomezeně velké tělo a limit kontrolovat až následně.

"TEXYLA_LOG_ERRORS"

Přepínač interního logování:

- "false" – logování je vypnuté; jde o doporučenou výchozí hodnotu v konfiguraci hostitelské aplikace.
- "true" – interní chyby se zapisují pomocí standardní PHP funkce "error_log()".

Texyla nevytváří vlastní logovací soubor. Záznamy mají používat jednoznačný prefix, například "[TEXYLA][ERROR]".

Logování nesmí způsobit, že se interní informace dostanou do HTTP odpovědi. Klient nikdy nedostává text interní výjimky, stack trace ani interní cesty na serveru.

3. Zpracování požadavku a limity

Endpoint přijímá JSON požadavek obsahující text a konfiguraci konkrétního editoru.

Při zpracování se uplatňují dva nezávislé limity:

1. Limit celého HTTP těla podle "TEXYLA_MAX_REQUEST_SIZE".
2. Limit samotného textu podle "TEXYLA_MAX_INPUT_LENGTH".

Při překročení kteréhokoli limitu:

- Endpoint vrátí HTTP 413,
- text se celý odmítne,
- text se nikdy tiše neořezává,
- Texy se nespouští,
- HTML výstup je "null".

Prázdný nebo chybějící text se považuje za prázdný řetězec. Texy se v takovém případě nespouští a Endpoint vrátí prázdné HTML.

Chybný JSON, chybějící konfigurace nebo neplatná základní struktura požadavku se odmítnou před zpracováním textu.

4. Ochrana proti nadměrnému provozu a DoS

Texyla řeší pouze část ochrany, která patří do její aplikační vrstvy.

Vrstva| Odpovědnost
Webserver, hosting, reverzní proxy, firewall| Ochrana proti nadměrnému HTTP provozu, rate limiting a síťová ochrana proti DoS/DDoS.
PHP runtime| Limity paměti, doby běhu skriptu a velikosti POST požadavku.
Texyla Endpoint| Omezení velikosti HTTP těla a délky textu, validace požadavku a konfigurace.
JavaScript editoru| Zabránění opakovanému odeslání náhledu během probíhajícího požadavku.

Texyla nezavádí vlastní aplikační počítadla požadavků, cookies ani tokeny pro rate limiting. Ochranu proti automatizovanému nebo distribuovanému provozu musí zajistit infrastruktura.

JavaScriptové omezení opakovaného odeslání slouží pouze k ochraně běžného uživatelského rozhraní. Není bezpečnostní hranicí a útočník je může obejít přímým HTTP požadavkem.

5. Ukládání obsahu

Texyla sama obsah neukládá do databáze ani do jiného trvalého úložiště.

Upravený text zůstává obsahem textarea.

Pokud hostitelská aplikace obsah ukládá, ukládá zdrojový text prostřednictvím vlastního ukládacího mechanismu.

Výsledek náhledu není určen k ukládání jako náhrada původního textu.

Hostitelská aplikace musí zachovat rozdíl mezi:

- zdrojovým textem určeným k úpravám,
- dočasným HTML výsledkem náhledu,
- produkčně vykresleným obsahem.

6. Náhled (Preview)

Náhled je dočasný výsledek zpracování textu pomocí Texy.

Slouží pouze k vizuální kontrole obsahu během editace.

Náhled:

- není produkčním vykreslením,
- není důkazem, že je obsah bezpečný pro publikování,
- není určen jako uložená podoba obsahu,
- nesmí nahrazovat bezpečnostní kontrolu hostitelské aplikace.

Hostitelská aplikace nesmí automaticky považovat HTML z náhledu za důvěryhodný produkční obsah.

Produkční zpracování musí probíhat samostatně podle bezpečnostní politiky hostitelské aplikace.

7. Konfigurace syntaxí

Texyla používá registr známých syntaxí:

"Texyla/config/valid-syntax-keys.json"

Tento soubor je společným zdrojem identifikátorů syntaxí pro PHP a TypeScript.

PHP při extrakci konfigurace z Texy:

1. zjistí, které syntaxe jsou v instanci Texy povolené,
2. porovná je s registrem známých syntaxí,
3. neznámé syntaxe vyřadí,
4. o neznámých syntaxích vytvoří zprávu.

TypeScript při načítání konfigurace:

1. zkontroluje strukturu seznamu "allowedSyntax",
2. porovná každou položku se stejným registrem,
3. odmítne neznámé identifikátory,
4. odmítne duplicitní identifikátory.

Neznámá syntaxe se nesmí tiše přijmout.

Při zpracování požadavku Endpoint nejprve nastaví restriktivní výchozí stav a následně aplikuje pouze platné a podporované položky konfigurace. Neplatné položky vyřadí a zaznamená do seznamu zpráv. Samotná chyba jednotlivé položky nesmí automaticky zastavit zpracování celého textu.

8. HTML policy

HTML policy určuje, které HTML značky, atributy, třídy a styly může Texy zpracovávat.

Výchozí nastavení musí být restriktivní.

Povolení HTML prvků musí být výslovné a musí vycházet z konfigurace konkrétního editoru, kterou připravuje hostitelská aplikace.

Endpoint validuje strukturu a podporované hodnoty HTML policy. Oprávnění uživatele nastavit konkrétní prvky však posuzuje hostitelská aplikace; samotný Endpoint nemůže z pouhého JSON požadavku odvodit aplikační oprávnění uživatele.

Samotná existence HTML policy v konfiguraci neznamená, že je výsledný HTML obsah bezpečný pro libovolné použití.

Hostitelská aplikace odpovídá za to, že konfigurace odpovídá jejímu způsobu použití a bezpečnostním požadavkům.

9. Validace konfigurace

Konfigurace předaná JavaScriptové části editoru i konfigurace doručená Endpointu jsou nedůvěryhodné vstupy.

TypeScript kontroluje:

- přítomnost povinných částí konfigurace,
- správné datové typy,
- strukturu objektů,
- povolené identifikátory syntaxí,
- duplicity syntaxí,
- vnořené hodnoty HTML policy.

PHP Endpoint provádí vlastní validaci. Kontrola na straně JavaScriptu nenahrazuje serverovou validaci, protože HTTP požadavek lze vytvořit i bez použití editoru.

Při chybě konfigurace Endpoint:

1. neplatnou nebo nepodporovanou položku vyřadí,
2. přidá odpovídající zprávu do "messages.error[]" nebo "messages.warning[]",
3. platné položky zachová a použije,
4. pokračuje ve zpracování textu.

Pokud nezůstane žádná použitelná položka, použije se bezpečná výchozí konfigurace. Chybná položka tedy sama o sobě nezastavuje render.

Odpověď s částečně neplatnou konfigurací používá HTTP 422. Pokud se podaří zpracovat text a vytvořit HTML, zůstává "success: true". HTTP status popisuje stav požadavku, zatímco "success" popisuje, zda bylo dokončeno zpracování textu.

10. Chyby a odpovědi Endpointu

Endpoint používá tyto základní HTTP statusy:

HTTP| Význam
200| Požadavek i konfigurace byly zpracovány; HTML je k dispozici.
400| Chybný JSON, neplatná základní struktura požadavku, chybějící konfigurace nebo nepodporovaná verze.
413| Překročen limit velikosti HTTP těla nebo délky textu.
422| Některé položky konfigurace byly vyřazeny; zpracování textu pokračovalo.
500| Neočekávaná interní chyba Endpointu.

Odpověď používá jednotnou strukturu:

{
    "version": 1,
    "success": true,
    "html": "<p>Výsledné HTML</p>",
    "messages": {
        "error": [],
        "warning": []
    }
}

Při chybě, která zabrání dokončení zpracování, je "success: false" a "html: null". Při HTTP 422 může být "success: true", protože HTML bylo vytvořeno i přes chyby v části konfigurace.

Klientovi se nikdy neposílají interní detaily výjimky, stack trace, cesty na serveru ani jiné diagnostické informace, které by odhalovaly implementaci nebo prostředí serveru.

Pokud během zpracování vznikne interní chyba, Endpoint může vrátit zprávy nashromážděné do okamžiku selhání. Samotná interní příčina se případně zapíše do PHP error logu, pokud je "TEXYLA_LOG_ERRORS" nastaveno na "true".

11. Produkční vykreslení

Hostitelská aplikace nesmí používat výsledek Preview jako automaticky důvěryhodný produkční HTML výstup.

Produkční vykreslení zajišťuje hostitelská aplikace sama.

Musí při něm použít vlastní konfiguraci Texy a bezpečnostní pravidla odpovídající konkrétnímu kontextu publikování.

Odpovědnost za bezpečné zobrazení obsahu na veřejné stránce zůstává na hostitelské aplikaci.

12. Shrnutí bezpečnostních hranic

Oblast| Odpovědnost
Editace textu| Texyla
Validace požadavku a konfigurace na serveru| Texyla
Oprávnění uživatelů a konfigurace editoru| Hostitelská aplikace
Zpracování syntaxe Texy| Texy
Dočasný náhled| Texyla + Texy
Limity velikosti požadavku a textu| Texyla
Ochrana HTTP provozu a DoS/DDoS| Infrastruktura
Ukládání zdrojového textu| Hostitelská aplikace
Produkční vykreslení| Hostitelská aplikace
Bezpečnost publikovaného obsahu| Hostitelská aplikace

Texyla je nástroj pro editaci a náhled. Není náhradou bezpečnostních mechanismů hostitelské aplikace ani ochrany provozní infrastruktury.