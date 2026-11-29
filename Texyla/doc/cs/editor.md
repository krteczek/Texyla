```markdown
# Editor a toolbar

JavaScriptová část Texyly.

## Inicializace

Editor se inicializuje automaticky při načtení stránky:

```html
<script src="Texyla/Js/config/buttons.js"></script>
<script src="Texyla/Js/config/order.js"></script>
<script src="Texyla/Js/texyla.js"></script>
```

Najde všechny `<textarea data-texyla="1">` a obalí je editorem.

## Atributy textarea

| Atribut | Význam |
|---|---|
| `data-texyla` | `"1"` – marker pro inicializaci |
| `data-texyla-config` | JSON konfigurace Texy (výstup `Config::toJson()`) |
| `data-endpoint` | URL AJAX endpointu |
| `data-theme` | Název tématu (`default`, `classic`) |
| `data-assets-base` | Základní cesta k `themes/`, `Js/` |

## Toolbar

Toolbar se generuje **dynamicky** z `allowedSyntax`. Tlačítka definujete v `Texyla/Js/config/buttons.js`, pořadí v `Texyla/Js/config/order.js`.

### `buttons.js`

Mapa `Texy klíč → definice tlačítka`:

```js
window.TexylaButtons = {
    'phrase/strong': {
        label: 'B',
        icon: 'bold.png',
        marker: '**',
        title: 'Tučné',
        group: 'format',
    },
    // ...
};
```

| Vlastnost | Význam |
|---|---|
| `label` | Text nebo symbol na tlačítku |
| `marker` | Co se vloží do textarea (nebo speciální akce: `LINK`, `IMAGE`, `TABLE`, …) |
| `title` | Tooltip |
| `icon` | Volitelně cesta k PNG/SVG ikoně (v `themes/<theme>/icons/`) |
| `group` | Skupina – při změně skupiny se vloží oddělovač |

### `order.js`

Pole klíčů v pořadí, v jakém se mají zobrazit:

```js
window.TexylaOrder = [
    'phrase/strong',
    'phrase/em',
    // ...
];
```

**Klíče, které nejsou v `order.js`, se nezobrazí**, i když jsou v `allowedSyntax` `true`.

## Speciální markery

Některé markery nejsou jen text, ale spouští složitější vkládání:

| Marker | Akce |
|---|---|
| `LINK` | Vloží `"text":[https://]` a umístí kurzor do URL |
| `URL` | Vloží `https://` |
| `EMAIL` | Vloží `user@example.com` |
| `IMAGE` | Vloží `[* https:// .(popisek) *]` |
| `FIGURE` | Vloží obrázek s popisem |
| `CODE` | Vloží `/---code` blok |
| `PRE` | Vloží `/---pre` blok |
| `TABLE` | Vloží tabulku |
| `DEF` | Vloží definiční seznam |
| `EMO` | Vloží `:-)` |

## Náhled

Tlačítko „Náhled" odešle AJAX požadavek na `data-endpoint` s JSON kontraktem (viz [JSON kontrakt](json-contract.md)).

- Při úspěchu zobrazí HTML v `<div class="texyla-preview">`.
- Při chybě zachová text a zobrazí chybovou zprávu.
- Přepíná mezi režimem „Editovat" a „Náhled".

## Eventy

Editor vysílá custom eventy na textarea:

- `texyla:preview:success` – náhled úspěšně vyrenderován (`detail.html`)
- `texyla:preview:error` – náhled selhal (`detail.error`)

## Témata

Témata jsou v `Texyla/themes/<name>/theme.css`. Načítají se dynamicky podle `data-theme`.

Vytvoření nového tématu:

1. Vytvořte `Texyla/themes/moje/theme.css`.
2. V textarea nastavte `data-theme="moje"`.

## Legacy prohlížeče

Pokud prohlížeč nepodporuje `fetch`, `Promise` nebo `Object.assign`, editor se nezobrazí a místo něj se zobrazí upozornění. Textarea zůstává funkční pro běžný submit.
```