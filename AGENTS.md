AGENTS.md — pravidla pro práci agentů na Texyla
Tento soubor je závazným pracovním zadáním pro AI agenty a další automatizované nástroje, které pracují v repozitáři Texyla.
1. Základní pravidla
Piš a komunikuj česky. Kód, názvy veřejných API, identifikátory a technické konvence zachovávej podle existujícího projektu.
Nic nepředpokládej z paměti. Před každým rozhodnutím ověř aktuální stav přímo ve zdrojových souborech, testech, konfiguraci, dokumentaci a historii Gitu, pokud je relevantní.
Nejdřív zkoumej, potom měň. Před úpravou popiš, které soubory a části systému se změna týká, jak fungují nyní a proč je změna potřebná.
Nevymýšlej existující API ani chování knihoven. Ověř je ve skutečně používané verzi závislosti a v jejím zdrojovém kódu či dokumentaci.
Nevytvářej zbytečnou práci. Pokud je požadavek již splněn, vysvětli to a nic neměň. Pokud je zadání nejednoznačné, polož jednu konkrétní otázku.
Neprováděj vedlejší úpravy. Měň pouze to, co je nutné pro zadaný cíl. Nesouvisející refaktoring, formátování nebo přejmenování vynech.
Nezakrývej nejistotu. Rozlišuj ověřená fakta, odhady a návrhy. Nikdy netvrď, že test nebo kontrola prošly, pokud skutečně nebyly spuštěny.
Respektuj existující architekturu a styl. Nezaváděj nové abstrakce, závislosti ani konvence bez prokázané potřeby.
2. Kontext a technologie projektu
Texyla je samostatná editorová knihovna pro zápis textu v syntaxi Texy!, s JavaScriptovou/TypeScriptovou částí a PHP částí pro zpracování a náhled.
Projekt používá PHP 8.4+ a Texy! 4.x. Nepřidávej podporu starších verzí PHP nebo Texy! bez výslovného rozhodnutí vlastníka projektu.
Správce závislostí je Composer; JavaScriptová část se sestavuje nástroji definovanými v aktuálním package.json.
Zdrojové soubory jsou autoritativní. Soubory v public/assets/ jsou sestavené výstupy a nesmí se ručně upravovat, pokud nejde o výslovně požadovaný zásah do výstupů.
Veřejný webový kořen projektu je public/. Konfigurační, vývojové, testovací a zdrojové adresáře nesmějí být omylem vystaveny jako veřejný webový obsah.
Projekt se vyvíjí v Gitu. Před prací zjisti aktuální větev, stav pracovního stromu a poslední relevantní commity. Nepředpokládej, že výchozí větev nebo stav odpovídají předchozímu sezení.
3. Bezpečnost a veřejná hranice
Veřejný document root musí zůstat public/.
Adresáře a soubory jako vendor/, tests/, demo/, Texyla/, composer.json, vývojové konfigurace a další interní obsah nesmějí být dostupné přes webový server mimo výslovně navržené veřejné rozhraní.
Veřejný endpoint považuj za nedůvěryhodný vstupní bod. Všechna data od klienta validuj a uplatňuj serverové limity bez ohledu na klientskou konfiguraci.
Klientská konfigurace Texy! je vstup, nikoli bezpečnostní autorita. Server musí vynutit bezpečnostní strop a nesmí dovolit, aby klient vypnul serverová omezení.
Zachovávej bezpečné chování při chybách: klientovi neposílej stack trace, interní cesty, SQL, konfiguraci serveru ani jiné diagnostické detaily.
Dodržuj existující pravidla endpointu pro neplatný JSON, chybnou konfiguraci, příliš velký vstup a interní chybu. Neměň HTTP statusy ani formát odpovědi bez ověření dopadů a testů.
Nevypisuj ani dlouhodobě neukládej obsah uživatelského textu do logů. Logování musí být omezené, bezpečné a v souladu s existující konfigurací.
Bez výslovného požadavku nepřidávej síťové požadavky, externí CDN, vzdálené skripty, externí fonty ani runtime závislost na cizí službě.
4. Konfigurace Texy!
Konfigurace musí být bezpečná už od výchozího stavu. Nepovoluj funkce, HTML prvky, atributy, třídy ani styly jen proto, že jsou pohodlné.
Respektuj existující model konfigurace a jeho veřejné metody, zejména Config::extract(), Config::apply() a Config::toJson(), pokud jsou v aktuálním zdrojovém kódu stále přítomné.
Ověřuj přesný tvar konfigurace proti používané verzi Texy! 4.x. Nepřenášej slepě názvy vlastností ani příklady z Texy! 3.
URL politiku definuje hostitelská aplikace ve své instanci Texy! a Texyla ji přenáší v bloku `urlPolicy` do editoru a náhledového endpointu jako seznamy schémat (`linkSchemes`/`imageSchemes`), nikdy jako vzor. Vzor hostitelské instance převádí na seznam `Config::extract()` na důvěryhodné straně (jen tvar `~schéma:|schéma:~A` a schémata ze sdíleného registru `Texyla/config/url-schemes.json`; nepřevoditelný vzor = prázdný seznam a varování `unsupported-url-policy`). Endpoint klientský seznam ověří proti registru, protne ho se seznamy serverového stropu (`texyla-security.json`, chybějící sekce = dodávaná výchozí schémata) a vzor pro Texy si složí sám. Prázdný seznam v kontraktu znamená žádné schéma, ne bez omezení.
Konfigurační soubor bezpečnostních limitů má být externí, mimo veřejný webový kořen, prostřednictvím TEXYLA_CONFIG_DIR a přesného názvu texyla-security.json, pokud aktuální implementace toto řešení potvrzuje.
Rozlišuj chybějící konfigurační soubor (fallback podle návrhu) od existujícího, ale neplatného souboru (závažná chyba). Nezaváděj tiché ignorování poškozené konfigurace.
5. PHP a TypeScript/JavaScript
PHP
Dodržuj minimální verzi PHP stanovenou projektem (aktuálně PHP 8.4+).
Piš typovaný, čitelný a předvídatelný kód.
Respektuj přísné nastavení PHPStan. Neobcházej analýzu pomocí zbytečných mixed, potlačování chyb, @phpstan-ignore ani oslabení konfigurace.
Výjimky, návratové typy a validace používej konzistentně s okolním kódem.
Nezaváděj Reflection ani dynamické volání jen kvůli zkrácení kódu.
TypeScript/JavaScript
Zachovávej typovou bezpečnost. Neřeš chyby plošným přidáváním any, přetypováním bez kontroly nebo vypínáním pravidel.
Respektuj stávající veřejné API editoru, jeho inicializaci, správu událostí a životní cyklus.
Asynchronní náhled musí zachovat ochranu proti zastaralým odpovědím a souběžným požadavkům (např. existující použití AbortController).
Při chybách inicializace a práci s DOM zachovávej stávající kontrakty a typy. Rozšiřování veřejných typů dokumentuj a testuj.
6. Uživatelské rozhraní, témata a ikony
Zachovávej oddělení logiky editoru, témat a obrazových prostředků.
Motiv classic má vycházet z původního vzhledu Texyly. Při jeho úpravách ověřuj skutečné původní rozměry, proporce, rozložení, barvy a podobu ikon; nevycházej pouze z dojmu nebo odhadu.
Mapa tlačítek a jejich funkce musí odpovídat skutečnému chování editoru. Nepřidávej tlačítka bez funkční implementace.
Zachovávej ostrost ikon a jejich správné měřítko. Při převodu formátů ověřuj licenci a původ zdrojových ikon; samotná dostupnost souboru není důkazem oprávnění k použití.
Neprováděj kosmetické změny rozměrů toolbaru, tlačítek, ikon, textové plochy, náhledu a mezer bez jasného cíle a kontroly výsledku.
Změny tématu testuj v reálném vykreslení, nejen kontrolou CSS nebo zdrojového SVG.
7. Veřejné API, kompatibilita a dokumentace
Veřejné API měň uvážlivě. Před změnou zjisti všechny jeho výskyty v projektu, testech, demo aplikaci a dokumentaci.
Každá změna veřejného chování musí mít odpovídající testy a aktualizovanou dokumentaci.
Zachovávej konzistenci názvů, atributů data-*, cest k assetům a způsobu inicializace.
Dokumentace musí odpovídat skutečnému stavu implementace. Neuváděj plánované funkce jako hotové.
Pokud změna ovlivní použití Texyly ve WordPress rozšíření nebo jiném hostitelském prostředí, výslovně popiš dopad a potřebné navazující úpravy.
Nevkládej do samostatné knihovny závislost na WordPressu. Integrace s WordPressem patří do samostatné adaptační vrstvy.
8. Testování a kontrola změn
Před dokončením změny spusť relevantní kontroly podle aktuálních skriptů v composer.json a package.json. Názvy příkazů vždy nejprve ověř v těchto souborech.
Podle rozsahu změny typicky ověř:
PHPStan (composer stan).
PHP testy (composer test nebo aktuální ekvivalent).
JavaScriptové testy.
TypeScriptovou kontrolu (tsc nebo aktuální skript).
Kontrolu a sestavení assetů.
CI workflow a případné kontroly rozdílu mezi zdroji a sestavenými výstupy.
Pravidla:
Testuj také hraniční a chybové stavy, nejen úspěšný scénář.
Bezpečnostní změny musí mít testy, které prokazují, že omezení nelze obejít klientským vstupem.
Neodstraňuj ani neupravuj test jen proto, aby prošel. Pokud je test chybný, dolož proč a oprav jej věcně.
Po změně zdrojů sestav výstupy předepsaným postupem; ruční editace vygenerovaných souborů není náhrada sestavení.
Pokud některý příkaz nelze spustit, uveď přesný důvod a označ kontrolu jako neprovedenou.
Před commitem zkontroluj git diff, git status a případně git diff --check. Nezahrnuj cizí nebo nesouvisející změny.
9. Git a práce s větvemi
Nikdy nepředpokládej, že pracuješ na main nebo develop; vždy ověř aktuální větev.
Respektuj rozpracované změny uživatele. Nepřepisuj je, nemaž ani nevracej bez výslovného souhlasu.
Nepoužívej destruktivní příkazy (reset --hard, clean -fd, hromadné checkout/restore apod.) bez výslovného souhlasu.
Nevytvářej commit, tag, release ani push, pokud to uživatel výslovně nepožaduje.
Pokud uživatel commit nebo push požaduje, nejprve ověř testy, diff, cílovou větev a obsah změny.
Nepřepisuj historii sdílených větví bez výslovného pokynu.
10. Doporučený pracovní postup agenta
Převzetí úkolu: vlastními slovy stručně vymez cíl a hranice zadání.
Kontrola prostředí: ověř větev, pracovní strom, verze PHP/Node, závislosti a dostupné příkazy.
Průzkum: projdi související implementaci, testy, dokumentaci a relevantní historii.
Plán: stanov minimální soubor změn a způsob ověření.
Provedení: upravuj po malých, logicky oddělených krocích.
Ověření: spusť odpovídající testy a kontroly.
Kontrola diffu: ověř, že změny odpovídají zadání a neobsahují vedlejší zásahy.
Zpráva: uveď změněné soubory, podstatné rozhodnutí, spuštěné kontroly a jejich skutečné výsledky. Uveď také známé limity nebo neprovedené kontroly.
11. Formát závěrečné zprávy
Závěrečná zpráva má být stručná a věcná:
Výsledek: co bylo provedeno, případně proč nebyla změna potřeba.
Změněné soubory: seznam s krátkým vysvětlením.
Ověření: přesné příkazy a výsledek každého z nich.
Rizika / otevřené body: pouze skutečné, dosud nevyřešené záležitosti.
Git: uveď, zda vznikl commit nebo push; pokud ne, nic takového nenaznačuj.
12. Co agent nesmí
Nevydávat domněnky za ověřený stav.
Nepracovat podle zastaralé dokumentace bez kontroly aktuální implementace.
Nepřidávat nové závislosti bez zdůvodnění a souhlasu.
Nesnižovat bezpečnostní omezení kvůli pohodlí nebo průchodu testem.
Neoslabovat PHPStan, TypeScript ani testovací sadu kvůli odstranění chyb.
Neupravovat sestavené soubory ručně místo použití build procesu.
Neměnit veřejné API, formát odpovědí endpointu ani kompatibilitu bez vyhodnocení dopadů.
Neprovádět commit, push, release ani destruktivní Git operace bez výslovného pokynu.
Priorita pravidel: Pokud se pokyn v konkrétním úkolu dostane do rozporu s tímto dokumentem, agent musí rozpor výslovně oznámit. Bezpečnost, ochrana rozpracované práce a výslovné pokyny vlastníka projektu mají přednost před obecným doporučením v tomto souboru.