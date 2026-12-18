# Bezpečnost

Texyla je editor a náhled pro Texy 4. **Není bezpečnostní filtr** — bezpečné zpracování HTML zajišťuje Texy a jeho Safe Mode. Texyla jen zprostředkovává konfiguraci a zobrazuje výsledek.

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

Endpoint používá tyto konstanty (musí být definované před použitím):

| Konstanta | Typ | Význam |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int` | Max. velikost celého HTTP těla v bajtech. |
| `TEXYLA_MAX_INPUT_LENGTH` | `int` | Max. délka textu v počtu znaků. |
| `TEXYLA_LOG_ERRORS` | `bool` | Zda logovat chyby přes `error_log()`. |

**Pozn.:** Pokud konstanty nejsou definované, Endpoint vrátí HTTP 500. To je záměr — bezpečnostní politika se nikdy nesmí tiše změnit na jinou.

**Příklad definice** (v `texyla-endpoint.php` nebo vstupním skriptu):

```php
define('TEXYLA_MAX_INPUT_LENGTH', 65536);
define('TEXYLA_MAX_REQUEST_SIZE', 1048576);
define('TEXYLA_LOG_ERRORS', false);
```

## Serverový strop

Konfiguraci instance posílá klient, protože endpoint nezná kontext hostitelské aplikace. Server ale musí mít možnost určit, co je na něm přípustné. K tomu slouží **serverový strop**: pole ve stejném tvaru, jako má konfigurace instance.

Strop načítá `Texyla\Config::loadServerConfig(?string $configDir = null)`. Hledá v tomto pořadí:

1. `$configDir/texyla-security.json` – adresář předaný jako argument funkce. `Endpoint` ho nepředává, takže pro `new Endpoint()` tento krok neplatí.
2. `TEXYLA_CONFIG_DIR/texyla-security.json` – konstanta definovaná hostitelskou aplikací.
3. `Texyla/config/texyla-security.json` – soubor dodávaný s knihovnou.

Chceš-li pro konkrétní endpoint použít jiný adresář než `TEXYLA_CONFIG_DIR`, načti strop sám a předej ho přes `serverConfig`:

```php
(new Texyla\Endpoint(
    serverConfig: Texyla\Config::loadServerConfig(__DIR__ . '/../config'),
))->handle();
```

Pozor: takto se soubor čte už při vytvoření `Endpoint`, mimo `handle()`. Rozbitý soubor tedy vyhodí `RuntimeException` dřív, než ho `handle()` stihne zachytit a vrátit jako JSON chybu 500. Konstanta `TEXYLA_CONFIG_DIR` se čte až uvnitř `handle()`, a proto je pro běžné použití vhodnější.

Soubor v adresáři aplikace se použije, jen když existuje. Když neexistuje, sáhne se po dodávaném. Když existuje a je rozbitý (neplatný JSON nebo struktura), Endpoint vrátí HTTP 500 – bezpečnostní politika se nikdy nesmí tiše změnit na jinou.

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

Soubor dodávaný s Texylou obsahuje rozumný výchozí strop: běžné formátování, odkazy, seznamy, tabulky, obrázky a bloky kódu ano; raw HTML (`html/tag`, `block/html`) a `script` ne.

**Pravidla:**
- Strop může jen **zúžit**, nikdy rozšířit (průnik, ne sloučení).
- Co strop nezmíní, zůstává na klientovi.
- Klíč `allowedSyntax` nebo `htmlPolicy`, který klient vůbec neposlal, se stropem nedoplňuje.
- U `config` serverová hodnota přebíjí klientskou a vynucuje se vždy, i když klient blok `config` vynechal nebo poslal neplatně.
- Každé omezení se ohlásí varováním (`SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`).
- Neplatný strop je chyba nasazení: `InvalidArgumentException` → HTTP 500.

**Konstruktor má přednost před souborem:**

```php
// HTTP endpoint (texyla-endpoint.php)
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop

// Programové volání (PHP aplikace)
$html = (new Texyla\Endpoint())->render($text, $config);                        // strop z texyla-security.json
$html = (new Texyla\Endpoint(serverConfig: []))->render($text, $config);        // bez stropu
$html = (new Texyla\Endpoint(serverConfig: $jinyStrop))->render($text, $config); // vlastní strop
```

**Pozn.:** `handle()` je pro HTTP, `render()` pro programové volání. Oba používají `getServerConfig()` (pokud není `serverConfig` zadán v konstruktoru, načte se z `texyla-security.json`).

## HTML politika

Bezpečnost HTML výstupu zajišťuje **Texy** prostřednictvím `htmlPolicy`. Texyla jen předává konfiguraci.

- `allowedTags` — povolené HTML tagy a atributy.
- `allowedClasses` — povolené CSS třídy.
- `allowedStyles` — povolené inline styly.

**Doporučený výchozí stav:** `allowedTags: false`, `allowedClasses: false`, `allowedStyles: false` (žádné HTML).

**Pozn.:** Pokud hostitel povolí `allowedTags: true`, povolí **všechny** HTML tagy (včetně `<script>`). To je **nebezpečné** — hostitel by měl explicitně uvést povolené tagy.

## Ochrana proti XSS

**Náhled** zobrazuje HTML z endpointu přes `innerHTML`. To je bezpečné **jen tehdy**, pokud:
1. Serverový strop zakazuje `html/tag`, `block/html` a `script`.
2. Nebo je `htmlPolicy` nastavena tak, že žádné nebezpečné tagy neprojdou.

**Pokud hostitel povolí HTML**, musí zajistit, že povolené tagy jsou bezpečné (žádné `<script>`, `onclick`, atd.).

**Doporučení:** Do dodávaného stropu přidat `htmlPolicy.allowedTags: false` (nebo explicitně zakázat `html/tag`, `block/html`, `script`).

**Pozn.:** Náhled v `innerHTML` je **self-XSS** — útočník může podstrčit HTML sám sobě. Reálné riziko nastává, pokud se náhled zobrazuje **jinému uživateli** (např. moderace). V takovém případě musí hostitel zajistit, že HTML je bezpečné (přes `htmlPolicy` nebo serverový strop).

## Content-Type a metoda

Endpoint vyžaduje:

- **Metodu:** `POST` (jinak `405`).
- **Content-Type:** `application/json; charset=utf-8` (přesně, jinak `415`).

**Hlavičky odpovědi:**
- `Content-Type: application/json; charset=utf-8`
- `X-Content-Type-Options: nosniff`
- `Cache-Control: no-store`

## Logování

- Chyby se logují přes `error_log()` s prefixem `[TEXYLA][ERROR]`.
- Logování lze vypnout pomocí `TEXYLA_LOG_ERRORS`.
- **Klient nikdy nedostane interní podrobnosti** (text výjimky, cesty, stack trace).
- Pokud je `securityConfig` nedostupný (např. chybí konstanty), loguje se vždy.
- Varování z `Config::apply()` se **nelogují** — jdou do `messages.warning` v odpovědi.

## Omezení vstupu

Endpoint používá dva nezávislé limity:

- `TEXYLA_MAX_REQUEST_SIZE` — max. velikost celého HTTP těla v bajtech.
- `TEXYLA_MAX_INPUT_LENGTH` — max. délka textu v počtu znaků.

**Pozn.:** Čtení vstupu je omezené — `PhpInputStream::read()` čte jen `maxRequestSize + 1` bajtů. Pokud je vstup větší, Endpoint vrátí `413` bez načtení celého těla.

## Co Texyla neřeší

- **Autentizaci** — musí zajistit hostitelská aplikace.
- **CSRF** — musí zajistit hostitelská aplikace.
- **Rate limiting** — musí zajistit hostitelská aplikace (nebo webserver).
- **Ochranu proti DoS/DDoS** — musí zajistit webserver/hosting.
- **Šifrování** — musí zajistit webserver (TLS).

## Doporučení pro nasazení

1. **Definujte bezpečnostní konstanty** v `texyla-endpoint.php` (nebo vstupním skriptu).
2. **Definujte serverový strop** v `texyla-security.json` (nebo přes `TEXYLA_CONFIG_DIR`).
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
| 1 | Omezení délky vstupního textu (`maxInputLength`) | ✅ Vyřešeno — text se nezkracuje, požadavek se odmítne. |
| 2 | Logování chyb (`error_log()`, prefix, vypnutí) | ✅ Vyřešeno. |
| 3 | HTML policy pro jednotlivé editory | ✅ Vyřešeno — konfigurace je součástí requestu. |
| 4 | Struktura zpráv v JSON (`messages.error`, `messages.warning`) | ✅ Vyřešeno. |
| 5 | Omezení velikosti HTTP požadavku (`maxRequestSize`) | ✅ Vyřešeno — čtení je omezené. |
| 6 | Opakované odesílání náhledu (deaktivace tlačítka) | ✅ Vyřešeno — JS deaktivuje tlačítko během požadavku. |
| 7 | DoS / DDoS (rozdělení odpovědností) | ✅ Vyřešeno — viz tabulka výše. |
| 8 | HTTP statusy a odpovědi Endpointu | ✅ Vyřešeno — viz `json-contract.md`. |
```

