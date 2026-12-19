# Changelog

V tomto souboru jsou průběžně zaznamenávány významné změny projektu Texyla.
Jde o pomocnou pracovní verzi pro přípravu webu; obsah bude později nahrazen
aktuálním changelogem z repozitáře Texyla.

## Unreleased

### Přidáno
- [x] `php bin/texyla publish` publikuje jen používané ikony (z `toolbar.json`, `required-icons.json` a `--icon=NAME`); klient místo více než tisíce souborů (9,4 MB) dostane kolem 50 (zhruba 0,7 MB). Přepínač `--all-icons` publikuje všechno.
- [x] Demo je celé ve veřejném adresáři `public/texyla/`. Původní `public/index.php`, `public/endpoint.php` a `public/assets/` zanikly, takže repozitář nic mimo vlastní adresář nezapisuje; JS, motivy a endpoint do dema dodává `php bin/texyla publish`.
- [x] Příkaz `vendor/bin/texyla publish`: zkopíruje JS, CSS, ikony a vygenerovaný endpoint `texyla-endpoint.php` do `public/texyla/`, aniž by přepsal soubory upravené uživatelem.
- [x] Podpora volby jazyka uživatelského rozhraní pomocí atributu `data-lang`.
- [x] Možnost přepínání jazyka editoru pomocí `data-lang-switch`.
- [x] Lokalizace zpráv editoru podle zvoleného jazyka.
- [x] Parametry lokalizovaných chybových a varovných zpráv prostřednictvím `params`.
- [x] `TexylaEditor.addError()` přijímá volitelné `params` a chyby `INVALID_REQUEST` z endpointu se překládají podle `params.reason`.
- [x] Názvy HTML tagů a atributů se při omezení serverovým stropem porovnávají bez ohledu na velikost písmen.
- [x] Rozšířené testy PHP endpointu a JavaScriptové části editoru.
- [x] Oddělení práce s HTTP požadavkem a odpovědí do samostatných komponent.

### Změněno
- [x] Zpřísněna validace požadavků na PHP endpointu.
- [x] Endpoint důsledně kontroluje metodu požadavku, typ obsahu, velikost těla a délku vstupního textu.
- [x] Sjednocena struktura zpráv endpointu na `messages.error` a `messages.warning`.
- [x] Zpřesněno načítání a použití serverové konfigurace.
- [x] Vylepšeno zpracování chyb a volitelné serverové logování interních chyb.
- [x] Vylepšen životní cyklus instancí editoru a rušení neaktuálních požadavků náhledu.
- [x] Aktualizována dokumentace API, konfigurace, bezpečnostního modelu a JSON kontraktu.
- [x] Klient zpracovává parametry zpráv a používá je při lokalizaci; zachována kompatibilita se starším polem `syntax`.

### Opraveno
- [x] Zámek publikace se přesunul mimo cílový adresář (deterministický název v systémovém dočasném adresáři); `publish --check` tak používá stejný zámek jako publikace, ale v cíli nic nevytváří ani nemění, a to i při první publikaci.
- [x] Endpoint odmítne `texyConfig` zapsané jako JSON pole (`[]`, `["…"]`) chybou 400; kontrakt vyžaduje objekt.
- [x] Publisher drží po celou publikaci výhradní zámek (`.texyla-publish.lock` v cíli); souběžná publikace do téhož cíle selže hned místo vzájemného přepisování.
- [x] Integrační test celého toku lokalizované zprávy (společná fixtura pro PHP endpoint i editor) a dokumentace JavaScriptového API včetně `destroy()` v `api.md`.
- [x] Konfigurace zabezpečení zapsaná jako JSON pole (`[]`, `"serverConfig": []`) se už neslije s prázdným objektem a je odmítnuta jako neplatná, místo aby tiše znamenala „žádný strop".
- [x] Publisher: při selhání přejmenování na Windows se původní soubor přesouvá do zálohy a při dalším selhání se vrací zpět, takže nemůže zmizet; dočasné soubory po přerušené publikaci se po hodině uklízejí a zálohy se hlásí varováním.
- [x] Neplatné hodnoty serverového stropu se už tiše neignorují: booleovské položky `config` musí být boolean (ne 0/1), `config.locale` musí existovat v Texy a `htmlPolicy` se validuje vždy, i když ji klient neposlal. Neplatný strop je chyba nasazení (HTTP 500), jak slibuje dokumentace.
- [x] Modální dialogy drží fokus uvnitř (Tab cyklí jen mezi prvky dialogu) a Escape je zavře, i když fokus uteče ven.
- [x] Publish už nezapisuje ani nemaže přes symlinky, nepřepisuje ani nemaže cizí `*.new` soubory a zapisuje atomicky, takže přerušení nenechá rozbitý soubor.
- [x] Náhled už neuvězní uživatele: požadavek na endpoint má timeout 15 sekund, během načítání jde tlačítkem zpět do editoru, opakovaný náhled neduplikuje stejné zprávy a strukturované zprávy endpointu se zobrazují i při HTTP chybách.
- [x] Klient odmítá odpovědi endpointu s nepodporovanou verzí JSON kontraktu; podporovaná je pouze verze 1.
- [x] Serverové hodnoty `config` se vynucují i tehdy, když klient blok `config` vynechá nebo pošle neplatně; dřív šlo vynucení obejít vynecháním bloku.
- [x] Úpravy z toolbaru a dialogů vysílají událost `input` a zachovávají nativní undo historii prohlížeče.
- [x] Blokové dialogy (blok kódu, div, HTML, text, komentář) nahradí označený text místo toho, aby ho v dokumentu duplikovaly.
- [x] `destroy()` při otevřeném náhledu obnoví původní stav `hidden` textarey místo toho, aby ji nechal skrytou.
- [x] Opravena sémantika prázdného řetězce při omezování HTML atributů.
- [x] Doplněna validace hodnot `locale`, `headingIdPrefix` a `hyphenationWordLimit`.
- [x] Opravena metoda `getServerConfig()` v endpointu.
- [x] Sladěna dokumentace s aktuálním konstruktorovým API endpointu.
- [x] Odstraněny vstupní guardy `TEXYLA_ENTRY`; ochrana interních PHP souborů je založena na jejich umístění mimo veřejný webroot.
- [x] Optimalizováno načítání bezpečnostních konstant.

### Bezpečnost
- [x] Zpřísněna kontrola velikosti HTTP požadavků a délky vstupního textu.
- [x] Chybové odpovědi endpointu neodhalují interní podrobnosti výjimek.
- [x] Serverové bezpečnostní limity se načítají z hostitelské konfigurace.

### Interní změny
- [x] Rozšířeny kontroly distribučního balíčku a automatické testy.
- [x] Generované soubory v `public/assets` se neukládají do Gitu.

### Plánováno
- [ ] Upravit generování distribučního balíčku tak, aby obsahoval veřejné soubory v této struktuře:
  - `/public/texyla/endpoints.php`
  - `/public/texyla/index.php` (demo)
  - `/public/texyla/assets/templates/<balíček>/template.css`
  - `/public/texyla/assets/texyla.js`
  - `/public/texyla/CHANGELOG.<jazyk>.md`
