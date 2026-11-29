```markdown
# Bezpečnost

## `TEXYLA_ENTRY`

PHP soubory v balíčku `Texyla/PHP/` (kromě `functions.php`) kontrolují, zda je definována konstanta `TEXYLA_ENTRY`:

```php
if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}
```

**Hostitelská aplikace musí definovat `TEXYLA_ENTRY` ve svém vstupním skriptu** před použitím Texyly:

```php
define('TEXYLA_ENTRY', true);
require __DIR__ . '/vendor/autoload.php';
```

To zabraňuje přímému HTTP přístupu k PHP souborům balíčku.

**Poznámka:** `functions.php` je výjimka – načítá se přes `composer.json` `files` autoload při každém `require vendor/autoload.php`. Kdyby měl kontrolu, rozbil by se autoload.

## Výchozí stav: vše zakázáno

`Config::apply()` vždy začíná s **vše zakázáno**:

- `allowedSyntax` = všechny syntaxe `false`
- `htmlPolicy->allowedTags` = `false`
- `htmlPolicy->allowedClasses` = `false`
- `htmlPolicy->allowedStyles` = `false`

Povolí se jen to, co je explicitně v konfiguraci.

## Co endpoint nepodporuje

Endpoint **nepřijímá**:

- Callbacky (closure)
- Vlastní renderery
- Vlastní syntaxe
- AST průchody

To znamená, že přes JSON nelze propašovat spustitelný kód. I když útočník pošle nevalidní JSON, endpoint vrátí chybu a nic nespustí.

## Doporučení pro hostitelskou aplikaci

1. **Definujte `TEXYLA_ENTRY`** ve vstupním skriptu.
2. **Omezte přístup k endpointu** – pokud možno na stejnou doménu, s CSRF tokenem.
3. **Používejte bezpečný režim** pro komentáře:

```php
$texy = new Texy();
\Texy\Configurator::safeMode($texy);
```

4. **Nepovolujte `html/tag`**, pokud nechcete, aby uživatelé psali HTML.
5. **Nepovolujte `script`** (directives) vždy.
6. **Používejte `allowedTags`** s minimální sadou tagů a atributů.
```