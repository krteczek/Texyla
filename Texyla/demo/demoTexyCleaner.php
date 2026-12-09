<?php

declare(strict_types=1);

/**
 * "Vše zakázáno" – výchozí stav pro demo.
 * Config::apply() samo nastaví všechny syntaxe na false
 * a htmlPolicy na false, takže stačí prázdné pole.
 *
 * Tento soubor existuje, aby ukázal, že demo začíná od nuly.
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
