# Publikace do veřejného adresáře

Texyla se instaluje přes Composer, ale část knihovny musí být dostupná z webu: JavaScript, CSS motivů, ikony a **endpoint**, na který se editor připojuje kvůli náhledu. Zkopírujete je jedním příkazem:

```bash
vendor/bin/texyla publish
```

Všechno se zapíše do **vlastního adresáře `public/texyla/`**. Příkaz nikdy nezapisuje mimo něj, takže nemůže přepsat soubory vaší aplikace (třeba obecný adresář `assets/`).

## Co vznikne

```
public/texyla/
├── texyla.js                 JavaScript editoru
├── texyla.png
├── themes/<motiv>/…          CSS, ikony a obrázky motivů
├── texyla-endpoint.php       endpoint pro AJAX náhled
└── .texyla-manifest.json     otisky souborů (pro bezpečné aktualizace)
```

Endpoint se vygeneruje se správnou cestou k `vendor/autoload.php` podle toho, kam publikujete. Limity vstupu a nastavení stropu (`TEXYLA_*`) si v něm upravíte přímo.

V šabloně editoru pak uvedete:

```php
$attributes = (new Texyla\Editor())->getAttributes(
    $texy,
    '/texyla/texyla-endpoint.php',  // adresa endpointu
    assetsBaseUrl: '/texyla',       // kde leží texyla.js a themes/
);
```

## Možnosti

| Přepínač | Význam |
| --- | --- |
| `--target=DIR` | cílový adresář (výchozí `public/texyla` vedle `vendor/`) |
| `--theme=NAME` | publikovat jen tento motiv; lze opakovat (výchozí všechny) |
| `--force` | přepsat i soubory, které jste upravili |
| `--check` | nic nezapisovat; návratový kód 1, když jsou soubory neaktuální |

## Jak se chrání vaše úpravy

Soubor se přepíše jen tehdy, když chybí, je shodný, nebo se od minulé publikace nezměnil (podle otisku v manifestu). Jinak zůstane beze změny a nová verze se uloží vedle jako `soubor.new`; příkaz to vypíše a skončí s kódem 0. Až změny sloučíte, `.new` zmizí při další publikaci. Soubory, které knihovna už nedodává (například smazaný motiv), se odstraní, jen pokud je neupravujete.

Cílový adresář nesmí obsahovat ani být uvnitř `vendor/` nebo knihovny.

## Aktualizace

Po každé aktualizaci knihovny spusťte `publish` znovu, aby JavaScript, endpoint a PHP zůstaly ve stejné verzi. Zautomatizujete to v `composer.json` aplikace:

```json
"scripts": {
    "post-update-cmd": "vendor/bin/texyla publish"
}
```

V CI aplikace pak stačí `vendor/bin/texyla publish --check`.
