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
            'headingTop' => 3,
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
        ],
        'config' => [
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
