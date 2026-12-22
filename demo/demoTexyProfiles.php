<?php

declare(strict_types=1);

/**
 * Demo test profiles.
 *
 * They are neither Texy's default profiles nor recommended production settings.
 * They are just three different settings on which the demo shows how button
 * availability changes and how the preview works. In a real application, the
 * configuration would come from the Texy instance the application actually uses.
 *
 * htmlPolicy in the profiles is deliberately broader than the server ceiling
 * (texyla-security.json). The endpoint narrows it for the preview and returns
 * the SERVER_RESTRICTED_HTML_POLICY warning – a ceiling demo, not an error.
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
            'list/roman',
            'list/alpha',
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
            // Example: admin starts at H1, the buttons offer H1–H4.
            'headingTop' => 1,
            'mergeLines' => true,
        ],
        'urlPolicy' => [
            'linkSchemes' => ['http', 'https', 'ftp', 'mailto'],
            'imageSchemes' => ['http', 'https'],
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
            // Example: forum starts at H2, the buttons offer H2–H5.
            'headingTop' => 2,
            'mergeLines' => true,
        ],
        'urlPolicy' => [
            'linkSchemes' => ['http', 'https', 'ftp', 'mailto'],
            'imageSchemes' => ['http', 'https'],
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
            // Example: lite starts at H3, the buttons offer H3–H6.
            'headingTop' => 3,
            'mergeLines' => true,
        ],
        'urlPolicy' => [
            'linkSchemes' => ['http', 'https', 'ftp', 'mailto'],
            'imageSchemes' => ['http', 'https'],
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
