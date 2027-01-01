# Publikace do veřejného adresáře

Texyla se instaluje přes Composer, ale část knihovny musí být dostupná z webu: JavaScript, obrázek `texyla.png`, nastavení toolbaru `toolbar.json`, jazykové balíčky v `lang/`, CSS motivů, ikony, vlajky a obrázky motivů a **endpoint**, na který se editor připojuje kvůli náhledu. Zkopírujete je jedním příkazem:

```bash
vendor/bin/texyla publish
```

Bez voleb se všechno zapíše do **vlastního adresáře `public/texyla/`** vedle `vendor/`. Tato záruka ale platí jen pro výchozí cíl: s `--target` příkaz zapisuje do adresáře, který určíte — například `--target=public` spuštěné z kořene aplikace zapíše soubory přímo do `public/`, ne do `public/texyla/`. Zakázaný je jen cíl, který obsahuje `vendor/` nebo adresář knihovny, anebo je uvnitř nich. Kromě souborů v cíli příkaz vytváří ještě soubor zámku v systémovém dočasném adresáři (viz „Zámek a atomicita“ níže).

## Co vznikne

```
public/texyla/
├── texyla.js                 JavaScript editoru (bez odkazu na source mapu)
├── texyla.png
├── assets/                  ikona a banner Texyly (SVG a PNG) pro web
├── toolbar.json              nastavení toolbaru (můžete ho upravit)
├── lang/<kód>.json           jazykové balíčky dodávané s knihovnou
├── lang/index.json           seznam jazyků pro přepínač (generuje publish)
├── themes/<motiv>/…          CSS, používané ikony, vlajky a obrázky motivů
├── texyla-endpoint.php       endpoint pro AJAX náhled
└── .texyla-manifest.json     otisky souborů (pro bezpečné aktualizace)
```

Endpoint se vygeneruje se správnou cestou k `vendor/autoload.php` podle toho, kam publikujete, a s výchozím limitem těla požadavku 80 KiB = 81920 B (`TEXYLA_MAX_REQUEST_SIZE`). Limit a nastavení stropu (`TEXYLA_*`) si v něm upravíte přímo. Dřívější konstanta `TEXYLA_MAX_INPUT_LENGTH` se už negeneruje ani nepoužívá; ve starším upraveném endpointu ji můžete odstranit, její definice ale ničemu nevadí. Publikovaná kopie `texyla.js` nemá na konci komentář `//# sourceMappingURL=…`, protože source mapa se nepublikuje.

V šabloně editoru pak uvedete:

```php
$attributes = (new Texyla\Editor())->getAttributes(
    $texy,
    '/texyla/texyla-endpoint.php',  // adresa endpointu
    assetsBaseUrl: '/texyla',       // kde leží texyla.js, themes/ a lang/
);
```

## Možnosti

| Přepínač | Význam |
| --- | --- |
| `--target=DIR` nebo `--target DIR` | cílový adresář (výchozí `public/texyla` vedle `vendor/`) |
| `--theme=NAME` | publikovat jen tento motiv; lze opakovat (výchozí všechny: `classic`, `light`, `modern`) |
| `--icon=NAME` | publikovat navíc tuto ikonu (např. `--icon=Cup`); lze opakovat |
| `--all-icons` | publikovat všechny ikony vybraných motivů, ne jen používané |
| `--force` | přepsat i soubory, které jste upravili |
| `--check` | v cíli nic nezapisovat; návratový kód 1, když jsou soubory neaktuální |
| `--help`, `-h` | vypsat nápovědu a skončit s kódem 0 |

Totéž platí pro `--theme NAME` a `--icon NAME` s mezerou. `--theme` a `--icon` se při opakování sčítají, u opakovaného `--target` vyhraje poslední hodnota.

Výchozí cíl vyžaduje, aby adresář `public/` vedle `vendor/` už existoval; jinak příkaz skončí s kódem 2 a odkáže na `--target=DIR` (podadresář `texyla/` si pak vytvoří sám). Relativní `--target` se vyhodnocuje vůči aktuálnímu pracovnímu adresáři (CWD), ne vůči `vendor/` ani kořenu aplikace — v automatizaci proto spouštějte příkaz ze známého adresáře, nebo použijte absolutní cestu. Na Windows může být cíl i projekt (`vendor/`) na UNC síťové cestě (`\\server\share\…`); prefix sdílení se zachovává a vygenerovaný endpoint odkazuje na autoload relativně v rámci téhož sdílení, jinak absolutní cestou.

Symlink samotného cíle (nebo jeho existující části) se následuje: zapisuje se do rozřešeného adresáře a zákaz `vendor/`/knihovny se posuzuje na skutečné cestě po rozřešení symlinků. Naproti tomu symlink uvnitř cíle na cestě žádaného souboru (včetně samotného souboru, manifestu, `toolbar.json` v cíli nebo cesty `*.new`) publikaci zastaví s kódem 2, ještě než se v cíli cokoli zapíše. Výjimkou je zaniklý evidovaný soubor nahrazený symlinkem: ten se ponechá (ohlásí se jako „kept“), cíl odkazu se nečte ani nemaže a publikace skončí s kódem 0. Symlink adresáře na cestě mazaného souboru ale publikaci zastaví stejně jako u žádaného souboru.

Totéž platí pro nesprávné typy cest: adresář na místě žádaného souboru, manifestu nebo konfliktního `*.new`, soubor na místě adresáře, anebo cíl, který existuje a není adresář, publikaci zastaví s kódem 2 ještě před prvním zápisem (i v režimu `--check`). Nekanonické klíče v manifestu (například `./texyla.js`) se zahazují a manifest se přepíše do kanonického tvaru, takže podstrčený klíč nemůže smazat právě publikované soubory. Když se evidovaný soubor nepodaří smazat, publikace skončí chybou a záznam v manifestu zůstane, takže se mazání při další publikaci zopakuje.

## Jazykové balíčky

Čeština a angličtina jsou zapečené v editoru a soubor nepotřebují. Další
jazyky dodávané s knihovnou publikuje příkaz jako `lang/<kód>.json`
a zároveň generuje `lang/index.json` se seznamem dostupných jazyků
(zapečených `cs`/`en` i publikovaných balíčků), ze kterého přepínač jazyka
bere seznam, když aplikace nenastaví `data-lang-list` (parametr
`$languages`, viz [Veřejné API](api.md)). Přepínač pro výběr jazyků příkaz
nemá — publikují se všechny dodávané balíčky.

Vlastní jazyk si lze přidat i ručně, bez publish: soubor
`lang/<kód>.json` v cílovém adresáři (formát popisuje
[Editor](editor.md)) a kód uvedený v `data-lang-list`. Publish takový cizí
soubor v `lang/` nemaže ani nepřepisuje, stejně jako ostatní cizí soubory
v cíli. Když později tentýž jazyk začne dodávat knihovna, leží cizí soubor
přímo na cestě žádaného souboru a chová se jako vaše úprava: bez `--force`
vznikne konflikt a nová verze se uloží jako `lang/<kód>.json.new`.

Totéž platí pro upravený publikovaný balíček: publish ho nepřepíše, novou
verzi uloží vedle jako `*.new` a editor dál čte původní soubor; `*.new`
ignoruje. Až úpravy sloučíte, vlastní neupravený `*.new` při další
publikaci zmizí podle obecných pravidel níže. Jazykové balíčky jsou veřejné
soubory — nepatří do nich nic tajného.

## Ikony

Motiv `classic` obsahuje stovky ikon, ale panel jich používá jen několik desítek. Příkaz proto publikuje **jen ikony, které se opravdu používají**:

- ikony z `toolbar.json` (z toho v cíli, pokud jste ho upravili, i z toho, který dodává knihovna),
- ikony, na které odkazuje přímo kód editoru (`Texyla/config/required-icons.json`, např. `Error` nebo nadpisy),
- ikony z `--icon=NAME`.

„Používané“ znamená všechny ikony uvedené v obou `toolbar.json`, tedy i ikony tlačítek, která jste v cílovém `toolbar.json` vypnuli (`enabled: false`) nebo odstranili — dokud je tlačítko v `toolbar.json` knihovny, jeho ikona se publikuje dál.

Vlajky jazyků a obrázky motivu se publikují vždy (u vybraných motivů). Díky tomu má běžná instalace kolem 50 souborů místo více než tisíce. Chcete-li jinou ikonu, nejspolehlivější je změnit `icon` v `toolbar.json` (trvale se zachová). S `--all-icons` se publikují všechny ikony, ale jen z vybraných motivů — nevybrané motivy se tím nepřidají.

Validace se liší podle zdroje:

- Neznámý `--theme` i neznámý `--icon` skončí s kódem 2. Dostupné motivy jsou `classic`, `light` a `modern`.
- `--icon` bere jen holý název a hledá soubor `icons-svg/NAME.svg` v publikovaných (vybraných) motivech. `--icon=Cup` tedy najde `icons-svg/Cup.svg`, zatímco `--icon=Cup.svg` hledá `icons-svg/Cup.svg.svg` a selže; stejně tak ikona, která existuje jen v nevybraném motivu (např. `--theme=light --icon=Cup`, protože `Cup.svg` má jen `classic`).
- Ikona uvedená v `toolbar.json` se naopak **nevaliduje**: překlep nebo neexistující ikona žádnou chybu ani varování nevyvolá, soubor se prostě nepublikuje a v editoru bude chybět.

## Volby se nepamatují

Žádná volba se neukládá — ani do manifestu. Při každé publikaci i kontrole musíte zopakovat stejné `--target`, `--theme`, `--icon` i `--all-icons`. Užší volba než minule odstraní dříve publikované soubory, které už nejsou žádané (pokud jste je neupravili): publikace bez `--icon` smaže dříve přidanou ikonu, `--theme=classic` po publikaci všech motivů smaže `light` a `modern` a publikace bez `--all-icons` smaže nepoužívané ikony. Jiný `--target` je jiný adresář; starý cíl zůstane nedotčený.

Proto v CI nestačí holé `publish --check`, pokud jste publikovali s volbami: kontrola bez nich porovnává proti jiné sadě souborů a ohlásí rozdíly (kód 1), i když je cíl přesně takový, jaký jste publikovali. Do CI patří tentýž příkaz včetně voleb, jen s `--check` navíc.

## Jak se chrání vaše úpravy

Manifest `.texyla-manifest.json` je jediný zdroj pravdy o tom, co Texyla do cíle zapsala: eviduje otisky (SHA-256) publikovaných souborů a vlastních konfliktů `*.new`. Z dříve publikovaných souborů se mažou jen evidované, které už nejsou žádané a jejichž otisk se nezměnil. Cizí soubory v cíli, které nejsou žádané, se nemažou a cizí `*.new` se nepřepisují ani nemažou, a to ani s `--force` (jedinou výjimkou je úklid starých `*.tmp-*` níže). Cizí soubor ležící přímo na cestě žádaného souboru se chová jako vaše úprava: bez `--force` vznikne konflikt, s `--force` se přepíše.

Pro každý žádaný soubor platí:

- Chybí → vytvoří se.
- Je shodný s novou verzí → nepřepisuje se vůbec; zůstává i původní čas úpravy (mtime) a soubor se počítá jako „unchanged“.
- Od minulé publikace se nezměnil (otisk sedí s manifestem), nebo běží `--force` → přepíše se.
- Jinak (upravili jste ho, případně manifest chybí nebo je rozbitý) → zůstane beze změny a nová verze se uloží vedle jako `soubor.new`; příkaz to vypíše a skončí s kódem 0.

Když manifest chybí nebo je rozbitý, příkaz neví, co jste upravili: každý lišící se soubor se považuje za upravený (rozbitý manifest se navíc ohlásí varováním, chybějící ne). Shodné soubory se při publikaci znovu zaevidují a manifest se vytvoří znovu, ale dříve publikované soubory, které už nejsou žádané, se bez manifestu nesmažou — nejsou evidované.

S `*.new` soubory se zachází opatrně:

- Existuje-li už cizí (nebo vámi upravený) `soubor.new` s jiným obsahem, nová verze se **neuloží nikam** — cizí `.new` zůstane, příkaz vypíše varování a konflikt; publikace skončí s kódem 0. Novou verzi pak musíte získat jinak, například cizí `.new` přesunout a publikovat znovu.
- Až změny sloučíte a soubor bude zase v pořádku, `.new` při další publikaci zmizí — ale jen vlastní, neupravený `.new` evidovaný otiskem v manifestu. Cizí nebo upravený `.new` zůstává a ohlásí se varováním.
- Zaniklé evidované soubory, které jste upravili (nebo které nahradil symlink), se nemažou; ohlásí se jako „kept“ a publikace skončí s kódem 0.

`--force` proto nedělá čistý stůl: přepíše upravené žádané soubory, ale „kept“ soubory, cizí soubory i cizí `*.new` zůstanou a příkaz skončí s kódem 0. Kdo chce cíl úplně vyčistit, musí ho smazat ručně.

Manifest se zapisuje jako poslední a jen tehdy, když se změní evidované soubory nebo konflikty, anebo když chybí. Pouhá změna verze knihovny manifest nepřepíše, takže údaj `library` v něm může být starší než nainstalovaná verze — neberte ho jako doklad o verzi.

## Zámek a atomicita

Celá publikace běží pod zámkem mimo cílový adresář. Soubor zámku je `sys_get_temp_dir()/texyla-publish-<sha256>.lock`, kde otisk je SHA-256 rozřešené cesty cíle (na Windows se cesta před otiskem převádí na malá písmena). Soubor zámku se po skončení nemaže, takže v dočasném adresáři zůstává.

- Běžná publikace bere zámek výhradně a neblokujícně: běží-li už publikace **nebo kontrola** (`--check`) téhož cíle, další publikace selže okamžitě s kódem 2.
- `--check` bere tentýž zámek sdíleně: na běžící publikaci počká bez timeoutu a v cíli přitom nic nevytváří ani nemění. Víc kontrol téhož cíle může běžet současně. Zámek ale `--check` po ověření cíle v dočasném adresáři vytváří, takže „nic nezapisuje“ platí jen pro cílový adresář.
- Když zámek nejde vytvořit nebo použít — nezapisovatelný dočasný adresář, soubor zámku je symlink, selže otevření či zamykání — příkaz skončí s kódem 2 a nepokračuje bez synchronizace.

Zápis je atomický jen na úrovni jednotlivého souboru (dočasný soubor ve stejném adresáři + přejmenování; na Windows případně přes zálohu `*.bak-*`), takže přerušení nenechá rozbitý cílový soubor. Celá publikace atomická není: přerušení nebo chyba uprostřed může nechat část souborů novou, část starou a manifest původní — smíšenou generaci assetů. Řešením je spustit `publish` znovu se stejnými volbami; další publikace stav srovná podle manifestu a otisků. Vzniknou-li konflikty `*.new`, nejdřív je zkontrolujte a sloučte; `--force` použijte až po této kontrole, protože přepíše i vaše úpravy žádaných souborů.

Úklid po přerušení má přesná pravidla:

- Dočasné soubory odpovídající vzoru `*.tmp-<12 hexadecimálních znaků>` a starší než hodina se mažou — jen při skutečné publikaci, ne při `--check`, a bez ohledu na to, kdo je vytvořil. Cizí soubor s takovým názvem v cíli tedy po hodině zmizí.
- Zálohy `*.bak-<12 hexadecimálních znaků>` se nikdy nemažou automaticky (můžou být jedinou kopií původního obsahu); při publikaci se na ně jen upozorní varováním.
- `--check` neodhalí chybějící ani rozbitý manifest (rozbitý jen ohlásí varováním) ani zbytky `*.tmp-*`, `*.bak-*` či `*.new`: nejsou-li jinak žádné rozdíly ani konflikty, skončí s kódem 0, i když v cíli takové zbytky leží.

## Návratové kódy a výstup

| Kód | Význam |
| --- | --- |
| 0 | Publikace proběhla (i s konflikty `*.new`, „kept“ soubory a varováními), `--check` nenašel rozdíly, nebo se vypsala nápověda (`--help`/`-h`) |
| 1 | Jen `--check`: soubory by se vytvořily, přepsaly nebo smazaly, anebo existují konflikty / „kept“ soubory |
| 2 | Chyba použití nebo běhu: neznámý příkaz či volba, chybějící hodnota volby, neznámý motiv či ikona, chybějící `public/` pro výchozí cíl, cíl v `vendor/` či knihovně, symlink na cestě souboru, zámek (obsazený, nezapisovatelný temp, symlink), nečitelný či nezapisovatelný soubor |

Kombinace `--force --check` je náhled vynucené publikace: v cíli nic nezapíše, upravené žádané soubory ohlásí jako „would update“ místo konfliktu a skončí s kódem 1, pokud by se něco měnilo. „Kept“ soubory a cizí `*.new` ale neodstraní ani `--force`, takže ani tento náhled neslibuje čistý stůl.

Výstup příkazu je vždy anglicky, bez ohledu na jazyk dokumentace. Ve skupinách vytvořených, přepsaných a smazaných souborů vypíše nejvýš 8 souborů a zbytek shrne jako „… and N more“; konflikty, „kept“ soubory a varování vypisuje všechny. I chybové hlášky a nápověda jdou na STDOUT, ne na STDERR — v CI se proto spoléhejte na návratový kód, ne na přesměrování chybového výstupu.

## Upozornění: soubory ve webrootu

Cíl leží ve webrootu, takže manifest `.texyla-manifest.json` i zbytky `*.new`, `*.bak-*` a `*.tmp-*` jsou typicky stažitelné přes web, pokud server dotfiles a tyto přípony výslovně neblokuje. Tečka na začátku názvu manifestu není ochrana. Manifest prozradí seznam souborů, jejich otisky a verzi knihovny; `*.new`/`*.bak-*` kopie endpointu můžou prozradit cestu k autoloaderu a vaše nastavení `TEXYLA_*`. Nastavte na serveru zákaz přístupu k manifestu a příponám `*.new`, `*.bak-*` a `*.tmp-*` v cíli a ověřte si to dotazem na jejich URL.

## Aktualizace a verzování

Po každé aktualizaci knihovny spusťte `publish` znovu, aby JavaScript, endpoint a PHP zůstaly ve stejné verzi. Publish aktualizuje JavaScript i endpoint spolu, což je nutné i kvůli verzi JSON kontraktu: starý JS pošle verzi 1, kterou nový endpoint odmítne, a nový JS verzi 2, kterou odmítne starý endpoint. Upravený endpoint publish nepřepíše – novou verzi uloží vedle jako `texyla-endpoint.php.new` a musíte ji sloučit ručně, jinak náhled po aktualizaci přestane fungovat. Zautomatizujete to v `composer.json` aplikace — přidejte příkaz včetně všech voleb jak do `post-install-cmd` (čerstvá instalace, CI, deploy), tak do `post-update-cmd`:

```json
"scripts": {
    "post-install-cmd": "vendor/bin/texyla publish",
    "post-update-cmd": "vendor/bin/texyla publish"
}
```

Používáte-li volby (například `--theme=classic --icon=Cup`), musí být v obou skriptech i v CI kontrole, která pak vypadá například takto:

```bash
vendor/bin/texyla publish --theme=classic --icon=Cup --check
```

Rozhodněte se, zda publikovaný výstup patří do VCS, a držte se jednoho modelu:

- **Výstup se generuje při instalaci/deployi:** cílový adresář dejte do `.gitignore` a publikujte přes `post-install-cmd`/`post-update-cmd`.
- **Výstup se commituje:** commitujte celý cíl včetně manifestu (bez něj příkaz nepozná vaše úpravy) a v CI pouštějte `publish … --check` se stejnými volbami na commitnutý cíl **před** jakoukoli publikací (například po `composer install --no-scripts`); kdyby nejdřív proběhl `post-install-cmd`, publikace by zastaralý výstup přepsala a následná kontrola by už nic neodhalila. Zbytky `*.new`, `*.bak-*` a `*.tmp-*` do VCS nepatří — nejdřív je vyřešte.

Počítejte s tím, že `--check` hlásí kódem 1 i vaše záměrné úpravy publikovaných souborů (například limitů v endpointu nebo `toolbar.json`) jako konflikty. Jako zelená CI brána proto funguje jen pro cíl bez takových úprav; jinak výstup kontroly čtěte a konflikty posuzujte ručně.

Nemíchejte oba modely (například commitovat soubory, ale ignorovat manifest): publikace pak lišící se soubory považuje za vaše úpravy a místo přepsání vytvoří `*.new`.
