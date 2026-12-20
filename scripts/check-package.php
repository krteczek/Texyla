<?php

declare(strict_types=1);

/**
 * Zkontroluje obsah Composer distribučního archivu.
 *
 * Porovná skutečný ZIP vytvořený příkazem `composer archive` s tím,
 * co má balíček obsahovat: runtime soubory knihovny + uživatelskou
 * dokumentaci. Vývojové zázemí (demo, testy, build nástroje) v něm
 * nesmí být.
 *
 * Použití:
 *   php scripts/check-package.php            # najde ZIP ve var/package
 *   php scripts/check-package.php cesta.zip  # konkrétní archiv
 */

$root = dirname(__DIR__);

/** Rekurzivně vypíše soubory v adresáři jako cesty relativní ke kořeni repa. */
function scanFiles(string $directory, string $prefix): array
{
    $result = [];

    foreach (scandir($directory) ?: [] as $item) {
        if ($item === '.' || $item === '..') {
            continue;
        }

        $path = $directory . '/' . $item;
        $relative = $prefix . '/' . $item;

        if (is_dir($path)) {
            $result = array_merge($result, scanFiles($path, $relative));
        } else {
            $result[] = $relative;
        }
    }

    return $result;
}

/** Vrátí očekávané soubory balíčku. */
function expectedFiles(string $root): array
{
    $expected = [
        'bin/texyla',
        'composer.json',
        'LICENSE',
        'NOTICE',
        'README.md',
        'Texyla/Js/texyla.js',
        'Texyla/texyla.png',
        'Texyla/config/toolbar.json',
        'Texyla/config/required-icons.json',
        'Texyla/config/texyla-security.json',
        'Texyla/config/texyla-emoticons.json',
        'Texyla/config/valid-syntax-keys.json',
        'Texyla/config/endpoint-content-type.json',
        'Texyla/doc/README.md',
        'CHANGELOG.cs.md',
        'CHANGELOG.en.md',
    ];

    foreach (['Texyla/PHP', 'Texyla/stubs', 'Texyla/themes', 'Texyla/doc/cs', 'Texyla/doc/en'] as $directory) {
        $expected = array_merge($expected, scanFiles($root . '/' . $directory, $directory));
    }

    return $expected;
}

$argument = $argv[1] ?? null;

if ($argument !== null) {
    $archives = [$argument];
} else {
    $archives = glob($root . '/var/package/*.zip') ?: [];
}

if (count($archives) !== 1) {
    fwrite(STDERR, 'Očekávám právě jeden ZIP ve var/package, nalezeno: ' . count($archives) . "\n");
    fwrite(STDERR, "Spusť nejdřív: composer archive --format=zip --dir=var/package\n");
    exit(1);
}

$archive = $archives[0];

if (!is_file($archive)) {
    fwrite(STDERR, "Archiv neexistuje: {$archive}\n");
    exit(1);
}

$zip = new ZipArchive();

if ($zip->open($archive) !== true) {
    fwrite(STDERR, "Archiv nejde otevřít: {$archive}\n");
    exit(1);
}

$actual = [];

for ($i = 0; $i < $zip->numFiles; $i++) {
    $name = str_replace('\\', '/', (string) $zip->getNameIndex($i));

    // Adresářové položky (včetně jedné s absolutní cestou, kterou
    // Composer na Windows přidává) do seznamu souborů nepatří.
    if (str_ends_with($name, '/')) {
        continue;
    }

    $actual[] = $name;
}

$zip->close();

$expected = expectedFiles($root);

$missing = array_values(array_diff($expected, $actual));
$unexpected = array_values(array_diff($actual, $expected));

if ($missing !== [] || $unexpected !== []) {
    fwrite(STDERR, "Kontrola balíčku selhala.\n");

    foreach ($missing as $file) {
        fwrite(STDERR, "  chybí:   {$file}\n");
    }

    foreach ($unexpected as $file) {
        fwrite(STDERR, "  navíc:   {$file}\n");
    }

    exit(1);
}

$size = filesize($archive);

printf(
    "Balíček je v pořádku: %d souborů, %.1f KB, žádné vývojové soubory.\n",
    count($actual),
    $size === false ? 0 : $size / 1024,
);
