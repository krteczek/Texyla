<?php

declare(strict_types=1);

// The Texyla demo. It lives in the public `public/texyla/` directory,
// where the `php bin/texyla publish` command also writes the JavaScript,
// themes and endpoint. Until they are published, there is nothing to show.

if (!is_file(__DIR__ . '/texyla.js')) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Soubory Texyly ještě nejsou publikované.\nSpusťte: php bin/texyla publish\n";

    exit;
}

require __DIR__ . '/../../vendor/autoload.php';

use Texy\Texy;
use Texyla\Config;

// One text, three different Texy settings. Each textarea has its own
// Texy instance and thus its own configuration – exactly what Texyla
// can transfer to JavaScript and send back to the endpoint.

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

// The demo can run from the docroot `/` as well as from `/public/texyla/`. The
// asset and endpoint paths are therefore derived from this script's directory.
$scriptName = $_SERVER['SCRIPT_NAME'] ?? '/texyla/index.php';
$scriptName = str_replace('\\', '/', $scriptName);

// If the server returns a directory instead of index.php, treat it as index.php.
if (str_ends_with($scriptName, '/')) {
    $scriptName .= 'index.php';
}

$basePath = rtrim(dirname($scriptName), '/');

if ($basePath === '.' || $basePath === '/') {
    $basePath = '';
}

$endpoint = $basePath . '/texyla-endpoint.php';
// The admin profile is broader than the shipped server ceiling
// (CSS classes and inline styles), so its preview goes to the demo
// admin endpoint with the demo ceiling in demo/config/. Forum and
// lite stay on the published endpoint with the shipped ceiling.
$adminEndpoint = $basePath . '/demo-admin-endpoint.php';
$assetsBase = $basePath;

// Human-editable toolbar map. If it is missing, the map built into
// texyla.js is used.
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

// The theme is chosen for the whole page so the visuals can be compared too.
$themes = ['classic', 'light', 'modern'];
$theme = 'modern';

if (isset($_GET['theme']) && is_string($_GET['theme']) && in_array($_GET['theme'], $themes, true)) {
    $theme = $_GET['theme'];
}

// Asset version = theme CSS modification time, so no stale copy is served.
$themeFile = __DIR__ . '/themes/' . $theme . '/theme.css';
$themeMtime = is_file($themeFile) ? filemtime($themeFile) : false;
$themeVersion = $themeMtime === false ? '' : (string) $themeMtime;

/**
 * Builds Texy for one profile. The cleaner first disables everything,
 * then the profile enables what it needs.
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
            $name === 'admin' ? $adminEndpoint : $endpoint,
            $theme,
            $assetsBase,
            $themeVersion,
            languageSwitch: true,
            toolbar: $toolbar,
            // Byte counter: the limit is the size of the application's
            // database field, so the text fits when stored without
            // truncation or an error. The demo has no field; 1500 B is
            // a practice value just above the demo text length (1275 B)
            // so exceeding it is easy to try. The editor only warns,
            // enforces nothing, and the limit is not sent to the endpoint.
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
        /* Demo CSS for the preview. The preview inherits the CSS of the
           page the editor runs in, so this demo styles the rendered
           result itself – table borders, quotes, code. On a target
           website its own CSS decides; Texyla themes do not style the
           preview content. */
        .texyla-preview-rendered table { border-collapse: collapse; margin: 0.5em 0; }
        .texyla-preview-rendered th, .texyla-preview-rendered td { border: 1px solid #c8ccd0; padding: 4px 8px; }
        .texyla-preview-rendered th { background: #f0f2f4; text-align: left; }
        .texyla-preview-rendered blockquote { border-left: 3px solid #c8ccd0; margin: 0.5em 0; padding: 0.1em 0 0.1em 0.8em; color: #444; }
        .texyla-preview-rendered pre { background: #f0f2f4; padding: 0.6em 0.8em; overflow-x: auto; }
        .texyla-preview-rendered code { background: #f0f2f4; padding: 0 0.25em; }
        .texyla-preview-rendered pre code { background: none; padding: 0; }
    </style>
</head>
<body>
    <h1>Texyla demo — jeden text, tři nastavení Texy</h1>

    <p>Stejný obsah v <code>demo.txt</code>, tři různá nastavení Texy.
       Rozdíl je vidět hlavně v náhledu (tlačítko <em>Náhled</em> pod editorem).</p>

    <p class="hint">Profily <strong>admin</strong>, <strong>forum</strong> a <strong>lite</strong>
       jsou testovací profily tohoto dema. Nejsou to výchozí profily Texy
       ani doporučená produkční nastavení. Liší se i <code>headingTop</code>:
       admin nabízí H1–H4 a forum H2–H5, lite nadpisy nemá. Posun úrovní
       je záměr: stejný text dá v různých profilech různé úrovně nadpisů,
       jako příspěvek pod titulkem vlákna. Lite je komentářový profil:
       tučné, kurzíva, seznamy, citace, holé URL a smajlíky. Admin je
       plný profil včetně CSS tříd a inline stylů; jeho náhled proto běží
       přes vlastní demo endpoint s vlastním stropem
       (<code>demo/config/texyla-security.json</code>), zatímco forum a lite
       drží dodávaný strop. <span lang="en">Admin is the full profile,
       including CSS classes and inline styles; its preview therefore runs
       through a dedicated demo endpoint with its own ceiling
       (<code>demo/config/texyla-security.json</code>), while forum and lite
       keep the shipped ceiling.</span></p>

    <p class="hint">Vzhled náhledu dává CSS této demo stránky (hranice tabulek,
       citace, kód). Náhled dědí CSS stránky, ve které editor běží; na cílovém
       webu rozhoduje jeho vlastní CSS. <span lang="en">The preview look comes
       from this demo page's CSS (table borders, quotes, code). The preview
       inherits the CSS of the page the editor runs in; on the target website
       its own CSS decides.</span></p>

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
