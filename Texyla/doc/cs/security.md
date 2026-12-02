
# Bezpečnost Texyly

## 1. Účel a odpovědnost

Texyla je editor textu založený na syntaxi Texy 4.

Jejím úkolem je umožnit uživateli upravovat text a zobrazovat jeho průběžný náhled. Texyla není systém pro ukládání, správu ani publikování obsahu.

Bezpečnostní odpovědnost je rozdělena mezi Texylu, Texy a hostitelskou aplikaci.

### Texyla

Texyla zajišťuje:

- uživatelské rozhraní editoru,
- práci s textem v textarea,
- načítání a kontrolu konfigurace editoru,
- předávání textu k vytvoření náhledu,
- zobrazení výsledku náhledu.

Texyla sama neurčuje, zda je obsah vhodný pro publikování.

### Texy

Texy zpracovává vstupní text podle své konfigurace.

Konfigurace Texy určuje, které syntaxe jsou povolené a jak se zpracovávají HTML prvky.

Texyla nesmí považovat uživatelský text za důvěryhodný pouze proto, že prošel editorem.

### Hostitelská aplikace

Hostitelská aplikace odpovídá za:

- oprávnění uživatele upravovat obsah,
- ukládání obsahu,
- rozhodnutí, zda a kde bude obsah publikován,
- bezpečné produkční vykreslení obsahu,
- ochranu svých databázových a aplikačních rozhraní.

## 2. Ukládání obsahu

Texyla sama obsah neukládá do databáze ani do jiného trvalého úložiště.

Upravený text zůstává obsahem textarea.

Pokud hostitelská aplikace obsah ukládá, ukládá text z textarea prostřednictvím vlastního ukládacího mechanismu.

Výsledek náhledu není určen k ukládání jako náhrada původního textu.

Hostitelská aplikace musí zachovat rozdíl mezi:

- zdrojovým textem určeným k úpravám,
- dočasným HTML výsledkem náhledu,
- produkčně vykresleným obsahem.

## 3. Náhled (Preview)

Náhled je dočasný výsledek zpracování textu pomocí Texy.

Slouží pouze k vizuální kontrole obsahu během editace.

Náhled:

- není produkčním vykreslením,
- není důkazem, že je obsah bezpečný pro publikování,
- není určen jako uložená podoba obsahu,
- nesmí nahrazovat bezpečnostní kontrolu hostitelské aplikace.

Hostitelská aplikace nesmí automaticky považovat HTML z náhledu za důvěryhodný produkční obsah.

Produkční zpracování musí probíhat samostatně podle bezpečnostní politiky hostitelské aplikace.

## 4. Konfigurace syntaxí

Texyla používá registr známých syntaxí:

`Texyla/config/valid-syntax-keys.json`

Tento soubor je společným zdrojem identifikátorů syntaxí pro PHP a TypeScript.

PHP při extrakci konfigurace z Texy:

1. Zjistí, které syntaxe jsou v instanci Texy povolené.
2. Porovná je s registrem známých syntaxí.
3. Neznámé syntaxe vyřadí.
4. O neznámých syntaxích vytvoří varování `unknown-syntax`.

TypeScript při načítání konfigurace:

1. Zkontroluje strukturu seznamu `allowedSyntax`.
2. Porovná každou položku se stejným registrem.
3. Odmítne neznámé identifikátory.
4. Odmítne duplicitní identifikátory.

Neznámá syntaxe se nesmí tiše přijmout.

Při aplikaci konfigurace na Texy PHP rovněž odmítá syntaxe, které nejsou v registru.

## 5. HTML policy

HTML policy určuje, které HTML značky, atributy, třídy a styly může Texy zpracovávat.

Výchozí nastavení musí být restriktivní.

Povolení HTML prvků musí být výslovné a musí vycházet z konfigurace hostitelské aplikace.

Samotná existence HTML policy v konfiguraci neznamená, že je výsledný HTML obsah bezpečný pro libovolné použití.

Hostitelská aplikace odpovídá za to, že konfigurace odpovídá jejímu způsobu použití a bezpečnostním požadavkům.

## 6. Validace konfigurace

Konfigurace předaná JavaScriptové části editoru je nedůvěryhodný vstup.

TypeScript proto kontroluje:

- přítomnost všech povinných částí payloadu,
- správné datové typy,
- přesnou strukturu objektů,
- povolené identifikátory syntaxí,
- duplicity syntaxí,
- strukturu varování,
- vnořené hodnoty HTML policy.

Neplatná konfigurace způsobí chybu inicializace.

Texyla nesmí neplatnou konfiguraci tiše nahradit výchozími hodnotami.

## 7. Produkční vykreslení

Hostitelská aplikace nesmí používat výsledek Preview jako automaticky důvěryhodný produkční HTML výstup.

Produkční vykreslení zajišťuje hostitelská aplikace sama.

Musí při něm použít vlastní konfiguraci Texy a bezpečnostní pravidla odpovídající konkrétnímu kontextu publikování.

Odpovědnost za bezpečné zobrazení obsahu na veřejné stránce zůstává na hostitelské aplikaci.

## 8. Shrnutí bezpečnostních hranic

| Oblast | Odpovědnost |
|---|---|
| Editace textu | Texyla |
| Kontrola konfigurace editoru | Texyla |
| Zpracování syntaxe Texy | Texy |
| Dočasný náhled | Texyla + Texy |
| Ukládání zdrojového textu | Hostitelská aplikace |
| Oprávnění uživatelů | Hostitelská aplikace |
| Produkční vykreslení | Hostitelská aplikace |
| Bezpečnost publikovaného obsahu | Hostitelská aplikace |

Texyla je nástroj pro editaci. Není náhradou bezpečnostních mechanismů hostitelské aplikace.
