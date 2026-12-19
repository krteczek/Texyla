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
├── toolbar.json              nastavení toolbaru (můžete ho upravit)
├── themes/<motiv>/…          CSS, používané ikony, vlajky a obrázky motivů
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
| `--icon=NAME` | publikovat navíc tuto ikonu (např. `--icon=Cup`); lze opakovat |
| `--all-icons` | publikovat všechny ikony, ne jen používané |
| `--force` | přepsat i soubory, které jste upravili |
| `--check` | nic nezapisovat; návratový kód 1, když jsou soubory neaktuální |

## Ikony

Motiv `classic` obsahuje stovky ikon, ale panel jich používá jen několik desítek. Příkaz proto publikuje **jen ikony, které se opravdu používají**:

- ikony z `toolbar.json` (z toho v cíli, pokud jste ho upravili, i z toho, který dodává knihovna),
- ikony, na které odkazuje přímo kód editoru (`Texyla/config/required-icons.json`, např. `Error` nebo nadpisy),
- ikony z `--icon=NAME`.

Vlajky jazyků a obrázky motivu se publikují vždy. Díky tomu má běžná instalace kolem 50 souborů místo více než tisíce. Chcete-li jinou ikonu, nejspolehlivější je změnit `icon` v `toolbar.json` (trvale se zachová). `--icon` se **nepamatuje**: při další publikaci bez něj se ikona odstraní, takže ho přidejte i do `post-update-cmd`. S `--all-icons` se publikuje všechno.

## Jak se chrání vaše úpravy

Soubor se přepíše jen tehdy, když chybí, je shodný, nebo se od minulé publikace nezměnil (podle otisku v manifestu). Jinak zůstane beze změny a nová verze se uloží vedle jako `soubor.new`; příkaz to vypíše a skončí s kódem 0. Až změny sloučíte, `.new` zmizí při další publikaci. Soubory, které knihovna už nedodává (například smazaný motiv), se odstraní, jen pokud je neupravujete.

Cílový adresář nesmí obsahovat ani být uvnitř `vendor/` nebo knihovny; posuzuje se skutečná cesta po rozřešení symlinků a přes symlink uvnitř cíle se nezapisuje ani nemaže. Cizí `*.new` soubory se nepřepisují ani nemažou. Zápis je atomický, takže přerušení nenechá rozbitý soubor; manifest se zapisuje poslední a další publikace si ho sama srovná. Dočasné soubory po přerušení se po hodině uklízejí, případná záloha `*.bak-*` zůstává a ohlásí se varováním. Celá publikace běží pod výhradním zámkem mimo cílový adresář (soubor v systémovém dočasném adresáři, název je otisk cesty cíle); souběžná publikace do téhož cíle selže hned a `publish --check` bere tentýž zámek sdíleně, takže počká na běžící publikaci a v cíli přitom nic nevytváří ani nemění.

## Aktualizace

Po každé aktualizaci knihovny spusťte `publish` znovu, aby JavaScript, endpoint a PHP zůstaly ve stejné verzi. Zautomatizujete to v `composer.json` aplikace:

```json
"scripts": {
    "post-update-cmd": "vendor/bin/texyla publish"
}
```

V CI aplikace pak stačí `vendor/bin/texyla publish --check`.
