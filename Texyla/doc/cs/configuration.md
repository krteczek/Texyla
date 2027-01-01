# Konfigurace

Texyla přenáší konfiguraci Texy! 4.0.1 přes JSON. JSON obsahuje **jen serializovatelná data** – žádné callbacky, vlastní renderery ani AST průchody. Přenáší se celá přenositelná konfigurace: `allowedSyntax` (jen nativní syntaxe), celé `config` kromě mapy `emoticons`, `htmlPolicy`, `urlPolicy` a celý `htmlOutput` (kromě `imageBasePath`, viz níže). Emotikony se nepřenášejí vůbec – mají vlastní serverový soubor `texyla-emoticons.json` (viz „Emotikony“ níže).

## Rozsah a odpovědnost

Texyla je editor pro **základní nativní syntaxi Texy! 4**. Nepodporuje vlastní rozšíření ani callbacky hostitelské aplikace (vlastní syntaxe, passy, renderery, closure handlery) a nemá pro ně žádnou infrastrukturu – endpoint je soběstačný a nepřijímá spustitelný kód.

Konfiguraci určuje **hostitelská aplikace**: nastaví si vlastní instanci Texy, Texyla z ní konfiguraci extrahuje, přenese přes textareu a endpoint ji na čerstvé instanci Texy znovu aplikuje (viz „Předávání přes textareu a aplikace na endpointu“ níže). Texyla konfiguraci nevymýšlí ani nedoplňuje vlastní politikou.

Do databáze se ukládá **zdrojový text** a HTML z něj generuje aplikace při renderu. Bezpečnost uložení a publikování (co smí uživatel uložit, komu se výsledek zobrazí, zda je výsledné HTML pro daný kontext bezpečné) je starost aplikace. Endpoint slouží k náhledu a **negarantuje bezpečnost uloženého ani publikovaného HTML**.

Shoda náhledu se skutečným renderem platí **v rozsahu přenositelné konfigurace** popsané v tomto dokumentu a je krytá testy. Server-only položky (`imageBasePath`, closure, vlastní syntaxe/passy/renderery), které se nepřenášejí, shodu ovlivnit mohou; stejně tak serverový strop, pokud při renderu v aplikaci platí jiný než na endpointu (viz [Bezpečnost](security.md)). Emotikony shodu neohrožují, pokud aplikace při vlastním renderu použije tutéž mapu ze serverového souboru přes `Config::loadEmoticons()` jako endpoint (viz „Emotikony“ níže).

## Struktura

```json
{
    "allowedSyntax": [
        "phrase/strong",
        "phrase/em",
        "heading/surrounded"
    ],
    "warnings": [],
    "config": {
        "typography": true,
        "locale": "cs",
        "locales": { "cs": { "quotes": ["„", "“", "‚", "‘"], "oneLetterWords": "ksvzouiKSVZOUIA" } },
        "hyphenation": false,
        "hyphenationWordLimit": 20,
        "headingTop": 3,
        "headingIds": false,
        "headingIdPrefix": "toc-",
        "headingBalancing": "dynamic",
        "headingMoreMeansHigher": true,
        "mergeLines": true
    },
    "htmlPolicy": {
        "allowedTags": {
            "strong": [],
            "em": [],
            "a": ["href", "title"]
        },
        "allowedClasses": false,
        "allowedStyles": false
    },
    "urlPolicy": {
        "linkSchemes": ["http", "https", "ftp", "mailto"],
        "imageSchemes": ["http", "https"]
    },
    "htmlOutput": {
        "indent": true,
        "lineWrap": 80,
        "obfuscateEmail": true,
        "linkNoFollow": false
    }
}
```

Příklad `htmlOutput` je zkrácený; `Config::extract()` vždy vypíše všechny přenášené klíče všech bloků. Jednotlivé bloky a klíče, které v konfiguraci pro `Config::apply()` chybí, se nedoplňují z výchozí konfigurace Texyly: `allowedSyntax` a `htmlPolicy` se resetují na zakázané (viz níže) a chybějící klíče `config` a `htmlOutput` si ponechají hodnoty předané instance Texy (na endpointu tedy výchozí hodnoty čerstvé instance Texy) a `urlPolicy` se resetuje na „žádné schéma povoleno“ (viz níže).

Validace je jen **strukturální**: kontrolují se typy a tvary hodnot a meze, bez nichž by Texy při renderu selhala (například `headingTop` 1–6). Texyla nad přenášenou konfigurací neuplatňuje žádné vlastní policy limity – velikost map a řetězců omezuje jen limit těla požadavku na endpointu (viz [JSON kontrakt](json-contract.md)). Výjimkami jsou jen meze chránící server před klientskou hodnotou, která by při renderu selhala nebo alokovala obří paměť: `hyphenationWordLimit` nejvýše 65535 (limit PCRE2 kvantifikátoru) a `baseIndent` nejvýše 100 (vlastní ochrana endpointu Texyly inspirovaná interním MaxIndent Texy – není to horní mez Texy, jejíž MaxIndent omezuje jen další vnořování, ne počáteční hodnotu). Neplatná položka se vyřadí, ohlásí se jako chyba konfigurace (`messages.error`, na endpointu HTTP 422) a platné položky se použijí dál; neznámý klíč se ignoruje s varováním.

## `allowedSyntax`

**Seznam řetězců** – názvy povolených syntaxí Texy 4.

```json
"allowedSyntax": ["phrase/strong", "phrase/em", "heading/surrounded"]
```

**Validace:** Každá syntaxe musí být v `Texyla/config/valid-syntax-keys.json`. Pokud není:
- V `Config::extract()` se přesune do `warnings` (kód `unknown-syntax`).
- V `Config::apply()` se přesune do `messages.warning` (kód `UNKNOWN_SYNTAX`).

**Důležité:** Výchozí stav po `Config::apply()` je **zakázaná syntaxe i HTML politika**. Musíte explicitně povolit to, co chcete. Blok `config` se neresetuje — chybějící klíče si ponechají hodnoty z předané Texy instance.

**Pozn.:** Registr `valid-syntax-keys.json` je jediný zdroj pravdy pro PHP i TypeScript. Obsahuje všechny nativní syntaxe Texy 4. Uživatelské syntaxe (mimo registr) se v Texyle nepodporují – jsou ignorovány s varováním.

## `warnings`

**Pole objektů** – varování z `Config::extract()`. Obsahuje neznámé syntaxe (povolené v Texy, ale ne v `valid-syntax-keys.json`, kód `unknown-syntax` s polem `syntax`) a vzory `urlPolicy`, které nelze převést na seznam schémat (kód `unsupported-url-policy` s polem `option` a `params.option`, viz [`urlPolicy`](#urlpolicy)).

```json
"warnings": [
    {
        "code": "unknown-syntax",
        "message": "Syntax \"blog/mention\" is enabled in your Texy configuration, but Texyla does not know it. It was ignored for security reasons.",
        "syntax": "blog/mention"
    }
]
```

**Pozn.:** `warnings` jsou **jen výstup `extract()`** (pro inicializaci editoru). V requestu na endpoint se **neposílají**.

## `config`

Nastavení chování Texy 4 (`$texy->config`). Přenášejí se všechny serializovatelné vlastnosti:

| Vlastnost | Typ | Význam |
|---|---|---|
| `typography` | `bool` | Typografické úpravy (uvozovky, pomlčky) |
| `locale` | `string` | Typografický jazyk Texy (`cs`, `en`, …). Musí být klíčem účinné mapy `locales`, jinak chyba `INVALID_TEXY_CONFIG_VALUE`. Nesouvisí s jazykem rozhraní editoru (`data-lang`). |
| `locales` | `object` | Mapa locale → `{quotes: [4 řetězce], oneLetterWords?: string}`. `quotes` jsou otevírací a zavírací dvojité, pak jednoduché uvozovky; `oneLetterWords` jsou jednopísmenná slova, která nesmějí zůstat na konci řádku. Mapa musí obsahovat účinné `locale`. |
| `hyphenation` | `bool` | Dělení dlouhých slov |
| `hyphenationWordLimit` | `int` | Limit pro dělení slov, celé číslo 0–65535 (horní mez je limit PCRE2 kvantifikátoru, ze kterého Texy skládá vzor) |
| `headingTop` | `int` | Nevyšší úroveň nadpisu (1–6) |
| `headingIds` | `bool` | Generovat `id` pro nadpisy |
| `headingIdPrefix` | `string` | Prefix pro `id` nadpisů |
| `headingBalancing` | `string` | Jak se počítají úrovně nadpisů: `"dynamic"` (z pořadí stylů nadpisů v dokumentu) nebo `"fixed"` (z podtrhávacího znaku, respektive počtu `#`). Odpovídá případům `Dynamic` a `Fixed` enumu `Texy\HeadingBalancing`, který není backed, proto se přenáší jako řetězec. |
| `headingMoreMeansHigher` | `bool` | U obklopených nadpisů znamená víc `####` vyšší nadpis |
| `mergeLines` | `bool` | Slučovat řádky do odstavců; `false` dělá z každého konce řádku zalomení |

**Validace:** `headingTop` musí být 1–6, `hyphenationWordLimit` 0–65535 a `headingBalancing` jen `"dynamic"` nebo `"fixed"`. `locales` se aplikuje před validací `locale` bez ohledu na pořadí klíčů v JSON; mapa bez účinného `locale` se neaplikuje a ohlásí se jako chyba. Ostatní hodnoty musí odpovídat typu.

Closure vlastnosti `config` (`linkResolver`, `directiveHandler`, `delimitedBlockHandler`) se nepřenášejí – viz „Co se nepřenáší“ níže. Nepřenáší se ani mapa `emoticons`, ačkoli je serializovatelná: má vlastní serverový soubor (viz následující oddíl). Klíč `emoticons` v bloku `config` proto není přenášený klíč – `Config::extract()` ho nevypíše a klientem poslaný se ignoruje s varováním jako neznámý klíč.

## Emotikony (`texyla-emoticons.json`)

Mapa emotikonů (`$texy->config->emoticons`, například `:-)` → 🙂) **není součástí přenosu konfigurace**: nepatří do textarey, neposílá se endpointu a klient ji nemůže ovlivnit. Místo toho žije v serverovém souboru `texyla-emoticons.json`, který je **jedno místo k nastavení** sdílené náhledem i renderem aplikace – endpoint z něj mapu načte pro náhled a aplikace si tutéž mapu načte přes `Config::loadEmoticons()` pro vlastní render, takže se obojí nemůže rozejít. Nastavení `$texy->config->emoticons` na instanci Texy v aplikaci se do náhledu nepřenese; rozhoduje soubor.

Soubor leží ve stejném externím adresáři jako `texyla-security.json` (serverový strop) a hledá se stejně: adresář určí buď argument `$configDir` metody `Config::loadEmoticons(?string $configDir = null)`, nebo – jen když je argument `null` – konstanta `TEXYLA_CONFIG_DIR`; `Endpoint` argument nepředává, takže pro něj rozhoduje konstanta. Když v určeném adresáři soubor chybí (nebo žádný adresář určen není), použije se soubor dodávaný s knihovnou, `Texyla/config/texyla-emoticons.json`, s nativní mapou Texy (10 klíčů: `:-)`, `:-(`, `;-)`, `:-D`, `8-O`, `8-)`, `:-?`, `:-x`, `:-P`, `:-|`). Podrobnosti hledání popisuje [Bezpečnost](security.md).

**Tvar souboru** je holá mapa emotikon → náhrada (emoji nebo obrázek), bez obálky:

```json
{
    ":-)": "🙂",
    ":-(": "☹",
    ";-)": "😉",
    "<3": "❤️"
}
```

- Klíče i hodnoty musí být řetězce. Prázdná mapa `{}` je legitimní a znamená „žádní smajlíci“.
- Kořen musí být JSON objekt; `[]` místo objektu je neplatné – prázdné pole se nikdy neslije s prázdnou mapou.
- Klíč nesmí být kanonické celé číslo (`"0"`, `"1"`, `"-2"`, …), které by PHP v poli změnilo na int a Texy by při renderu selhala. Nekanonické číselné klíče jako `"08"` nebo `"+1"` projdou.
- Existující, ale neplatný soubor (špatný JSON, `[]` místo objektu, neřetězcové hodnoty, kanonický číselný klíč) je chyba nasazení: `Config::loadEmoticons()` vyhodí `RuntimeException` a endpoint vrátí HTTP 500. Nikdy se tiše nespadne na dodávanou mapu ani na prázdnou mapu – stejně jako u stropu se politika nesmí tiše změnit na jinou.

**Použití v aplikaci** – tutéž mapu jako endpoint získáte veřejným API:

```php
// $texy je instance aplikace nastavená podle jejích pravidel
// (pro nedůvěryhodný vstup např. Texy\Configurator::safeMode($texy, true);)
$texy->config->emoticons = Texyla\Config::loadEmoticons();
// případně z konkrétního adresáře: Texyla\Config::loadEmoticons(__DIR__ . '/config')
```

Renderujete-li přes `Endpoint::render()`, mapu řešit nemusíte: endpoint ji načte ze souboru stejně jako pro náhled. Volitelný parametr `$emoticons` konstruktoru i metody `render()` (výchozí `null` = načíst ze souboru) dovolí mapu předat přímo, symetricky k `$serverConfig`; `[]` znamená žádní smajlíci. Podrobnosti viz [Veřejné API](api.md) a [Endpoint](endpoint.md).

Emotikony se serverového stropu netýkají: strop je nemůže vynutit ani omezit a klíč `emoticons` ve stropu není přípustný (neplatný strop). Zda se emotikony vůbec nahrazují, dál určuje syntaxe `emoticon` v `allowedSyntax`, kterou strop omezit může; CSS třídu náhrad určuje přenášený klíč `htmlOutput.emoticonClass`.

## `htmlPolicy`

Bezpečnostní pravidla pro HTML výstup.

| Vlastnost | Typ | Význam |
|---|---|---|
| `allowedTags` | `bool\|object` | Povolené HTML tagy a atributy. `false` = žádné, `true` = všechny tagy i atributy. |
| `allowedClasses` | `bool\|list` | Povolené CSS třídy. `false` = žádné, `true` = všechny. |
| `allowedStyles` | `bool\|list` | Povolené inline styly. `false` = žádné, `true` = všechny. |

### `allowedTags`

Buď `false` (žádné tagy), `true` (všechny tagy i atributy), nebo objekt:

```json
{
    "strong": [],
    "em": [],
    "a": ["href", "title"],
    "code": [],
    "img": ["src", "alt", "width", "height"]
}
```

Hodnota u tagu je seznam povolených atributů. Význam hodnot (stejný jako v Texy 4):

- seznam (`["href", "title"]`) – jen vyjmenované atributy,
- `true` – libovolné atributy,
- `false`, `""` nebo jiný řetězec – tag je povolený, ale bez atributů.

Serverový strop hodnoty čte stejně a výsledkem je vždy průnik. Prázdný řetězec tedy ve stropu atributy nepovoluje.

Názvy tagů a atributů se porovnávají bez ohledu na velikost písmen, stejně jako v Texy a v HTML (`A` a `a` je tentýž tag). Ve výsledku zůstává zápis, který poslal klient. Názvy tříd a stylů v `allowedClasses` a `allowedStyles` se naopak porovnávají přesně.

U `allowedClasses` a `allowedStyles` klient posílá `false`, `true`, nebo seznam řetězců; asociativní pole se u klienta přijme a vezmou se jeho hodnoty. Serverový strop je přísnější: tam musí být seznam, asociativní pole je neplatný strop (`InvalidArgumentException`).

**Pozn.:** Prázdné `allowedTags` znamená „žádné tagy“. Výstup `Config::extract()` ho serializuje jako prázdný objekt `{}`; klientské `[]` se přijme stejně jako `{}`.

Nativní tvary Texy, které kontrakt nepřenáší, `Config::extract()` normalizuje: seznamový prvek (`['strong', 'em', 'a' => ['href']]`) se převede na mapu a klíč `'*'` (globální atributy povolené na každém prvku) se rozpustí do atributů jednotlivých tagů; totéž platí pro `allowedTags` opsané do serverového stropu. Klientský vstup s `'*'` nebo seznamovým tvarem se dál odmítá. Rozpuštění `'*'` je věrné pro tagy uvedené v mapě; modifikátory na generovaných prvcích mimo mapu o globální atributy přijdou.

## `urlPolicy`

Politika URL schémat (`$texy->urlPolicy`) jako samostatný top-level blok:

| Vlastnost | Typ | Význam |
|---|---|---|
| `linkSchemes` | `list<string>` | Povolená schémata odkazů, například `["http", "https", "ftp", "mailto"]`. Prázdný seznam = žádné schéma povoleno. |
| `imageSchemes` | `list<string>` | Povolená schémata obrázků, například `["http", "https"]`. Prázdný seznam = žádné schéma povoleno. |

Relativní URL (bez schématu) projdou vždy, bez ohledu na seznam – tak se chová samotná Texy.

Kontrakt nese **seznamy schémat, nikdy vzor** – žádný klientský regex se na endpointu nespouští, takže ho klient nemůže zatížit katastrofickým zpětným procházením (ReDoS). Seznam smí obsahovat jen schémata ze sdíleného registru `Texyla/config/url-schemes.json` (odkazy: `http`, `https`, `ftp`, `ftps`, `mailto`, `tel`, `sms`, `geo`; obrázky: `http`, `https`); schéma mimo registr (například `javascript:`) nikdy neprojde. Duplicity se deduplikují. Neplatná hodnota (ne seznam řetězců, schéma mimo registr) se neaplikuje, zůstane bezpečný výchozí stav „žádné schéma“ a ohlásí se jako chyba konfigurace v `messages.error`; na endpointu to znamená HTTP 422 a HTML může být k dispozici (stejný model jako ostatní chyby konfigurace, viz [JSON kontrakt](json-contract.md)).

Prázdný seznam znamená **vše zakázáno**. Vzor se parsuje jen v `Config::extract()` na důvěryhodné straně aplikace: vzor hostitelské instance ve tvaru `~schéma:|schéma:~A` (včetně zkratky `https?:`, která znamená http i https) se převede na seznam schémat. Vzor jiného tvaru nebo se schématem mimo registr se převést nedá – `extract()` vrátí prázdný seznam a přidá varování `unsupported-url-policy` do `warnings`, takže stránka aplikace nespadne a vývojář se to dozví; vlastní render aplikace tím není dotčen, jen náhled. Je to strukturální mez ve stejné kategorii jako `baseIndent` nejvýše 100. `null` vzor (v Texy „bez omezení“, včetně výchozí `new Texy()`) se přirozeně převede na prázdný seznam, takže náhled schémata nepustí; kdo chce schémata povolit, nastaví si na instanci vzor seznamu schémat. Chybějící blok `urlPolicy` v `Config::apply()` se resetuje na „žádné schéma“, stejně jako chybějící `allowedSyntax` a `htmlPolicy`.

`urlPolicy` **je součástí serverového stropu**: sekce `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` v `texyla-security.json` určuje, která schémata konkrétní server povoluje, a klientský seznam se s ní protíná. Klient může zužovat vždy a rozšiřovat jen po strop serveru; rozšíření nad strop vyžaduje úpravu souboru na serveru. Když sekce (nebo seznam v ní) chybí, použijí se dodávaná výchozí schémata Texy (odkazy `http`, `https`, `ftp`, `mailto`; obrázky `http`, `https`), která nese i dodávaný soubor stropu. Schéma mimo registr uvedené v souboru stropu je neplatný strop (tvrdá chyba, na endpointu HTTP 500). Zúžení stropem se ohlásí varováním `SERVER_RESTRICTED_URL_POLICY`.

## `htmlOutput`

Nastavení HTML výstupu (`$texy->htmlOutput`). Přenášejí se všechny vlastnosti kromě `imageBasePath`:

| Vlastnost | Typ | Význam |
|---|---|---|
| `indent` | `bool` | Odsazovat HTML kód |
| `preserveSpaces` | `list<string>` | Tagy, jejichž obsah si ponechá bílé znaky doslova |
| `baseIndent` | `int` | Základní úroveň odsazení, celé číslo 0–100 (horní mez je vlastní ochrana endpointu Texyly inspirovaná MaxIndent Texy, nikoli horní mez Texy; chrání před alokací obřího řetězce tabulátorů z klientské hodnoty) |
| `lineWrap` | `int` | Šířka zalomení řádků HTML (bez odsazení) |
| `textAlignClasses` | `object` | Mapa `left`/`right`/`center`/`justify` → `?string`: třídy místo `style="text-align"`; `null` ponechá styl |
| `verticalAlignClasses` | `object` | Mapa `top`/`middle`/`bottom` → `?string`: třídy místo `style="vertical-align"`; `null` ponechá styl |
| `floatClasses` | `object` | Mapa `left`/`right` → `?string`: třídy místo `style="float"` u obrázků a figur; `null` ponechá styl |
| `obfuscateEmail` | `bool` | Obfuskovat e-mailové adresy |
| `imageParagraphTag` | `string` | Prvek místo `<p>` pro odstavec obsahující jen obrázky |
| `shortenUrls` | `bool` | Zkracovat URL na čitelnější tvar |
| `emoticonClass` | `?string` | CSS třída pro emotikony |
| `figureTag` | `string` | Prvek obalující obrázek s popiskem; `figure` dá popisek do `figcaption`, jiný prvek do `p` |
| `figureClass` | `?string` | Třída každé figury; plovoucí figura dostane i třídu svého floatu |
| `horizontalRuleClasses` | `object` | Mapa typ čáry → `?string`: výchozí CSS třída pro horizontální čáry |
| `passHtmlComments` | `bool` | Propouštět HTML komentáře do výstupu |
| `imageBaseUrl` | `?string` | Základní URL předřazená relativním URL obrázků |
| `linkNoFollow` | `bool` | Vždy `rel="nofollow"` pro absolutní odkazy |
| `linkBaseUrl` | `?string` | Základní URL předřazená relativním URL odkazů |
| `phraseTags` | `object` | Mapa typ fráze → HTML tag, plus `code` pro inline kód. Klíče jsou hodnoty `Texy\Nodes\PhraseType` (`strong`, `emphasis`, `strong-emphasis`, `inserted`, `deleted`, `superscript`, `subscript`, `abbreviation`, `quote`, `span`) a `code`; hodnoty jsou názvy tagů. |

**Validace:** Jen strukturální – typy hodnot, tvary map a seznamů (objekt s číselnými klíči není seznam), názvy tagů a `baseIndent` 0–100. Řetězce, které Texy opakovaně vkládá do výstupu, mají délkové limity v bajtech: `headingIdPrefix` a generované třídy (`emoticonClass`, `figureClass`, mapy tříd) 128 B, `linkBaseUrl` a `imageBaseUrl` 512 B, uvozovky v `locales` 64 B, `oneLetterWords` 256 B, názvy tagů 64 B a počet `locales` 64. Bez nich by jeden obří řetězec uvnitř limitu těla požadavku násobil velikost odpovědi; vykreslené HTML má navíc pevný strop 4 MiB (viz [Endpoint](endpoint.md)). Celočíselné hodnoty musí být v rozsahu bezpečných celých čísel JavaScriptu, aby PHP a JS přijímaly stejnou množinu čísel. Žádné policy limity: například `imageBaseUrl` a `linkBaseUrl` se nekontrolují proti žádnému seznamu povolených adres.

`htmlOutput` **není součástí serverového stropu** a strop ho nemůže vynutit ani omezit. Je to konfigurace aplikace přenášená kvůli shodě náhledu, ne bezpečnostní hranice.

## Co se nepřenáší

Tyto položky JSON neobsahuje a endpoint je nikdy nedostane:

| Položka | Proč |
|---|---|
| `config.emoticons` | Mapa emotikonů má vlastní serverový soubor `texyla-emoticons.json` sdílený endpointem i aplikací (viz „Emotikony“ výše); přes textareu se nepřenáší a klient ji nemůže ovlivnit. |
| `htmlOutput.imageBasePath` | Cesta na serverovém disku, ze které Texy čte rozměry obrázků. Do prohlížeče nepatří a endpoint ji nepotřebuje; náhled proto může u obrázků bez uvedených rozměrů dopadnout jinak než render v aplikaci, která cestu nastavenou má. |
| `htmlOutput` renderery (`addRenderer()`, interní `userRenderers`) | Closure – spustitelný kód, neserializovatelný. |
| `config.linkResolver` | Closure řešící odkazy podle jména. |
| `config.directiveHandler` | Closure obsluhující direktivy `{{name ...}}`. |
| `config.delimitedBlockHandler` | Closure obsluhující ohraničené bloky `/--type`. |
| Vlastní syntaxe (`addInlineSyntax()`, `addBlockSyntax()`) | Mimo registr nativních syntaxí; v `extract()` se vyřadí s varováním, v `apply()` ignorují s varováním. |
| Vlastní passy a renderery (`addPass()`, vlastní AST průchody) | Closure a infrastruktura aplikace; Texyla pro ně nemá žádný přenosový mechanismus. |

Pokud je hostitelská aplikace používá, **náhled se může lišit od skutečného renderování**. Výjimkou jsou emotikony: ty se sice nepřenášejí, ale endpoint i aplikace čtou tutéž serverovou mapu, takže se náhled a render v nich shodují (pokud aplikace použije `Config::loadEmoticons()` nebo `Endpoint::render()`). To je vědomé vymezení rozsahu (viz „Rozsah a odpovědnost“ výše), ne chyba přenosu.

## Předávání přes textareu a aplikace na endpointu

1. Aplikace si nastaví instanci Texy podle svých pravidel.
2. `Texyla\Editor::getAttributes()` z ní přes `Config::extract()` a `Config::toJson()` připraví atribut `data-texyla-config` na textareu (viz [Veřejné API](api.md)). Textarea je **jedno místo nastavení** editoru: nese konfiguraci získanou z Texy a případně i limit bajtů pro počítadlo (`data-texyla-max-bytes`, viz [Editor](editor.md)).
3. JavaScript konfiguraci z textarey přečte, zvaliduje její tvar a při náhledu ji pošle endpointu v poli `texyConfig` požadavku kontraktu verze 2 (bez `warnings` a bez limitu bajtů; viz [JSON kontrakt](json-contract.md)).
4. Endpoint konfiguraci protne se serverovým stropem (`Config::constrain()`), aplikuje ji přes `Config::apply()` na čerstvou instanci Texy, nastaví jí mapu emotikonů ze serverového souboru `texyla-emoticons.json` (případně z parametru `$emoticons`) a text vyrenderuje.

Klientská konfigurace je vstup, ne bezpečnostní autorita: kdokoli může endpointu poslat jinou konfiguraci, než jakou aplikace vložila do textarey. Co je na serveru přípustné, určuje serverový strop, ne textarea.

## Konfigurace aplikace vs. serverový strop

Jsou to různé věci a nesmějí se zaměňovat:

- **Konfigurace aplikace** (bloky výše) říká, jak má náhled vypadat, aby odpovídal renderu aplikace. Určuje ji aplikace přes svou instanci Texy a přenáší se přes textareu.
- **Serverový strop** (`texyla-security.json`, případně `serverConfig` v konstruktoru endpointu) říká, co je na tomto serveru přípustné, a klientskou konfiguraci může jen zúžit. Podrobnosti viz [Bezpečnost](security.md).
- **Mapa emotikonů** (`texyla-emoticons.json`, případně `emoticons` v konstruktoru endpointu) není ani konfigurace aplikace přenášená přes textareu, ani strop: je to serverová mapa sdílená endpointem a aplikací, jedno místo k nastavení pro náhled i render (viz „Emotikony“ výše).

Strop smí obsahovat jen `allowedSyntax`, `config`, `htmlPolicy` a `urlPolicy`, a z bloku `config` jen původních osm klíčů (`typography`, `hyphenation`, `headingIds`, `mergeLines`, `locale`, `headingTop`, `headingIdPrefix`, `hyphenationWordLimit`). Nové klíče `config` (`locales`, `headingBalancing`, `headingMoreMeansHigher`) ani blok `htmlOutput` strop vynutit nemůže a v souboru stropu jsou neplatné. Totéž platí pro `emoticons`: není to přenášený klíč `config` ani klíč stropu a strop se mapy emotikonů nijak netýká. Sekce `urlPolicy` ve stropu nenese vzory, ale seznamy schémat (`linkSchemes`/`imageSchemes`); chybí-li, platí dodávaná výchozí schémata. Bezpečnostní hranicí je strop nad syntaxí, původní částí `config`, HTML politikou a schématy URL; bezpečnostně relevantní pole `htmlOutput` (`linkBaseUrl`/`imageBaseUrl`, generované tagy) se navíc kontrolují proti efektivním politikám, aby je neobešla (viz [Bezpečnost](security.md)).

## Sdílení konfigurace mezi náhledem a renderováním

Pro shodu v rozsahu přenositelné konfigurace použijte `Config::extract()` (z vaší Texy instance) a tentýž výsledek pro renderování:

```php
// V aplikaci
$texy = new Texy\Texy();
Texy\Configurator::safeMode($texy, true); // pro nedůvěryhodný vstup; viz Bezpečnost
// ... další nastavení

// Pro náhled (přes Editor::getAttributes(), nebo přímo)
$config = Texyla\Config::extract($texy);

// Pro skutečné renderování (mapu emotikonů endpoint načte ze serverového souboru)
$html = (new Texyla\Endpoint())->render($text, $config);

// Renderujete-li přímo vlastní instancí Texy, dejte jí tutéž mapu jako endpoint:
$texy->config->emoticons = Texyla\Config::loadEmoticons();
```

Tím náhled i render používají stejnou přenositelnou konfiguraci. Shoda přesto není absolutní záruka: server-only položky z oddílu „Co se nepřenáší“ (zejména `imageBasePath` a closure) a případný odlišný serverový strop při renderu výsledek ovlivnit mohou. Renderujete-li přímo vlastní instancí Texy s closure nebo `imageBasePath`, náhled tyto vlivy neuvidí.

## `valid-syntax-keys.json`

Registr platných syntaxí Texy 4. Obsahuje **plochý seznam řetězců** – všechny nativní syntaxe Texy 4.

**Cesta:** `Texyla/config/valid-syntax-keys.json`

**Použití:**
- PHP: `Config::loadValidSyntaxKeys()`
- TS: `getValidSyntaxKeys()` (v `syntax-registry.ts`)

**Údržba:** Když Texy 4 přidá novou syntaxi, doplňte ji do registru. Jinak ji Texyla odmítne (v `apply()`) nebo vyřadí s varováním (v `extract()`).

## `endpoint-content-type.json`

Definuje Content-Type hlavičky pro HTTP komunikaci mezi JS a PHP endpointem.

**Cesta:** `Texyla/config/endpoint-content-type.json`

```json
{
    "request": "application/json; charset=utf-8",
    "response": "application/json; charset=utf-8"
}
```

**Použití:**
- PHP: `Config::loadEndpointContentType()`
- TS: `getEndpointRequestContentType()` / `getEndpointResponseContentType()` (v `endpoint-content-type.ts`)

**Důležité:** Dodávaná hodnota je `application/json; charset=utf-8` a JS klient ji posílá. Endpoint porovnává Content-Type požadavku s hodnotou `request` z tohoto souboru a jiný odmítne (HTTP 415); loader ale přesnou hodnotu nevynucuje — kontroluje jen přítomnost klíčů a to, že jsou řetězce, jinak vyhodí `RuntimeException`.
