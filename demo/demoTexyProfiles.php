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
 * The profiles promise only what their preview actually delivers, so a
 * plain preview raises no SERVER_RESTRICTED_HTML_POLICY warning. Forum
 * and lite stay within the shipped server ceiling
 * (Texyla/config/texyla-security.json) and use the published endpoint.
 * Admin is the full profile: every syntax the shipped ceiling allows,
 * plus CSS classes and inline styles. That is broader than the shipped
 * ceiling, so the demo page sends the admin preview to its own demo
 * endpoint (public/texyla/demo-admin-endpoint.php) whose ceiling in
 * demo/config/texyla-security.json differs from the shipped one only in
 * allowedClasses/allowedStyles. The shipped ceiling itself is not
 * weakened; in a real application the admin endpoint belongs behind
 * authentication, like the admin editor itself.
 *
 * Only admin enables phrase/span (styled text): the shipped ceiling
 * forbids inline styles, so in forum and lite the button would promise
 * a style the preview silently drops. Emoticons are enabled everywhere;
 * the map comes from the server
 * file texyla-emoticons.json. Czech typography is on in every profile
 * so the demo paragraph shows quotes, dashes and non-breaking spaces
 * as Texy actually renders them.
 */
return [
    'admin' => [
        'allowedSyntax' => [
            'phrase/strong',
            'phrase/strong+em',
            'phrase/em',
            'phrase/em-alt',
            'phrase/code',
            'phrase/sup',
            'phrase/sup-alt',
            'phrase/sub',
            'phrase/sub-alt',
            'phrase/link',
            'phrase/span',
            'phrase/span-alt',
            'phrase/del',
            'phrase/ins',
            'phrase/quote',
            'phrase/notexy',
            'phrase/escaped-asterix',
            'phrase/acronym',
            'phrase/acronym-alt',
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
            'block/default' ,
            'block/text' ,
            'block/texysource' ,
            'block/comment' ,
            'blocks' ,
            'fenced-code' ,
            'image/definition' ,
            'emoticon' ,
        ],
        'htmlPolicy' => [
            // Admin may use CSS classes and inline styles (the
            // .[mine] modifier, styled text); raw HTML tags stay off.
            // The demo admin ceiling allows exactly this, the shipped
            // ceiling does not.
            'allowedTags' => false,
            'allowedClasses' => true,
            'allowedStyles' => true,
        ],
        'config' => [
            // Example: admin starts at H1, the buttons offer H1–H4.
            'headingTop' => 1,
            'typography' => true,
            'locale' => 'cs',
            'mergeLines' => true,
        ],
        'urlPolicy' => [
            'linkSchemes' => ['http', 'https', 'ftp', 'mailto'],
            'imageSchemes' => ['http', 'https'],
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
            'blocks' ,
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
            'typography' => true,
            'locale' => 'cs',
            'mergeLines' => true,
        ],
        'urlPolicy' => [
            'linkSchemes' => ['http', 'https', 'ftp', 'mailto'],
            'imageSchemes' => ['http', 'https'],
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
            'typography' => true,
            'locale' => 'cs',
            'mergeLines' => true,
        ],
        'urlPolicy' => [
            'linkSchemes' => ['http', 'https', 'ftp', 'mailto'],
            'imageSchemes' => ['http', 'https'],
        ],
    ],
];
