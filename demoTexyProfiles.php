<?php

declare(strict_types=1);

/**
 * Ukázková nastavení pro demo.
 * V reálné aplikaci by pocházela z Texy instance, kterou aplikace používá.
 */
return [
    'admin' => [
        'allowedSyntax' => [
            'phrase/strong' => true,
            'phrase/em' => true,
            'phrase/code' => true,
            'phrase/sup' => true,
            'phrase/sub' => true,
            'phrase/link' => true,
            'link/url' => true,
            'link/email' => true,
            'image' => true,
            'figure' => true,
            'heading/surrounded' => true,
            'heading/underlined' => true,
            'blockquote' => true,
            'list' => true,
            'list/definition' => true,
            'table' => true,
            'horizline' => true,
            'block/code' => true,
            'block/pre' => true,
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
            ],
        ],
    ],
    'forum' => [
        'allowedSyntax' => [
            'phrase/strong' => true,
            'phrase/em' => true,
            'phrase/code' => true,
            'phrase/link' => true,
            'link/url' => true,
            'link/email' => true,
            'blockquote' => true,
            'list' => true,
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
            'phrase/strong' => true,
            'phrase/em' => true,
            'phrase/code' => true,
            'phrase/link' => true,
            'link/url' => true,
            'link/email' => true,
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