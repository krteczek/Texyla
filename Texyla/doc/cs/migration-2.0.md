# Migrace z 1.x na 2.0

Texyla 2.0 vychází krátce po 1.0, přesto jde o major verzi. Důvod je
jednoduchý: několik změn je nekompatibilních, takže upgrade nesmí proběhnout
sám při běžném `composer update`. Kdo má v `composer.json` omezení `^1.0`,
zůstane na 1.0.1; na 2.0 přejde jen ten, kdo si omezení vědomě přepíše.

## Co se rozbije

- **JSON kontrakt náhledu je verze 2.** Starý JavaScript s novým endpointem
  ani nový JavaScript se starým endpointem spolu nefungují. Obě strany se
  aktualizují společně příkazem `publish`; ručně upravený endpoint je třeba
  sloučit s novou verzí uloženou vedle jako `*.new`.
- **Limit velikosti je jen jeden.** Samostatný limit délky textu
  (`TEXYLA_MAX_INPUT_LENGTH`) byl zrušen. Jediným limitem endpointu je velikost
  těla požadavku, ve vygenerovaném endpointu výchozích 80 KiB
  (`TEXYLA_MAX_REQUEST_SIZE`). Starší vygenerovaný endpoint, který
  `TEXYLA_MAX_INPUT_LENGTH` definuje, funguje dál — konstanta se jen nečte.
  Velikost databázového pole aplikace si editor hlídá čistě na klientovi přes
  počítadlo bajtů (`$maxBytes` / `data-texyla-max-bytes`), do endpointu se
  neposílá. Po odečtení přenášené konfigurace (u výchozího Texy asi 4 KB)
  zbývá z limitu těla na samotný text zhruba 75 KB: pole o 65535 B se
  obvykle vejde, delší texty ale náhled odmítne. Limit lze zvednout
  (`TEXYLA_MAX_REQUEST_SIZE`), jen spolu s úměrně vyšším `memory_limit`
  (zpracování hustého značkování stojí zhruba 1 MB paměti na 1 KB vstupu).
- **Emotikony mají vlastní serverový soubor.** Mapa emotikonů už není součástí
  přenášené konfigurace. Žije v souboru `texyla-emoticons.json` ve stejném
  externím adresáři jako `texyla-security.json`; endpoint z něj bere mapu pro
  náhled a aplikace tutéž mapu přes `Config::loadEmoticons()` pro vlastní
  render. Klient mapu neposílá a nemůže ji ovlivnit.
- **Výchozí jazyk rozhraní je angličtina.** Bez `data-lang` editor nově mluví
  anglicky místo česky. České weby si `data-lang="cs"` (přes PHP
  `language: 'cs'`) nastaví výslovně.
- **Témata se přejmenovala.** Téma `default` je nově `light`, téma `classic1`
  zaniklo a výchozím tématem je `classic`. Kdo téma nastavoval jménem, musí
  jméno upravit; kdo ho nenastavoval, uvidí nově vzhled `classic` místo
  dřívějšího `default`.
- **Seznam tlačítek je v `toolbar.json`** místo dřívějšího `button-map.json`.
  Soubor se publikuje do cíle a hostitel ho může upravovat.
- **Struktura publikovaných souborů** odpovídá výchozímu cíli `public/texyla/`
  a příkaz `publish` publikuje jen používané ikony. Ručně kopírované assety
  z 1.x je třeba nahradit výstupem příkazu `publish`.
- **Neplatná serverová konfigurace je chyba nasazení.** Existující, ale
  neplatný `texyla-security.json` (stejně jako `texyla-emoticons.json`) už
  endpoint tiše neignoruje — vrátí HTTP 500. Totéž platí pro nepřípustné
  klíče ve stropu, například `htmlOutput` nebo `emoticons`, a pro schéma
  mimo registr `url-schemes.json` v sekci `urlPolicy` stropu.
- **Strukturální meze přenášené konfigurace.** Hodnoty, které by při renderu
  selhaly nebo alokovaly obří paměť, náhled odmítne: `baseIndent` nejvýše
  100 a `hyphenationWordLimit` nejvýše 65535. Hostitelská instance s vyšší
  hodnotou se přes kontrakt nepřenese, i když ji vlastní render aplikace
  zvládne.
- **`urlPolicy` nese seznamy schémat, ne vzory.** Kontrakt má tvar
  `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` a žádný
  klientský regex se na endpointu nespouští. Seznam smí obsahovat jen
  schémata z registru `url-schemes.json` (odkazy `http`, `https`, `ftp`,
  `ftps`, `mailto`, `tel`, `sms`, `geo`; obrázky `http`, `https`). Prázdný
  seznam znamená žádné schéma, takže instance bez nastaveného vzoru
  v náhledu schémata nepustí — nastavte si na instanci vzor seznamu schémat
  (`~https?:|mailto:~A`); `Config::extract()` ho převede na seznam.
  Nepřevoditelný vzor (jiný tvar, schéma mimo registr) dá prázdný seznam
  a varování `unsupported-url-policy`, stránka aplikace nespadne.
  Serverový strop nově nese sekci `"urlPolicy": {"linkSchemes": [...],
  "imageSchemes": [...]}` a klientský seznam se s ní protíná; chybí-li
  sekce, platí dodávaná výchozí schémata (odkazy `http`, `https`, `ftp`,
  `mailto`; obrázky `http`, `https`). Rozšíření nad strop vyžaduje úpravu
  `texyla-security.json` na serveru.

## PHP strana aplikace

Upgrade se netýká jen assetů a endpointu. I PHP kód aplikace, který Texylu
volá, je třeba projít:

- **`Editor::getAttributes()` má nové výchozí téma a nové parametry.**
  Výchozí hodnota parametru `$theme` je nově `'classic'` místo `'default'`.
  Za parametrem `$assetsVersion` přibyly volitelné parametry `$language`,
  `$languageSwitch`, `$toolbar`, `$maxBytes` a `$languages`. Kdo volá metodu
  pozičně až po `$assetsVersion`, nemusí nic měnit; pro češtinu je ale nově
  třeba předat `language: 'cs'`, jinak editor mluví anglicky.
- **Konstruktor `Endpoint` má jiný třetí parametr.** V 1.x byl třetím
  pozičním parametrem serverový strop (`?array $serverConfig`), ve 2.0 je
  třetím parametrem kontext požadavku (`RequestContext $context`) a strop je
  čtvrtý, následovaný mapou emotikonů. Kdo endpoint konstruuje ručně a strop
  předával pozičně, musí přejít na pojmenované argumenty, například
  `new Endpoint(serverConfig: $cap)`. Vygenerovaný endpoint z příkazu
  `publish` to řeší sám. Metoda `render()` získala jen volitelné parametry
  `$serverConfig` a `$emoticons`, stávající volání fungují dál.
- **`SecurityConfiguration::getMaxInputLength()` zanikla** spolu se
  samostatným limitem délky textu. Zůstávají `getMaxRequestSize()` a
  `shouldLogErrors()`.
- **Konstanta `TEXYLA_ENTRY` už není potřeba.** Vstupní guardy interních PHP
  souborů byly odstraněny; ochrana stojí na umístění souborů mimo veřejný
  webroot. Definice konstanty v aplikaci neškodí, ale nic nedělá.
- **Tvar extrahované konfigurace se změnil.** `Config::extract()` nově vrací
  i top-level bloky `urlPolicy` a `htmlOutput` a mapa emotikonů v konfiguraci
  není. Aplikace, která si extrahovanou konfiguraci ukládala nebo ji sama
  skládala, ji musí nechat znovu vygenerovat; ručně skládaná konfigurace ve
  tvaru 1.x náhledem neprojde.
- **Vlastní render aplikace a emotikony.** Aby render aplikace ukazoval tytéž
  emotikony jako náhled, načtěte mapu přes `Config::loadEmoticons()` a
  nastavte ji své instanci Texy. Bez toho se emotikony v aplikaci a náhledu
  mohou lišit.

## Jak upgradovat

1. Aktualizujte balíček:

   ```bash
   composer require texyla/texyla:^2.0
   ```

2. Znovu publikujte assety a endpoint:

   ```bash
   vendor/bin/texyla publish
   ```

   Soubory upravené vámi publish nepřepíše; novou verzi uloží vedle jako
   `*.new`. U endpointu je sloučení povinné, jinak náhled kvůli kontraktu
   verze 2 nepojede.

   Přerušený nebo neúspěšný publish může nechat smíšenou generaci assetů
   (část souborů novou, část starou, manifest původní); jednotlivé soubory
   rozbité nejsou. Spusťte tentýž příkaz znovu se stejnými volbami, vzniklé
   konflikty `*.new` zkontrolujte a sloučte a `--force` použijte až po
   této kontrole — přepíše i vaše úpravy žádaných souborů. Podrobnosti
   v [Publikaci](publish.md).

3. Upravte PHP stranu aplikace podle předchozí části a zkontrolujte
   nastavení, kterých se změny týkají:
   - jazyk rozhraní (`data-lang`), pokud spoléháte na češtinu,
   - jméno tématu, pokud ho nastavujete,
   - vlastní seznam tlačítek — přesuňte ho do `toolbar.json`,
   - emotikony — pokud používáte vlastní mapu, uložte ji do
     `texyla-emoticons.json` a v renderu aplikace ji načtěte přes
     `Config::loadEmoticons()`,
   - limity — pokud jste nastavovali `TEXYLA_MAX_INPUT_LENGTH`, nahraďte ji
     kontrolou velikosti pole v aplikaci, případně počítadlem bajtů editoru,
   - serverové soubory — `texyla-security.json` a `texyla-emoticons.json`
     musí být platné, jinak endpoint vrátí HTTP 500,
   - vlastní tlačítka s ikonami mimo `toolbar.json` — publish kopíruje jen
     používané ikony, další přidejte přepínačem `--icon=NAME`, případně
     publikujte všechny přes `--all-icons`.

4. Ověřte náhled v prohlížeči. `vendor/bin/texyla publish --check` navíc
   ověří, že publikované soubory odpovídají nainstalované verzi.

## Co je nového

Upgrade není jen o nekompatibilitě. Verze 2.0 přináší mimo jiné:

- příkaz `vendor/bin/texyla publish` s manifestem, ochranou upravených
  souborů a publikací jen používaných ikon,
- tři témata `classic`, `light` a `modern` (modern včetně tmavého režimu),
- úplný a věrný přenos konfigurace Texy! 4 na endpoint včetně `urlPolicy`
  a `htmlOutput`, takže náhled odpovídá renderu aplikace,
- lokalizaci rozhraní a jazykové balíčky `lang/<kód>.json` — další jazyk se
  přidá jedním souborem, bez nové verze balíčku,
- počítadlo bajtů podle velikosti databázového pole aplikace,
- řadu oprav z auditů: timeout náhledu, zachování nativní undo historie,
  fokus v dialozích, atomické zápisy při publikaci a další.

Úplný seznam změn je v changelogu.
