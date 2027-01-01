# Bezpečnost

Texyla je editor a náhled pro základní nativní syntaxi Texy! 4. **Není bezpečnostní filtr** — bezpečné zpracování HTML zajišťuje Texy a jeho HTML politika. Texyla jen zprostředkovává konfiguraci a zobrazuje výsledek. Vlastní rozšíření a callbacky hostitelské aplikace nepodporuje (viz [Konfigurace](configuration.md)).

Do databáze se ukládá zdrojový text a HTML z něj generuje aplikace při renderu. Bezpečnost uložení a publikování je starost aplikace; endpoint slouží k náhledu a negarantuje bezpečnost uloženého ani publikovaného HTML.

## Rozdělení odpovědností

| Vrstva | Odpovědnost |
|---|---|
| **Webserver / hosting** | Ochrana proti DoS/DDoS, rate limiting, TLS. |
| **PHP (Texy)** | Bezpečné zpracování textu, HTML politika, Safe Mode. |
| **Texyla (PHP endpoint)** | Limity vstupu, validace konfigurace, serverový strop. |
| **Texyla (JS)** | UI, náhled, deaktivace tlačítek během požadavku. |
| **Hostitelská aplikace** | Autentizace, CSRF, rate limiting, autorizace. |

**Texyla nenahrazuje bezpečnostní vrstvu hostitelské aplikace.** Autentizaci, CSRF a rate limiting musí zajistit aplikace, která Texylu používá.

## Bezpečnostní konfigurace

Endpoint používá tyto konstanty. **Obě jsou povinné** a musí být definované před použitím:

| Konstanta | Typ a rozsah | Význam |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int`, `1 <= hodnota < PHP_INT_MAX` | Max. velikost celého HTTP těla v bajtech. Vygenerovaný endpoint definuje 80 KiB = 81920 B. Samostatný limit délky textu neexistuje; vykreslené HTML má pevný strop 4 MiB (`Endpoint::MAX_OUTPUT_BYTES`). |
| `TEXYLA_LOG_ERRORS` | `bool` | Zda logovat chyby přes `error_log()`. |

Dřívější `TEXYLA_MAX_INPUT_LENGTH` se od kontraktu verze 2 nevyžaduje ani nečte a kód `INPUT_TOO_LARGE` už nevzniká; starší vygenerovaný endpoint s její definicí funguje dál a definici lze odstranit.

Chybějící konstanta, špatný typ nebo hodnota mimo rozsah znamenají HTTP 500. To je záměr — bezpečnostní politika se nikdy nesmí tiše změnit na jinou. Selhání načtení bezpečnostní konfigurace se loguje **vždy**, i když je `TEXYLA_LOG_ERRORS` `false` nebo vůbec není definované.

Konstanty se kontrolují jako první, ještě před metodou a Content-Type: chybějící konstanta spolu s požadavkem GET tedy vrátí 500, ne 405.

**Příklad definice** (v `texyla-endpoint.php` nebo vstupním skriptu):

```php
define('TEXYLA_MAX_REQUEST_SIZE', 81920);
define('TEXYLA_LOG_ERRORS', false);
```

## Serverový strop

Konfiguraci instance posílá klient, protože endpoint nezná kontext hostitelské aplikace. Konfiguraci určuje aplikace přes svou instanci Texy a přenáší se přes textareu; klient ji ale může pozměnit, takže server musí mít možnost určit, co je na něm přípustné. K tomu slouží **serverový strop**: pole ve tvaru části konfigurace instance. Konfigurace aplikace a strop jsou oddělené věci – první říká, jak má náhled vypadat, druhý, co je na serveru přípustné (viz [Konfigurace](configuration.md)).

Strop smí obsahovat jen `allowedSyntax`, `config`, `htmlPolicy` a `urlPolicy`, a z `config` jen původních osm klíčů (`typography`, `hyphenation`, `headingIds`, `mergeLines`, `locale`, `headingTop`, `headingIdPrefix`, `hyphenationWordLimit`). Nové klíče `config` (`locales`, `headingBalancing`, `headingMoreMeansHigher`) ani blok `htmlOutput` ve stropu nejsou přípustné – jejich přítomnost je neplatný strop (HTTP 500); strop jejich hodnoty nevynucuje (bezpečnostně relevantní pole `htmlOutput` se jen kontrolují proti efektivním politikám, viz níže). Nepřípustný je ve stropu i klíč `emoticons`: mapa emotikonů není přenášený klíč `config`, strop se jí nijak netýká a má vlastní serverový soubor `texyla-emoticons.json` (viz „Emotikony“ níže), takže ji klient nemůže ovlivnit vůbec. Sekce `urlPolicy` ve stropu nese seznamy schémat (`linkSchemes`/`imageSchemes`), ne vzory; chybí-li, platí dodávaná výchozí schémata (odkazy `http`, `https`, `ftp`, `mailto`; obrázky `http`, `https`). Bezpečnostní hranicí je strop nad syntaxí, původní částí `config`, HTML politikou a schématy URL. Blok `htmlOutput` ve stropu není, ale jeho bezpečnostně relevantní pole se kontrolují: `linkBaseUrl`/`imageBaseUrl` nesmí nést schéma, které efektivní `urlPolicy` zakazuje (relativní báze je v pořádku, protokolově relativní `//host` ne — absolutní báze musí schéma pojmenovat), generovaný tag z `phraseTags`/`figureTag`/`imageParagraphTag` musí být na strukturálním allowlistu pro své pole (frázové a prezentační tagy; `script`, `form`, vlastní elementy apod. neprojdou nikdy) a generované třídy (`emoticonClass`, `figureClass`, mapy tříd) musí vyhovět `allowedClasses` stropu, pokud ho strop uvádí. Jinak by `htmlOutput` obešel politiky — Texy bázi předřadí až po kontrole URL a generované tagy i třídy s `htmlPolicy` nekonzultuje. Omezená hodnota se nahradí výchozí hodnotou Texy a ohlásí varováním `SERVER_RESTRICTED_HTML_OUTPUT`.

Strop načítá `Texyla\Config::loadServerConfig(?string $configDir = null)`. Není to kaskáda, která by zkoušela všechny zdroje: použije se **jeden** adresář aplikace — buď `$configDir` předaný jako argument, nebo, jen když je argument `null`, adresář z konstanty `TEXYLA_CONFIG_DIR`. Prázdný řetězec `''` jako `$configDir` konstantu potlačí a žádný adresář aplikace se nepoužije. `Endpoint` argument nepředává, takže pro `new Endpoint()` rozhoduje konstanta.

V zvoleném adresáři se hledá `texyla-security.json`:

- Když soubor **existuje**, použije se. Když je rozbitý (neplatný JSON nebo struktura), Endpoint vrátí HTTP 500 – bezpečnostní politika se nikdy nesmí tiše změnit na jinou.
- Když soubor **neexistuje** (nebo žádný adresář aplikace není určen), použije se soubor dodávaný s knihovnou, `Texyla/config/texyla-security.json`. Chybějící soubor tedy neznamená „žádný strop", ale dodávaný výchozí strop.

Adresář aplikace definuje hostitelská aplikace ve vstupním skriptu:

```php
define('TEXYLA_CONFIG_DIR', __DIR__ . '/config');
// Texyla pak hledá {TEXYLA_CONFIG_DIR}/texyla-security.json
// a ve stejném adresáři i {TEXYLA_CONFIG_DIR}/texyla-emoticons.json
```

Chceš-li pro konkrétní endpoint použít jiný adresář než `TEXYLA_CONFIG_DIR`, načti strop i mapu emotikonů sám a předej je přes `serverConfig` a `emoticons`:

```php
(new Texyla\Endpoint(
    serverConfig: Texyla\Config::loadServerConfig(__DIR__ . '/../config'),
    emoticons: Texyla\Config::loadEmoticons(__DIR__ . '/../config'),
))->handle();
```

Pozor: takto se soubory čtou už při vytvoření `Endpoint`, mimo `handle()`. Rozbitý soubor tedy vyhodí `RuntimeException` dřív, než ho `handle()` stihne zachytit a vrátit jako JSON chybu 500. Konstanta `TEXYLA_CONFIG_DIR` se čte až uvnitř `handle()`, a proto je pro běžné použití vhodnější.

**Tvar souboru:** kořen musí být JSON objekt. `{}` znamená „žádný strop", stejně jako chybějící `serverConfig`, `"serverConfig": null` nebo `"serverConfig": {}`. Naproti tomu `[]` jako kořen i `"serverConfig": []` jsou neplatné a neznámý klíč na nejvyšší úrovni je chyba. Strukturální chyby souboru (neplatný JSON, špatný tvar) vyhazují `RuntimeException`, sémanticky neplatné hodnoty stropu `InvalidArgumentException`; v `handle()` obojí končí jako HTTP 500.

Načtený strop se v rámci procesu cachuje podle cesty souboru (stejně mapa emotikonů, registr platných syntaxí a Content-Type endpointu). V dlouho běžících workerech se proto změna `texyla-security.json` i `texyla-emoticons.json` projeví až po restartu, případně reloadu workerů.

**Příklad `texyla-security.json`:**

```json
{
    "serverConfig": {
        "allowedSyntax": [
            "phrase/strong",
            "phrase/em",
            "heading/surrounded",
            "heading/underlined"
        ]
    }
}
```

Soubor dodávaný s Texylou obsahuje rozumný výchozí strop. Povolené jsou běžné bloky (kód, komentář, div, pre, text, texysource, blockquote, fenced-code, figure, nadpisy, horizontální čára), seznamy, tabulky, obrázky, odkazy, emotikony a fráze včetně `phrase/span` a `phrase/notexy`. Raw HTML (`html/tag`, `block/html`, `html/comment`, `html/entity`) ani `script` povolené nejsou a `htmlPolicy` má `allowedTags`, `allowedClasses` i `allowedStyles` nastavené na `false`.

**Pravidla:**
- Strop může jen **zúžit**, nikdy rozšířit (průnik, ne sloučení).
- Co strop nezmíní, zůstává na klientovi.
- Klíč `allowedSyntax` nebo `htmlPolicy`, který klient vůbec neposlal, se stropem nedoplňuje; stejně tak se nedoplňují chybějící podklíče `htmlPolicy`.
- U `config` serverová hodnota přebíjí klientskou a vynucuje se vždy, i když klient blok `config` vynechal nebo poslal neplatně. Platí jen pro osm klíčů stropu; ostatní klíče `config` a blok `htmlOutput` zůstávají na klientovi a validují se jen strukturálně, kromě bezpečnostně relevantních polí `htmlOutput` kontrolovaných proti efektivním politikám. Schémata `urlPolicy` se protínají se seznamy stropu (chybějící sekce = dodávaná výchozí schémata). Mapa emotikonů na klientovi není vůbec – bere se ze serverového souboru (viz „Emotikony“ níže).
- Omezení se hlásí varováním, ale ne každé: `SERVER_RESTRICTED_SYNTAX` vznikne za každou odebranou syntaxi a `SERVER_RESTRICTED_HTML_POLICY` za každý skutečně zúžený podklíč a `SERVER_RESTRICTED_URL_POLICY` za každý vzor, ze kterého strop odebral schéma, zatímco `SERVER_FORCED_CONFIG` jen tehdy, když klient klíč poslal a jeho hodnota se lišila. Vynechaný blok nebo klíč se vynutí tiše, bez varování.
- Neplatný strop je chyba nasazení: `InvalidArgumentException` → HTTP 500.

**Konstruktor má přednost před souborem:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu (urlPolicy: dodávaná výchozí schémata)
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop
(new Texyla\Endpoint(emoticons: []))->handle();            // žádní smajlíci
(new Texyla\Endpoint(emoticons: $vlastniMapa))->handle();  // vlastní mapa emotikonů

// Programové volání (PHP aplikace)
$html = (new Texyla\Endpoint())->render($text, $config);                        // strop z texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);        // bez stropu (urlPolicy: dodávaná výchozí schémata)
$html = (new Texyla\Endpoint(serverConfig: $jinyStrop))->render($text, $config); // vlastní strop
$html = (new Texyla\Endpoint())->render($text, $config, null, []);                 // žádní smajlíci jen pro toto volání
```

**Pozn.:** `handle()` je pro HTTP, `render()` pro programové volání. Oba používají `getServerConfig()` (pokud není `serverConfig` zadán v konstruktoru, načte se z `texyla-security.json`) a mapu emotikonů z parametru `emoticons`, jinak z `texyla-emoticons.json`.

## Emotikony (`texyla-emoticons.json`)

Vedle souboru stropu leží ve stejném externím adresáři druhý serverový soubor, `texyla-emoticons.json`, s mapou emotikonů. Oba soubory se hledají stejně (adresář z argumentu `$configDir`, jinak z konstanty `TEXYLA_CONFIG_DIR`, jinak dodávaný soubor v `Texyla/config/`), ale mají odlišný účel a nesmějí se zaměňovat:

| | `texyla-security.json` | `texyla-emoticons.json` |
|---|---|---|
| Účel | Serverový strop: co je na serveru přípustné; klientskou konfiguraci jen zužuje | Mapa emotikon → náhrada sdílená endpointem (náhled) a aplikací (render) |
| Tvar | Objekt s klíčem `serverConfig` | Holá mapa, například `{":-)": "🙂", ";-)": "😉"}` |
| Dodávaný soubor | Rozumný výchozí strop (viz výše) | Nativní mapa Texy, 10 klíčů (`:-)`, `:-(`, `;-)`, `:-D`, `8-O`, `8-)`, `:-?`, `:-x`, `:-P`, `:-|`) |
| Chybějící soubor v adresáři aplikace | Dodávaný strop | Dodávaná mapa |
| `{}` | Žádný strop | Žádní smajlíci (legitimní volba) |
| Neplatný existující soubor | `RuntimeException` / `InvalidArgumentException`, v endpointu HTTP 500 | `RuntimeException`, v endpointu HTTP 500 |
| Veřejné API | `Config::loadServerConfig()` | `Config::loadEmoticons()` |
| Parametr endpointu | `$serverConfig` | `$emoticons` |

Mapa emotikonů **není součástí přenosu konfigurace**: klíč `config.emoticons` se přes textareu nepřenáší, neposílá se endpointu a klient ji nemůže ovlivnit ani podvrhnout náhrady. Soubor je **jedno místo k nastavení** pro náhled i render – endpoint z něj mapu načte sám a aplikace si tutéž mapu načte přes `Config::loadEmoticons()`:

```php
// $texy je instance aplikace nastavená podle jejích pravidel
// (pro nedůvěryhodný vstup např. Texy\Configurator::safeMode($texy, true);)
$texy->config->emoticons = Texyla\Config::loadEmoticons();
// případně z konkrétního adresáře: Texyla\Config::loadEmoticons(__DIR__ . '/config')
```

Renderujete-li přes `Endpoint::render()`, načte mapu endpoint stejně jako pro náhled; volitelný parametr `$emoticons` konstruktoru i metody `render()` (výchozí `null` = načíst ze souboru, `[]` = žádní smajlíci) je symetrický k `$serverConfig`.

**Příklad vlastního `texyla-emoticons.json`** (v adresáři z `TEXYLA_CONFIG_DIR`, mimo webroot):

```json
{
    ":-)": "🙂",
    ":-(": "☹",
    ";-)": "😉",
    "<3": "❤️"
}
```

**Pravidla:**

- Klíče i hodnoty musí být řetězce. Kořen musí být JSON objekt; `[]` místo objektu je neplatné a prázdné pole se nikdy neslije s prázdnou mapou `{}`.
- Klíč nesmí být kanonické celé číslo (`"0"`, `"1"`, `"-2"`, …), které by PHP v poli změnilo na int a Texy by při renderu selhala; nekanonické klíče jako `"08"` projdou.
- Existující, ale neplatný soubor (špatný JSON, `[]` místo objektu, neřetězcové hodnoty, kanonický číselný klíč) je chyba nasazení: `Config::loadEmoticons()` vyhodí `RuntimeException` a endpoint vrátí HTTP 500. Nikdy se tiše nespadne na dodávanou mapu ani na prázdnou mapu.
- Načtená mapa se v rámci procesu cachuje podle cesty souboru; v dlouho běžících workerech se změna souboru projeví až po restartu, případně reloadu workerů.
- Strop se emotikonů netýká: nemůže mapu vynutit ani omezit a klíč `emoticons` ve stropu není přípustný (neplatný strop, HTTP 500). Zda se emotikony vůbec nahrazují, určuje syntaxe `emoticon` v `allowedSyntax`, kterou strop omezit může.

## HTML politika

Bezpečnost HTML výstupu zajišťuje **Texy** prostřednictvím `htmlPolicy`. Texyla jen předává konfiguraci.

- `allowedTags` — povolené HTML tagy a atributy.
- `allowedClasses` — povolené CSS třídy.
- `allowedStyles` — povolené inline styly.

**Doporučený výchozí stav:** `allowedTags: false`, `allowedClasses: false`, `allowedStyles: false` (žádné HTML). Dodávaný strop to tak už má nastavené.

**Pozn.:** Pokud hostitel povolí `allowedTags: true`, povolí **všechny** HTML tagy (včetně `<script>`). To je **nebezpečné** — hostitel by měl explicitně uvést povolené tagy.

Pro nedůvěryhodný vstup nabízí Texy preset `Texy\Configurator::safeMode($texy)`: omezí raw HTML na bezpečné tagy a atributy, vypne třídy a styly, povolí jen schémata http/https/ftp/mailto (obrázky http/https), zapne `rel="nofollow"` a vypne definice odkazů a HTML komentáře; bez druhého argumentu vypne i obrázky a figure, `safeMode($texy, true)` je ponechá. Není to totéž co doporučené `allowedTags: false` výše — omezené raw tagy dál povoluje a dodávaný strop je v náhledu zakáže úplně. Výchozí `new Texy()` bez Safe Mode naproti tomu povoluje raw HTML včetně `<script>` i `javascript:` odkazy; náhled to přes strop skryje, ale render uloženého textu v aplikaci ne.

Pro `urlPolicy` platí totéž v přísnější podobě, protože Texyla může běžet i na veřejných místech: kontrakt nese seznamy schémat, nikdy vzor, takže žádný klientský regex se na endpointu nespouští. Endpoint seznam ověří proti sdílenému registru `url-schemes.json`, protne ho se seznamy schémat serverového stropu a vzor pro Texy si složí sám. Klient tak nemůže ani obejít omezení schémat (prázdný seznam znamená žádné schéma, ne bez omezení), ani endpoint zatížit katastrofickým regexem (ReDoS). Rozšířit povolená schémata nad strop jde jen úpravou `texyla-security.json` na serveru.

## Ochrana proti XSS

**Náhled** zobrazuje HTML z endpointu přes `innerHTML`. To je bezpečné **jen tehdy**, pokud:
1. Serverový strop zakazuje `html/tag`, `block/html` a `script`.
2. Nebo je `htmlPolicy` nastavena tak, že žádné nebezpečné tagy neprojdou.

**Pokud hostitel povolí HTML**, musí zajistit, že povolené tagy jsou bezpečné (žádné `<script>`, `onclick`, atd.).

**Pozn.:** Náhled v `innerHTML` je **self-XSS** — útočník může podstrčit HTML sám sobě. Reálné riziko nastává, pokud se náhled zobrazuje **jinému uživateli** (např. moderace). V takovém případě musí hostitel zajistit, že HTML je bezpečné (přes `htmlPolicy` nebo serverový strop).

## Content-Type a metoda

Endpoint vyžaduje:

- **Metodu:** `POST` (jinak `405`).
- **Content-Type:** `application/json; charset=utf-8` (přesně, jinak `415`).

Bezpečnostní konstanty se přitom kontrolují ještě před obojím (viz výše).

**Hlavičky odpovědi:**
- `Content-Type: application/json; charset=utf-8`
- `X-Content-Type-Options: nosniff`
- `Cache-Control: no-store`

## Logování

- Chyby se logují přes `error_log()` s prefixem `[TEXYLA][ERROR]`.
- Logování lze vypnout pomocí `TEXYLA_LOG_ERRORS`.
- **Klient nikdy nedostane interní podrobnosti** (text výjimky, cesty, stack trace).
- Když selže načtení bezpečnostní konfigurace (chybějící nebo neplatné konstanty), loguje se vždy, bez ohledu na `TEXYLA_LOG_ERRORS`.
- Běžné odmítnutí požadavku (400, 405, 413, 415) se neloguje. Loguje se interní chyba (500) a interní detail chyby Texy, pokud je `TEXYLA_LOG_ERRORS` `true`.
- Varování z `Config::apply()` se **nelogují** — jdou do `messages.warning` v odpovědi.

## Omezení vstupu a výstupu

Endpoint má dva limity velikosti:

- `TEXYLA_MAX_REQUEST_SIZE` — max. velikost celého HTTP těla v bajtech, tedy JSON včetně textu a konfigurace. Vygenerovaný endpoint definuje 80 KiB = 81920 B. Limit je zároveň limit paměti: zpracování hustého značkování v Texy stojí zhruba 1 MB špičkové paměti na 1 KB vstupu (80 KiB seznamu či tabulky vrcholí kolem 90 MiB), takže výchozích 80 KiB se vejde do běžného `memory_limit=128M`, ale rezerva není velká: ze 128M zbývá zhruba 36 MB a těžší hostitelská aplikace je může spotřebovat sama. Kdo má těžkou aplikaci, má limit snížit, nebo `memory_limit` zvednout. Kdo limit zvedne, musí úměrně zvednout i `memory_limit` (asi 1 MB na každý další KB), jinak požadavek na limitu skončí fatal chybou nedostatku paměti ještě před kontrolou stropu výstupu.
- `Endpoint::MAX_OUTPUT_BYTES` — pevný strop 4 MiB na vykreslené HTML. Nad ním endpoint odpoví HTTP 413 s kódem `OUTPUT_TOO_LARGE` a `html: null`. Konfigurační řetězce opakované do výstupu mají vlastní délkové limity (`headingIdPrefix` a generované třídy 128 B, `linkBaseUrl`/`imageBaseUrl` 512 B, uvozovky 64 B), aby špička paměti při renderování zůstala úměrná, a klient odpověď čte po částech se stropem 9 MiB.

Samostatný limit délky textu neexistuje a `TEXYLA_MAX_INPUT_LENGTH` se nepoužívá. Limit pro uživatele – velikost databázového pole aplikace – patří na textareu (`data-texyla-max-bytes`) pro počítadlo bajtů v editoru; počítadlo jen varuje, do endpointu se limit neposílá a endpoint ho nevynucuje. Jedno místo nastavení je textarea: nese konfiguraci z Texy i případný limit bajtů.

Limit endpointu chrání jen náhled. Stejné Texy pak v aplikaci běží i při zobrazování uloženého textu a jeho paměť roste s hustotou značek (zhruba 1 MB na 1 KB hustého vstupu), takže aplikace musí délku textu kontrolovat i na serveru při ukládání – počítadlo bajtů v editoru jen varuje a klient ho může obejít. Jinak může jeden hustý uložený text shazovat stránku při každém zobrazení, i když náhled v editoru prošel.

**Pozn.:** Čtení vstupu je omezené — `PhpInputStream::read()` čte jen `maxRequestSize + 1` bajtů. Pokud je vstup větší, Endpoint vrátí `413` bez načtení celého těla.

## Co Texyla neřeší

- **Autentizaci** — musí zajistit hostitelská aplikace.
- **CSRF** — musí zajistit hostitelská aplikace.
- **Rate limiting** — musí zajistit hostitelská aplikace (nebo webserver).
- **Ochranu proti DoS/DDoS** — musí zajistit webserver/hosting.
- **Šifrování** — musí zajistit webserver (TLS).

## CSRF a autentizace — checklist pro hostitele

Endpoint náhledu je POST endpoint jako každý jiný; Texyla do něj žádný
vlastní mechanismus nepřidává. Před nasazením si projděte:

- [ ] **Autentizace a autorizace** — endpoint zpřístupněte jen uživatelům,
  kteří smí editovat; veřejný náhled (např. komentáře hostů) je vědomé
  rozhodnutí s přísným serverovým stropem.
- [ ] **CSRF token** — ověřte token vaší aplikace v hlavičce požadavku
  (např. `X-CSRF-Token`) ještě před zavoláním endpointu; vlastní vstupní
  skript místo generovaného je k tomu určený.
- [ ] **Cookie `SameSite`** — session cookie nastavte na `Lax` nebo
  `Strict`, aby prohlížeč cookie u cross-site POST neposlal.
- [ ] **Kontrola `Origin`/`Referer`** — jako druhá vrstva odmítněte
  požadavky, jejichž `Origin` neodpovídá vašemu webu.
- [ ] **Rate limiting** — omezte počet náhledů na uživatele/IP
  v aplikaci nebo na webserveru (např. nginx `limit_req` na cestu
  endpointu); náhled se volá při každém kliknutí, limit volte podle
  toho, ne jako u běžného formuláře.

## Doporučení pro nasazení

1. **Definujte bezpečnostní konstanty** v `texyla-endpoint.php` (nebo vstupním skriptu) – vygenerovaný endpoint už obsahuje výchozí limit těla 81920 B. Po aktualizaci knihovny spusťte `publish`, aby JavaScript a endpoint zůstaly na stejné verzi kontraktu; upravený endpoint se nepřepíše, nová verze vznikne jako `*.new` a musíte ji sloučit.
2. **Definujte serverový strop** v `texyla-security.json` (nebo přes `TEXYLA_CONFIG_DIR`); chcete-li vlastní mapu emotikonů, položte do téhož adresáře i `texyla-emoticons.json` (bez něj platí dodávaná nativní mapa Texy). Po změně kteréhokoli z obou souborů v dlouho běžícím workeru workery restartujte, případně reloadněte — načtené hodnoty se cachují podle cesty souboru.
3. **Zajistěte autentizaci a CSRF** na úrovni aplikace.
4. **Omezte rate limiting** na úrovni webserveru nebo aplikace.
5. **Používejte HTTPS**.
6. **Pravidelně aktualizujte Texy** (bezpečnostní záplaty).
7. **Zkontrolujte `htmlPolicy`** — povolte jen bezpečné tagy.
8. **Nastavte `TEXYLA_LOG_ERRORS`** podle potřeby (v produkci `true` nebo `false` podle zvyklostí).

## Bezpečnostní audit — uzavřené body

Následující body byly auditovány a jsou vyřešeny:

| # | Oblast | Stav |
|---|---|---|
| 1 | Omezení velikosti vstupu a výstupu | ✅ Vyřešeno — limit těla požadavku (`TEXYLA_MAX_REQUEST_SIZE`, výchozí 81920 B) a strop 4 MiB na vykreslené HTML (`OUTPUT_TOO_LARGE`, HTTP 413); text se nezkracuje, požadavek se odmítne. Samostatný limit délky textu byl zrušen. |
| 2 | Logování chyb (`error_log()`, prefix, vypnutí) | ✅ Vyřešeno. |
| 3 | HTML policy pro jednotlivé editory | ✅ Vyřešeno — konfigurace je součástí requestu. |
| 4 | Struktura zpráv v JSON (`messages.error`, `messages.warning`) | ✅ Vyřešeno. |
| 5 | Omezení velikosti HTTP požadavku (`maxRequestSize`) | ✅ Vyřešeno — čtení je omezené a limit kryje text i konfiguraci. |
| 6 | Opakované odesílání náhledu (deaktivace tlačítka) | ✅ Vyřešeno — JS deaktivuje tlačítko během požadavku. |
| 7 | DoS / DDoS (rozdělení odpovědností) | ✅ Vyřešeno — viz tabulka výše. |
| 8 | HTTP statusy a odpovědi Endpointu | ✅ Vyřešeno — viz `json-contract.md`. |
