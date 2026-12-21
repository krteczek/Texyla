<?php

declare(strict_types=1);

/**
 * "Everything disabled" – the default state for the demo.
 * Config::apply() itself sets all syntaxes to false
 * and htmlPolicy to false, so an empty array is enough.
 *
 * This file exists to show that the demo starts from scratch.
 */
return [
    'allowedSyntax' => [],
    'config' => [
        'typography' => false,
        'hyphenation' => false,
        'headingTop' => 3,
        'mergeLines' => true,
    ],
];
