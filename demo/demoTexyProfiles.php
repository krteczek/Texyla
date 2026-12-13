<?php

declare(strict_types=1);

/**
 * Testovací profily dema.
 *
 * Nejsou to výchozí profily Texy ani doporučená produkční nastavení.
 * Jsou to jen tři různá nastavení, na kterých demo ukazuje, jak se mění
 * dostupnost tlačítek a jak funguje náhled. V reálné aplikaci by
 * konfigurace pocházela z Texy instance, kterou aplikace skutečně používá.
 *
 * htmlPolicy je u profilů záměrně širší než serverový strop
 * (texyla-security.json). Endpoint ji při náhledu zúží a vrátí varování
 * SERVER_RESTRICTED_HTML_POLICY – to je ukázka stropu, ne chyba.
 */
return [
    'admin' => [
        'allowedSyntax' => [
            'phrase/strong',
            'phrase/em',
            'phrase/code',
            'phrase/sup',
            'phrase/sub',
            'phrase/link',
            //'phrase/span',
            'phrase/acronym',
            'phrase/quicklink',
            'phrase/wikilink',
            'phrase/markdown',
            'link/url' ,
            'link/reference' ,
            'link/definition' ,
            'link/email' ,
            'image' ,
            'figure' ,
            'heading/surrounded' ,
            'heading/underlined' ,
            'blockquote' ,
            'list' ,
            'list/definition' ,
            'list/decimal' ,
            "list/roman",
            "list/alpha",
            'table' ,
            'horizline' ,
            'block/code' ,
            'block/pre' ,
            'block/div' ,
            'block/text' ,
            'block/comment' ,
            'blocks' ,
            'fenced-code' ,
            'image/definition' ,
        ],
        'config' => [
            // Ukázka: admin začíná na H1, tlačítka nabídnou H1–H4.
            'headingTop' => 1,
            'mergeLines' => true,
        ],
        'htmlPolicy' => [
            'allowedTags' => [
                'strong' => [],
                'em' => [],
                'a' => ['href', 'title'],
                'code' => [],
                'img' => ['src', 'alt', 'width', 'height'],
                'div' => ['class'],
                'b' => [],
                'i' => [],
            ],
            'allowedClasses' => true,
        ],
    ],
    'forum' => [
        'allowedSyntax' => [
            'phrase/strong',
            'phrase/em',
            'phrase/code',
            'phrase/link',
            'link/url' ,
            'link/email' ,
            'phrase/span',
            'phrase/quicklink',
            'phrase/wikilink',
            'phrase/markdown',
            'link/reference' ,
            'link/definition' ,
            'blockquote' ,
            'list' ,
            'fenced-code' ,
            'heading/surrounded' ,
            'heading/underlined' ,
        ],
        'config' => [
            // Ukázka: forum začíná na H2, tlačítka nabídnou H2–H5.
            'headingTop' => 2,
            'mergeLines' => true,
        ],
        'htmlPolicy' => [
            'allowedTags' => [
                'strong' => [],
                'em' => [],
                'a' => ['href'],
                'code' => [],
            ],
        ],
    ],
    'lite' => [
        'allowedSyntax' => [
            'phrase/strong',
            'phrase/em',
            'phrase/code',
            'phrase/link',
            'link/url'  ,
            'link/email'    ,
            'phrase/span',
        ],
        'config' => [
            // Ukázka: lite začíná na H3, tlačítka nabídnou H3–H6.
            'headingTop' => 3,
            'mergeLines' => true,
        ],
        'htmlPolicy' => [
            'allowedTags' => [
                'strong' => [],
                'em' => [],
                'a' => ['href'],
                'code' => [],
            ],
        ],
    ],
];
