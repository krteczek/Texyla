<?php

declare(strict_types=1);

/**
 * Checks the contents of the Composer distribution archive.
 *
 * Compares the actual ZIP created by the `composer archive` command with
 * what the package is supposed to contain: the library's runtime files
 * plus user documentation. Development material (demo, tests, build
 * tools) must not be in it.
 *
 * Usage:
 *   php scripts/check-package.php            # finds the ZIP in var/package
 *   php scripts/check-package.php path.zip   # a specific archive
 */

$root = dirname(__DIR__);

/** Recursively lists files in a directory as paths relative to the repo root. */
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

/** Returns the expected package files. */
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
        'Texyla/config/url-schemes.json',
        'Texyla/config/endpoint-content-type.json',
        'Texyla/doc/README.md',
        'CHANGELOG.cs.md',
        'CHANGELOG.en.md',
    ];

    foreach (['Texyla/PHP', 'Texyla/stubs', 'Texyla/themes', 'Texyla/lang', 'Texyla/assets', 'Texyla/doc/cs', 'Texyla/doc/en'] as $directory) {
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

    // Directory entries (including the one with an absolute path that
    // Composer adds on Windows) do not belong in the file list.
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
