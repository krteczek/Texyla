# Bezpečnostní konfigurace

Endpoint používá tyto konstanty (musí být definované před použitím):

| Konstanta | Typ | Význam |
|---|---|---|
| `TEXYLA_MAX_REQUEST_SIZE` | `int` | Max. velikost celého HTTP těla v bajtech. |
| `TEXYLA_MAX_INPUT_LENGTH` | `int` | Max. délka textu v počtu znaků. |
| `TEXYLA_LOG_ERRORS` | `bool` | Zda logovat chyby přes `error_log()`. |

**Pozn.:** Pokud `TEXYLA_MAX_REQUEST_SIZE` nebo `TEXYLA_MAX_INPUT_LENGTH` nejsou definované, Endpoint vrátí HTTP 500 (a zaloguje chybu, pokud je `TEXYLA_LOG_ERRORS` dostupné).

## Serverový strop (volitelný)

Konfiguraci instance posílá klient, protože endpoint nezná kontext hostitelské aplikace. Server ale musí mít možnost určit, co je na něm přípustné. K tomu slouží **serverový strop**: pole ve stejném tvaru, jako má konfigurace instance.

Strop se hledá v tomto pořadí:

1. `$configDir/texyla-security.json` – adresář předaný konstruktoru Endpointu,
2. `TEXYLA_CONFIG_DIR/texyla-security.json` – konstanta definovaná hostitelskou aplikací,
3. `Texyla/config/texyla-security.json` – soubor dodávaný s knihovnou.

Soubor v adresáři aplikace se použije, jen když existuje. Když neexistuje, sáhne se po dodávaném. Když existuje a je rozbitý (neplatný JSON nebo struktura), Endpoint vrátí HTTP 500 – bezpečnostní politika se nikdy nesmí tiše změnit na jinou.

Cestu k adresáři s konfigurací definuje aplikace ve svém vstupním skriptu:

```php
define('TEXYLA_CONFIG_DIR', __DIR__ . '/config');
// Texyla pak hledá {TEXYLA_CONFIG_DIR}/texyla-security.json
```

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

Pravidla:

- strop může jen **zúžit**, nikdy rozšířit (průnik, ne sloučení),
- co strop nezmíní, zůstává na klientovi,
- klíč, který klient vůbec neposlal, se stropem nedoplňuje,
- u `config` serverová hodnota přebíjí klientskou,
- každé omezení se ohlásí varováním (`SERVER_RESTRICTED_SYNTAX`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_FORCED_CONFIG`),
- neplatný strop je chyba nasazení: `InvalidArgumentException` → HTTP 500.

Konstruktor má přednost před souborem: `new Texyla\Endpoint()` použije soubor, `new Texyla\Endpoint(serverConfig: [...])` ho přebije a `serverConfig: []` strop úplně vypne:

```php
(new Texyla\Endpoint())->handle();                        // strop z texyla-security.json
(new Texyla\Endpoint(serverConfig: []))->handle();        // bez stropu
(new Texyla\Endpoint(serverConfig: $jinyStrop))->handle(); // vlastní strop
```

Bez `serverConfig` v souboru (nebo s `null`) server nic neomezuje. Texyla tak nerozhoduje za hostitelskou aplikaci.
