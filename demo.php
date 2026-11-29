<?php

declare(strict_types=1);

define('TEXYLA_ENTRY', true);

require __DIR__ . '/vendor/autoload.php';

use Texy\Texy;
use Texyla\Config;
use Texyla\Endpoint;

$texyDemo = new Texy();

// 1. Vyčistit: vše zakázáno (demo ukazuje, jak by to dělala aplikace)
$cleaner = require __DIR__ . '/demoTexyCleaner.php';
if (is_array($cleaner)) {
    try {
        Config::apply($texyDemo, $cleaner);
    } catch (\InvalidArgumentException $e) {
        http_response_code(500);
        echo 'Chyba v demoTexyCleaner.php: ' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8');
        exit;
    }
}

// 2. Načíst profily
$profiles = require __DIR__ . '/demoTexyProfiles.php';
if (!is_array($profiles)) {
    $profiles = [];
}

$profile = 'default';
if (isset($_GET['profile']) && is_string($_GET['profile']) && isset($profiles[$_GET['profile']])) {
    $profile = $_GET['profile'];
}

$settingsTexy = $profiles[$profile] ?? $profiles['default'] ?? [];

// 3. Aplikovat profil
try {
    Config::apply($texyDemo, $settingsTexy);
} catch (\InvalidArgumentException $e) {
    http_response_code(500);
    echo 'Chyba v demoTexyProfiles.php: ' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8');
    exit;
}

// 4. Text a konfigurace pro textarea
$text = file_get_contents(__DIR__ . '/demo.txt');
if ($text === false) {
    $text = '';
}

$endpoint = 'demo-endpoint.php';
$assetsBase = 'Texyla';

$attributesDefault = Texyla\editor()->getAttributes($texyDemo, $endpoint, 'default', $assetsBase);
$attributesClassic = Texyla\editor()->getAttributes($texyDemo, $endpoint, 'classic', $assetsBase);

?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="utf-8">
    <title>Texyla – demo (<?= htmlspecialchars($profile, ENT_QUOTES, 'UTF-8') ?>)</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="Texyla/themes/default/theme.css?v=<?= filemtime(__DIR__ . '/Texyla/themes/default/theme.css') ?>">
</head>
<body>
    <h1><a href="demo.php">Texyla demo — profil: <?= htmlspecialchars($profile, ENT_QUOTES, 'UTF-8') ?></a></h1>

    <p>
        <a href="?profile=admin">admin</a> |
        <a href="?profile=forum">forum</a> |
        <a href="?profile=default">default</a>
    </p>

    <h2>Téma: default</h2>
    <textarea name="content_default" rows="12" <?php foreach ($attributesDefault as $attr => $value): ?>
        <?= $attr ?>="<?= $value ?>"
    <?php endforeach ?>><?= htmlspecialchars($text, ENT_QUOTES | ENT_HTML5, 'UTF-8') ?></textarea>

    <h2>Téma: classic</h2>
    <textarea name="content_classic" rows="12" <?php foreach ($attributesClassic as $attr => $value): ?>
        <?= $attr ?>="<?= $value ?>"
    <?php endforeach ?>><?= htmlspecialchars($text, ENT_QUOTES | ENT_HTML5, 'UTF-8') ?></textarea>

    <script src="Texyla/Js/config/buttons.js?v=<?= filemtime(__DIR__ . '/Texyla/Js/config/buttons.js') ?>"></script>
    <script src="Texyla/Js/config/orders.js?v=<?= filemtime(__DIR__ . '/Texyla/Js/config/orders.js') ?>"></script>
    <script src="Texyla/Js/texyla.js?v=<?= filemtime(__DIR__ . '/Texyla/Js/texyla.js') ?>"></script>
</body>
</html>