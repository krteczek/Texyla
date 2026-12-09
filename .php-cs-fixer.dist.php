<?php

declare(strict_types=1);

use PhpCsFixer\Config;
use PhpCsFixer\Finder;

$finder = Finder::create()
    ->in([
        __DIR__ . '/Texyla/PHP',
        __DIR__ . '/tests/PHP',
        __DIR__ . '/public',
        __DIR__ . '/demo',
        __DIR__ . '/scripts',
    ])
    // Generované a cizí adresáře (vztahují se na všechny složky výše).
    ->exclude(['vendor', 'var', 'node_modules', 'assets'])
    ->name('*.php');

return (new Config())
    ->setRiskyAllowed(false)
    ->setRules([
        '@PSR12' => true,
        'array_syntax' => ['syntax' => 'short'],
        'no_unused_imports' => true,
        'ordered_imports' => ['sort_algorithm' => 'alpha'],
        'single_quote' => true,
        'trailing_comma_in_multiline' => [
            'elements' => ['arguments', 'arrays', 'match', 'parameters'],
        ],
    ])
    ->setFinder($finder);