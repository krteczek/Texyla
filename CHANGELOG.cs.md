# Changelog

Významné změny projektu Texyla. Changelog byl zaveden až během práce na větvi
`develop`, proto sekce Unreleased shrnuje všechny změny od vydání 1.0.1.

## Unreleased

### Přidáno
- [x] Příkaz `vendor/bin/texyla publish`: zkopíruje JS, CSS, ikony, `toolbar.json` a vygenerovaný endpoint `texyla-endpoint.php` do `public/texyla/` (volitelně jinam přes `--target`), aniž by přepsal soubory upravené uživatelem — upravený soubor zůstane a nová verze se uloží vedle jako `*.new`. Podporuje `--theme`, `--force` a `--check` (jen kontrola aktuálnosti, nic nezapisuje).
- [x] Publish publikuje jen používané ikony (z `toolbar.json`, `required-icons.json` a `--icon=NAME`); klient místo více než tisíce souborů (9,4 MB) dostane kolem 50 (zhruba 0,7 MB). Přepínač `--all-icons` publikuje všechno.
- [x] Motiv classic přešel na SVG ikony z otevřených sad (včetně vlajek jazyků); atribuce třetích stran je v souboru `NOTICE`.
- [x] Demo je celé ve veřejném adresáři `public/texyla/`. Původní `public/index.php`, `public/endpoint.php` a `public/assets/` zanikly; JS, motivy a endpoint do dema dodává publish.
- [x] Volba jazyka uživatelského rozhraní atributem `data-lang` a přepínání jazyka editoru pomocí `data-lang-switch`, včetně lokalizace zpráv editoru.
- [x] Parametry lokalizovaných chybových a varovných zpráv prostřednictvím `params`; `TexylaEditor.addError()` přijímá volitelné `params` a chyby `INVALID_REQUEST` z endpointu se překládají podle `params.reason`. Klient zachovává kompatibilitu se starším polem `syntax`.
- [x] Kompletní přenos konfigurace Texy! 4.0.1 přes textareu na endpoint: celé `config` kromě mapy `emoticons` (včetně `locales`, `headingBalancing` a `headingMoreMeansHigher`), `htmlPolicy`, nový top-level blok `urlPolicy` a celý `htmlOutput` kromě serverové cesty `imageBasePath`. Closure, vlastní syntaxe, passy a renderery se nepřenášejí. Serverový strop kryje `allowedSyntax`, původních osm klíčů `config`, `htmlPolicy` a nově i schémata `urlPolicy` (viz Bezpečnost); emotikony nejsou ani přenášený klíč, ani klíč stropu.
- [x] Emotikony mají jedno serverové místo nastavení: soubor `texyla-emoticons.json` (holá mapa `{":-)": "🙂", ...}`) ve stejném externím adresáři jako `texyla-security.json`, se stejným hledáním (`$configDir` / `TEXYLA_CONFIG_DIR` / dodávaný soubor v balíčku s nativní mapou Texy o 10 klíčích). Endpoint z něj mapu bere pro náhled a aplikace tutéž mapu přes nové veřejné API `Config::loadEmoticons(?string $configDir = null)` pro vlastní render; volitelný parametr `$emoticons` konstruktoru i `render()` endpointu (`null` = načíst ze souboru, `[]` = žádní smajlíci) je symetrický k `$serverConfig`. Klient mapu neposílá a nemůže ji ovlivnit. Prázdná mapa `{}` je legitimní; neplatný existující soubor (špatný JSON, `[]` místo objektu, neřetězcové hodnoty, kanonický číselný klíč, který by PHP změnilo na int – klíče jako `"08"` projdou) je `RuntimeException`, na endpointu HTTP 500, nikdy tichý fallback.
- [x] Počítadlo bajtů v editoru: aplikace předá velikost svého databázového pole parametrem `$maxBytes` metody `Editor::getAttributes()` (nebo atributem `data-texyla-max-bytes`), editor počítá skutečné UTF-8 bajty, ukazuje zbývající místo pod textareou (lokalizovaně) a při překročení jen varuje. Bez limitu se nezobrazuje a do endpointu se neposílá.
- [x] Jazykové balíčky: čeština a angličtina zůstávají zapečené v editoru, další jazyk se přidá souborem `lang/<kód>.json` v publikovaném adresáři (formát `{"format":1,"language":…,"name":…,"strings":{…}}`), ručně i bez publish. `data-lang` přijímá libovolný platný 2–3písmenný kód; seznam pro přepínač určuje nový atribut `data-lang-list` (parametr `$languages` metody `Editor::getAttributes()`), jinak `lang/index.json` generovaný příkazem publish, který publikuje i dodávané balíčky a cizí soubory v `lang/` nemaže. Chybějící klíče balíčku se doplní z angličtiny a selhání načtení balíčku znamená tichý fallback na angličtinu. První dodávaný balíček je slovenština (`lang/sk.json`, úplných 219 klíčů).

### Změněno
- [x] Výchozí jazyk rozhraní editoru bez `data-lang` je nově angličtina (`en`) místo dosavadní češtiny; české weby si `data-lang="cs"` (přes PHP `language: 'cs'`) nastaví výslovně. Angličtina je zároveň fallback pro nenačtený jazykový balíček.
- [x] Komentáře a docblocky v kódu (PHP, TypeScript, testy, build a demo skripty, CSS témat i šablona generovaného endpointu) jsou nově anglicky. Uživatelské texty, lokalizace rozhraní a dvojjazyčná dokumentace se nemění.
- [x] Seznam tlačítek toolbaru je nově v `toolbar.json` (místo `button-map.json`), věrněji podle původní Texyly; soubor se publikuje do cíle a hostitel ho může upravovat.
- [x] Motiv `classic1` byl odstraněn; zůstávají motivy `classic`, `light` a `modern`.
- [x] Téma `default` se přejmenovalo na `light` a `classic` je nově výchozí téma; `light` a `modern` mají vlastní Tabler SVG ikony (MIT) a vlajky, `modern` v tmavém režimu ikony invertuje.
- [x] Endpoint důsledně kontroluje metodu požadavku, typ obsahu a velikost těla.
- [x] JSON kontrakt endpointu je nově verze 2 (PHP i JS); starý JS a nový endpoint, ani nový JS a starý endpoint, spolu nefungují – `publish` aktualizuje obojí spolu, upravený endpoint je ale třeba sloučit z `*.new`.
- [x] Názvy HTML tagů a atributů se při omezení serverovým stropem porovnávají bez ohledu na velikost písmen.
- [x] Odstraněny vstupní guardy `TEXYLA_ENTRY`; ochrana interních PHP souborů je založena na jejich umístění mimo veřejný webroot.
- [x] Dokumentace API, konfigurace, bezpečnostního modelu a JSON kontraktu aktualizována, včetně JavaScriptového API a `destroy()` v `api.md`; README uvádí, že balíček je na Packagistu.

### Opraveno
- [x] `Config::extract()` normalizuje nativní tvary `allowedTags` Texy (seznamový prvek a klíč `'*'` globálních atributů), takže i výchozí `new Texy()` vyrobí konfiguraci, kterou editor a endpoint přijmou; totéž platí pro strop opsaný z instance. `Config::apply()` už znovu nepovolí vlastní syntaxe hostitele, které v konfiguraci nejsou. Platné `htmlPolicy: {}` s výchozím stropem už nevrací 422.
- [x] Publish odmítá nekanonické klíče manifestu (např. `./texyla.js`), takže podstrčený manifest nemůže smazat právě publikované soubory; nesprávné typy cest (adresář místo souboru, cíl jako soubor) zastaví publikaci i `--check` kódem 2 před prvním zápisem a selhané mazání evidovaného souboru je chyba, záznam v manifestu zůstane.
- [x] Dialog po odpojení wrapperu hostitelem a `destroy()` už nekrade Tab a Escape celé stránce. Toolbar needituje `readonly`/`disabled` textareu (akční tlačítka jsou deaktivovaná, po odemčení se sama aktivují) a akce respektují `maxlength` oříznutím vkládaného textu.
- [x] Publish na Windows zachovává UNC síťové cesty (`\\server\share\…`) cíle i projektu místo jejich tichého přepisu na lokální cestu; vygenerovaný endpoint odkazuje na autoload relativně v rámci téhož sdílení, jinak absolutně. Klient ověřuje vztah HTTP statusu a obsahu odpovědi endpointu (200/422 nesou `success: true` a HTML, 422 navíc chyby konfigurace; ostatní statusy `success: false` a `html: null`) a nesouhlasnou odpověď odmítne jako porušení kontraktu. Ukázka endpointu v README má správnou cestu k autoloadu a vysvětluje, že endpoint vytváří `publish`.
- [x] Publish odmítne i kořen souborového systému (na Windows kořen disku) jako cílový adresář; dřív kontrola zakázaných umístění kořen nepoznala jako adresář obsahující `vendor/` a knihovnu. Rychlý příklad v README a dokumentaci používá cesty odpovídající výchozí publikaci do `public/texyla/` (`/texyla/texyla-endpoint.php`, `/texyla/texyla.js`) a atribuce SVG remaku Silk v `NOTICE` výslovně uvádí Marka Jamese a odkaz na CC BY 4.0.
- [x] Klient odmítne odpověď endpointu, kde `success` a `html` nesouhlasí s kontraktem (`success: true` bez řetězcového `html`, `success: false` s HTML), místo aby zobrazil prázdný náhled.
- [x] Vygenerovaný endpoint definuje konstanty `TEXYLA_MAX_REQUEST_SIZE` a `TEXYLA_LOG_ERRORS` jen tehdy, když ještě nejsou definované; předdefinování ve vstupním skriptu aplikace už nevyvolá warning a hodnoty zůstanou zachovány.
- [x] Timeout náhledu i při pomalém čtení těla odpovědi hlásí `ENDPOINT_TIMEOUT`, ne neplatný JSON; kontrola docrootu odmítá symbolické odkazy; validace dialogů kontroluje i maximální hodnotu číselných polí.
- [x] Publish běží pod výhradním zámkem mimo cílový adresář (deterministický název v systémovém dočasném adresáři): souběžná publikace do téhož cíle selže hned a `publish --check` bere tentýž zámek sdíleně, takže počká na běžící publikaci a v cíli přitom nic nevytváří ani nemění, a to i při první publikaci.
- [x] Publish nezapisuje ani nemaže přes symlinky, nepřepisuje ani nemaže cizí `*.new` soubory a zapisuje atomicky (dočasný soubor + přejmenování, manifest poslední), takže přerušení nenechá rozbitý soubor a další publikace si manifest sama srovná. Při selhání přejmenování na Windows se původní soubor přesouvá do zálohy a vrací zpět, takže nemůže zmizet; dočasné soubory po přerušené publikaci se po hodině uklízejí a zálohy se hlásí varováním.
- [x] Endpoint odmítne `texyConfig` zapsané jako JSON pole (`[]`, `["…"]`) chybou 400; kontrakt vyžaduje objekt.
- [x] Konfigurace zabezpečení zapsaná jako JSON pole (`[]`, `"serverConfig": []`) se už neslije s prázdným objektem a je odmítnuta jako neplatná, místo aby tiše znamenala „žádný strop".
- [x] Neplatné hodnoty serverového stropu se už tiše neignorují: booleovské položky `config` musí být boolean (ne 0/1), `config.locale` musí existovat v Texy a `htmlPolicy` se validuje vždy, i když ji klient neposlal. Neplatný strop je chyba nasazení (HTTP 500), jak slibuje dokumentace.
- [x] Serverové hodnoty `config` se vynucují i tehdy, když klient blok `config` vynechá nebo pošle neplatně; dřív šlo vynucení obejít vynecháním bloku.
- [x] Validace hodnot `locale`, `headingIdPrefix` a `hyphenationWordLimit` a sémantika prázdného řetězce při omezování HTML atributů.
- [x] Klient odmítá odpovědi endpointu s nepodporovanou verzí JSON kontraktu; podporovaná je pouze verze 2.
- [x] Strukturální validace konfigurace je sjednocená mezi PHP a JS a nepřidává vlastní policy limity; výjimkami jsou jen meze chránící server před klientskou hodnotou (`baseIndent` nejvýše 100 jako vlastní ochrana endpointu Texyly inspirovaná MaxIndent Texy, `hyphenationWordLimit` nejvýše 65535 podle limitu PCRE2 kvantifikátoru). JSON objekt se nezaměňuje se seznamem ani při číselných klíčích (`{"0": …}` není seznam) a názvy značek v `allowedTags` se ověřují na obou stranách. Hlavní bloky konfigurace musí být objekty (prázdné `[]` se odmítá jako v JS).
- [x] Náhled už neuvězní uživatele: požadavek na endpoint má timeout 15 sekund, během načítání jde tlačítkem zpět do editoru, opakovaný náhled neduplikuje stejné zprávy a strukturované zprávy endpointu se zobrazují i při HTTP chybách.
- [x] Modální dialogy drží fokus uvnitř (Tab cyklí jen mezi prvky dialogu) a Escape je zavře, i když fokus uteče ven.
- [x] Úpravy z toolbaru a dialogů vysílají událost `input` a zachovávají nativní undo historii prohlížeče.
- [x] Blokové dialogy (blok kódu, div, HTML, text, komentář) nahradí označený text místo toho, aby ho v dokumentu duplikovaly.
- [x] `destroy()` při otevřeném náhledu obnoví původní stav `hidden` textarey místo toho, aby ji nechal skrytou.

### Bezpečnost
- [x] `urlPolicy` nese seznamy schémat, ne vzory: kontrakt má tvar `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` a žádný klientský regex se na endpointu nespouští, takže klient nemůže obejít omezení schémat ani endpoint zatížit katastrofickým regexem (ReDoS). Seznam smí obsahovat jen schémata ze sdíleného registru `Texyla/config/url-schemes.json` (odkazy `http`, `https`, `ftp`, `ftps`, `mailto`, `tel`, `sms`, `geo`; obrázky `http`, `https`); prázdný seznam znamená žádné schéma (relativní URL dál procházejí). Vzor hostitelské instance převádí na seznam `Config::extract()` na důvěryhodné straně (včetně zkratky `https?:`); nepřevoditelný vzor dá prázdný seznam a varování `unsupported-url-policy`, stránka aplikace nespadne. Serverový strop nově nese sekci `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` v `texyla-security.json` a klientský seznam se s ní protíná – klient zužuje vždy, rozšiřuje jen po strop serveru a zúžení se hlásí varováním `SERVER_RESTRICTED_URL_POLICY`. Chybějící sekce stropu znamená dodávaná výchozí schémata (odkazy `http`, `https`, `ftp`, `mailto`; obrázky `http`, `https`), která nese i dodávaný soubor stropu; schéma mimo registr v souboru stropu je neplatný strop (HTTP 500).
- [x] Jediný limit velikosti endpointu je tělo požadavku, ve vygenerovaném endpointu výchozí 160 KiB = 163840 B (`TEXYLA_MAX_REQUEST_SIZE`). Samostatný limit délky textu je zrušen: `TEXYLA_MAX_INPUT_LENGTH` se nevyžaduje ani nečte (starší vygenerovaný endpoint s její definicí funguje dál) a kód `INPUT_TOO_LARGE` už nevzniká.
- [x] Chybové odpovědi endpointu neodhalují interní podrobnosti výjimek.

### Interní změny
- [x] `Config.php` rozdělen na fasádu a interní třídy (`ConfigApplier`, `ConfigExtractor`, `ConfigLoader`, `ConfigMessages`, `ServerCap`, `TexyConfigRules`); práce s HTTP požadavkem a odpovědí oddělena do samostatných komponent.
- [x] php-cs-fixer jako součást `composer check` (skripty `composer cs` a `cs:fix`), `.editorconfig` a `AGENTS.md` s pokyny pro práci na repozitáři.
- [x] Rozšířené testy PHP endpointu i JavaScriptové části, integrační test celého toku lokalizované zprávy (společná fixtura pro PHP endpoint i editor), testy skutečných selhání Publisheru injekcí chyb a rozšířené kontroly distribučního balíčku.

### Plánováno
- [ ] Upravit generování distribučního balíčku tak, aby obsahoval veřejné soubory v této struktuře:
  - `/public/texyla/endpoints.php`
  - `/public/texyla/index.php` (demo)
  - `/public/texyla/assets/templates/<balíček>/template.css`
  - `/public/texyla/assets/texyla.js`
  - `/public/texyla/CHANGELOG.<jazyk>.md`
