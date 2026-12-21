<?php

declare(strict_types=1);

// Demo Texyly. Žije ve veřejném adresáři `public/texyla/`, kam příkaz
// `php bin/texyla publish` zapisuje i JavaScript, motivy a endpoint.
// Dokud nejsou publikované, není co zobrazit.

if (!is_file(__DIR__ . '/texyla.js')) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Soubory Texyly ještě nejsou publikované.\nSpusťte: php bin/texyla publish\n";

    exit;
}

require __DIR__ . '/../../vendor/autoload.php';

use Texy\Texy;
use Texyla\Config;

// Jeden text, tři různá nastavení Texy. Každá textarea má vlastní
// instanci Texy, takže i vlastní konfiguraci – přesně to, co umí
// Texyla přenést do JavaScriptu a poslat zpět endpointu.

$cleaner = require __DIR__ . '/../../demo/demoTexyCleaner.php';
$profiles = require __DIR__ . '/../../demo/demoTexyProfiles.php';

if (!is_array($profiles)) {
    $profiles = [];
}

$profileNames = ['admin', 'forum', 'lite'];

$text = file_get_contents(__DIR__ . '/../../demo/demo.txt');

if ($text === false) {
    $text = '';
}

// Demo může běžet z docrootu `/` i z `/public/texyla/`. Cesty k assetům
// a endpointu proto odvodíme z adresáře, ve kterém leží tento skript.
$scriptName = $_SERVER['SCRIPT_NAME'] ?? '/texyla/index.php';
$scriptName = str_replace('\\', '/', $scriptName);

// Když server vrátí adresář místo index.php, chovej se, jako by šlo o index.php.
if (str_ends_with($scriptName, '/')) {
    $scriptName .= 'index.php';
}

$basePath = rtrim(dirname($scriptName), '/');

if ($basePath === '.' || $basePath === '/') {
    $basePath = '';
}

$endpoint = $basePath . '/texyla-endpoint.php';
$assetsBase = $basePath;

// Lidsky editovatelná mapa toolbaru. Když chybí, použije se mapa
// zabudovaná v texyla.js.
$toolbar = null;
$toolbarFile = __DIR__ . '/toolbar.json';

if (is_file($toolbarFile)) {
    $decoded = json_decode(
        (string) file_get_contents($toolbarFile),
        true,
        512,
        JSON_THROW_ON_ERROR,
    );

    if (!is_array($decoded)) {
        throw new RuntimeException('toolbar.json musí obsahovat objekt.');
    }

    $toolbar = $decoded;
}

// Téma se vybírá pro celou stránku, aby šla porovnat i vizuální stránka.
$themes = ['classic', 'light', 'modern'];
$theme = 'modern';

if (isset($_GET['theme']) && is_string($_GET['theme']) && in_array($_GET['theme'], $themes, true)) {
    $theme = $_GET['theme'];
}

// Verze assetů = čas změny CSS tématu, aby prohlížeč nesáhl po staré kopii.
$themeFile = __DIR__ . '/themes/' . $theme . '/theme.css';
$themeMtime = is_file($themeFile) ? filemtime($themeFile) : false;
$themeVersion = $themeMtime === false ? '' : (string) $themeMtime;

/**
 * Sestaví Texy pro jeden profil. Cleaner nejdřív všechno zakáže,
 * profil pak povolí, co potřebuje.
 *
 * @param array<string, mixed> $settings
 */
$buildTexy = static function (array $settings, mixed $cleaner): Texy {
    $texy = new Texy();

    if (is_array($cleaner)) {
        Config::apply($texy, $cleaner);
    }

    Config::apply($texy, $settings);

    return $texy;
};

/** @var array<string, array{attributes: array<string, string>, syntaxes: int}> $editors */
$editors = [];

foreach ($profileNames as $name) {
    $settings = $profiles[$name] ?? [];
    $settings = is_array($settings) ? $settings : [];

    $texy = $buildTexy($settings, $cleaner);
    $allowed = $texy->allowedSyntax;
    $enabled = 0;

    foreach ($allowed as $flag) {
        if ($flag === true) {
            $enabled++;
        }
    }

    $editors[$name] = [
        'attributes' => Texyla\editor()->getAttributes(
            $texy,
            $endpoint,
            $theme,
            $assetsBase,
            $themeVersion,
            languageSwitch: true,
            toolbar: $toolbar,
            // Počítadlo bajtů: limit je velikost databázového pole
            // aplikace, aby se text při zápisu vešel bez uříznutí
            // nebo chyby. Demo žádné pole nemá, 1500 B je cvičná
            // hodnota těsně nad délkou demo textu (1351 B), aby šlo
            // překročení snadno vyzkoušet. Editor jen varuje, nic
            // nevynucuje a limit se neposílá do endpointu.
            maxBytes: 1500,
        ),
        'syntaxes' => $enabled,
    ];
}

?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="utf-8">
    <title>Texyla – demo (tři nastavení Texy)</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="icon" href="<?= htmlspecialchars($assetsBase, ENT_QUOTES, 'UTF-8') ?>/texyla.png">
    <style>
        body { font: 15px/1.5 system-ui, sans-serif; margin: 1.5rem auto; max-width: 52rem; padding: 0 1rem; color: #1f2328; }
        h1 { font-size: 1.5rem; }
        h2 { font-size: 1.15rem; margin-top: 2.5rem; }
        .hint { color: #6b7280; font-size: 13px; margin: 0.25rem 0 0.75rem; }
        nav a { margin-right: 0.75rem; }
    </style>
</head>
<body>
    <h1>Texyla demo — jeden text, tři nastavení Texy</h1>

    <p>Stejný obsah v <code>demo.txt</code>, tři různá nastavení Texy.
       Rozdíl je vidět hlavně v náhledu (tlačítko <em>Náhled</em> pod editorem).</p>

    <p class="hint">Profily <strong>admin</strong>, <strong>forum</strong> a <strong>lite</strong>
       jsou testovací profily tohoto dema. Nejsou to výchozí profily Texy
       ani doporučená produkční nastavení. Liší se i <code>headingTop</code>:
       admin nabízí H1–H4, forum H2–H5 a lite H3–H6.</p>

    <nav>
        Téma:
        <?php foreach ($themes as $item): ?>
            <?php if ($item === $theme): ?>
                <strong><?= htmlspecialchars($item, ENT_QUOTES, 'UTF-8') ?></strong>
            <?php else: ?>
                <a href="?theme=<?= rawurlencode($item) ?>"><?= htmlspecialchars($item, ENT_QUOTES, 'UTF-8') ?></a>
            <?php endif ?>
        <?php endforeach ?>
    </nav>

    <?php foreach ($editors as $name => $editor): ?>
        <h2>Profil: <?= htmlspecialchars($name, ENT_QUOTES, 'UTF-8') ?></h2>
        <p class="hint">Povoleno <?= $editor['syntaxes'] ?> syntaxí Texy.</p>

        <textarea name="content_<?= htmlspecialchars($name, ENT_QUOTES, 'UTF-8') ?>" rows="12" <?php foreach ($editor['attributes'] as $attr => $value): ?>
            <?= $attr ?>="<?= $value ?>"
        <?php endforeach ?>><?= htmlspecialchars($text, ENT_QUOTES | ENT_HTML5, 'UTF-8') ?></textarea>
    <?php endforeach ?>

    <script src="<?= htmlspecialchars($assetsBase, ENT_QUOTES, 'UTF-8') ?>/texyla.js?v=<?= filemtime(__DIR__ . '/texyla.js') ?>"></script>

</body>
</html>
