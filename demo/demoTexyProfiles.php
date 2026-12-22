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
 *
 * No profile enables phrase/span (styled text): the shipped ceiling forbids
 * inline styles, so the button would promise a style the preview silently
 * drops. Emoticons are enabled everywhere; the map comes from the server
 * file texyla-emoticons.json.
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
            'emoticon' ,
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
            'phrase/quicklink',
            'phrase/wikilink',
            'phrase/markdown',
            'link/reference' ,
            'link/definition' ,
            'blockquote' ,
            'list' ,
            'list/decimal' ,
            'list/roman' ,
            'list/alpha' ,
            'list/definition' ,
            'block/code' ,
            'fenced-code' ,
            'image' ,
            'table' ,
            'heading/surrounded' ,
            'heading/underlined' ,
            'emoticon' ,
        ],
        'config' => [
            // Example: forum starts at H2, the buttons offer H2–H5.
            // The shift is deliberate: a forum post sits under the
            // thread title, so the same text yields lower headings
            // than in the admin profile.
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
                'img' => ['src', 'alt', 'width', 'height'],
            ],
        ],
    ],
    'lite' => [
        // Comment-style profile: strong, emphasis, lists of every
        // kind, quotes, bare URLs and emoticons. No code, no styled
        // text, no headings and no link button – a bare
        // https://example.com in the text becomes a link on its own.
        'allowedSyntax' => [
            'phrase/strong',
            'phrase/em',
            'blockquote',
            'list',
            'list/decimal',
            'list/roman',
            'list/alpha',
            'list/definition',
            'link/url',
            'link/email',
            'emoticon',
        ],
        'config' => [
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
            ],
        ],
    ],
];
