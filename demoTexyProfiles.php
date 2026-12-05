<?php

declare(strict_types=1);

/**
 * Ukázková nastavení pro demo.
 * V reálné aplikaci by pocházela z Texy instance, kterou aplikace používá.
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
            'phrase/span',
            'link/url' ,
            'link/email' ,
            'image' ,
            'figure' ,
            'heading/surrounded' ,
            'heading/underlined' ,
            'blockquote' ,
            'list' ,
            'list/definition' ,
            'list/decimal' ,
            'table' ,
            'horizline' ,
            'block/code' ,
            'block/pre' ,
            'blocks' ,
        ],
        'config' => [
            'headingTop' => 3,
            'mergeLines' ,
        ],
        'htmlPolicy' => [
            'allowedTags' => [
                'strong' => [],
                'em' => [],
                'a' => ['href', 'title'],
                'code' => [],
                'img' => ['src', 'alt', 'width', 'height'],
            ],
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
            'blockquote' ,
            'list' ,
        ],
        'config' => [
            'headingTop' => 3,
            'mergeLines' ,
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
    'default' => [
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
            'headingTop' => 3,
            'mergeLines' ,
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