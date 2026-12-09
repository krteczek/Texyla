# Changelog

V tomto souboru jsou průběžně zaznamenávány významné změny projektu Texyla.
Jde o pomocnou pracovní verzi pro přípravu webu; obsah bude později nahrazen
aktuálním changelogem z repozitáře Texyla.

## Unreleased

### Přidáno
- Podpora volby jazyka uživatelského rozhraní pomocí atributu `data-lang`.
- Možnost přepínání jazyka editoru pomocí `data-lang-switch`.
- Lokalizace zpráv editoru podle zvoleného jazyka.
- Rozšířené testy PHP endpointu a JavaScriptové části editoru.
- Oddělení práce s HTTP požadavkem a odpovědí do samostatných komponent.

### Změněno
- Zpřísněna validace požadavků na PHP endpointu.
- Endpoint důsledně kontroluje metodu požadavku, typ obsahu, velikost těla a délku vstupního textu.
- Sjednocena struktura zpráv endpointu na `messages.error` a `messages.warning`.
- Zpřesněno načítání a použití serverové konfigurace.
- Vylepšeno zpracování chyb a volitelné serverové logování interních chyb.
- Vylepšen životní cyklus instancí editoru a rušení neaktuálních požadavků náhledu.
- Aktualizována dokumentace API, konfigurace, bezpečnostního modelu a JSON kontraktu.

### Opraveno
- Opravena sémantika prázdného řetězce při omezování HTML atributů.
- Doplněna validace hodnot `locale`, `headingIdPrefix` a `hyphenationWordLimit`.
- Opravena metoda `getServerConfig()` v endpointu.
- Sladěna dokumentace s aktuálním konstruktorovým API endpointu.
- Odstraněny vstupní guardy `TEXYLA_ENTRY`; ochrana interních PHP souborů je založena na jejich umístění mimo veřejný webroot.
- Optimalizováno načítání bezpečnostních konstant.

### Bezpečnost
- Zpřísněna kontrola velikosti HTTP požadavků a délky vstupního textu.
- Chybové odpovědi endpointu neodhalují interní podrobnosti výjimek.
- Serverové bezpečnostní limity se načítají z hostitelské konfigurace.

### Interní změny
- Rozšířeny kontroly distribučního balíčku a automatické testy.
- Generované soubory v `public/assets` se neukládají do Gitu.
