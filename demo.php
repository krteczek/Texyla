<?php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

use Texyla\Config\EditorConfig;
use Texyla\Config\TexyConfig;

$editorConfig = new EditorConfig(
    theme: 'default',
    endpointUrl: '/demo-endpoint.php',
    assetsBaseUrl: '/Texyla',
    debug: true,
);

$texyConfig = new TexyConfig(
    allowedSyntax: [
        'phrase/strong' => true,
        'phrase/em' => true,
        'phrase/code' => true,
        'heading/surrounded' => true,
        'heading/underlined' => true,
        'phrase/link' => true,
        'link/url' => true,
        'list' => true,
        'blockquote' => true,
        'table' => true,
    ],
    allowedTags: [
        'strong' => [],
        'em' => [],
        'a' => ['href', 'title'],
        'code' => [],
    ],
);

$content = file_get_contents(__DIR__ . '/demo.txt');
$attributes = \Texyla\editor()->getAttributes($editorConfig, $texyConfig);

?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="utf-8">
    <title>Texyla – demo</title>
    <style>body { font-family: sans-serif; max-width: 900px; margin: 2em auto; padding: 0 1em; }</style>
</head>
<body>
    <h1>Texyla – demo</h1>

    <form method="post" action="demo.php">
        <textarea name="content" rows="20" <?php foreach ($attributes as $attr => $value): ?>
            <?= $attr ?>="<?= $value ?>"
        <?php endforeach ?>><?= htmlspecialchars($content, ENT_QUOTES | ENT_HTML5, 'UTF-8') ?></textarea>
        <button type="submit">Odeslat</button>
    </form>

    <?php if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['content'])): ?>
        <h2>Odeslaný text</h2>
        <pre><?= htmlspecialchars((string) $_POST['content'], ENT_QUOTES | ENT_HTML5, 'UTF-8') ?></pre>
        <h2>Renderovaný HTML (server-side)</h2>
        <div>
            <?php
            $texy = new \Texy\Texy();
            $texy->allowedSyntax = []; // v produkci byste nastavili stejně jako v TexyConfig
            echo $texy->toHtml((string) $_POST['content']);
            ?>
        </div>
    <?php endif ?>

    <script src="/Texyla/Js/buttons.js"></script>
    <script src="/Texyla/Js/order.js"></script>
    <script src="/Texyla/Js/texyla.js"></script>
</body>
</html>