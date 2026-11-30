
window.TexylaButtonMap = [

    // =========================================================
    // FORMÁTOVÁNÍ TEXTU
    // =========================================================

    {
        id: 'bold',
        labelKey: 'button.bold',
        titleKey: 'button.bold.title',
        icon: 'bold.png',
        group: 'format',
        menu: null,
        type: 'wrap',
        syntax: ['phrase/strong'],
        insert: {
            before: '**',
            after: '**',
            placeholder: 'text',
        },
    },

    {
        id: 'italic',
        labelKey: 'button.italic',
        titleKey: 'button.italic.title',
        icon: 'italic.png',
        group: 'format',
        menu: null,
        type: 'wrap',
        syntaxAny: ['phrase/em', 'phrase/em-alt'],
        insert: {
            variants: {
                'phrase/em': {
                    before: '//',
                    after: '//',
                },
                'phrase/em-alt': {
                    before: '*',
                    after: '*',
                },
            },
            preferredSyntax: 'phrase/em',
            placeholder: 'text',
        },
    },

    {
        id: 'bold-italic',
        labelKey: 'button.boldItalic',
        titleKey: 'button.boldItalic.title',
        icon: null,
        group: 'format',
        menu: null,
        type: 'wrap',
        syntax: ['phrase/strong+em'],
        insert: {
            before: '***',
            after: '***',
            placeholder: 'text',
        },
    },

    {
        id: 'inserted',
        labelKey: 'button.inserted',
        titleKey: 'button.inserted.title',
        icon: 'text.png',
        group: 'format',
        menu: 'more-format',
        type: 'wrap',
        syntax: ['phrase/ins'],
        insert: {
            before: '++',
            after: '++',
            placeholder: 'text',
        },
    },

    {
        id: 'deleted',
        labelKey: 'button.deleted',
        titleKey: 'button.deleted.title',
        icon: 'del.png',
        group: 'format',
        menu: 'more-format',
        type: 'wrap',
        syntax: ['phrase/del'],
        insert: {
            before: '--',
            after: '--',
            placeholder: 'text',
        },
    },

    {
        id: 'superscript',
        labelKey: 'button.superscript',
        titleKey: 'button.superscript.title',
        icon: 'sup.png',
        group: 'format',
        menu: 'more-format',
        type: 'wrap',
        syntaxAny: ['phrase/sup', 'phrase/sup-alt'],
        insert: {
            variants: {
                'phrase/sup': {
                    before: '^^',
                    after: '^^',
                },
                'phrase/sup-alt': {
                    before: '^',
                    after: '',
                },
            },
            preferredSyntax: 'phrase/sup',
            placeholder: 'text',
        },
    },

    {
        id: 'subscript',
        labelKey: 'button.subscript',
        titleKey: 'button.subscript.title',
        icon: 'sub.png',
        group: 'format',
        menu: 'more-format',
        type: 'wrap',
        syntaxAny: ['phrase/sub', 'phrase/sub-alt'],
        insert: {
            variants: {
                'phrase/sub': {
                    before: '__',
                    after: '__',
                },
                'phrase/sub-alt': {
                    before: '_',
                    after: '',
                },
            },
            preferredSyntax: 'phrase/sub',
            placeholder: 'text',
        },
    },

    {
        id: 'inline-code',
        labelKey: 'button.inlineCode',
        titleKey: 'button.inlineCode.title',
        icon: 'codeInline.png',
        group: 'format',
        menu: null,
        type: 'wrap',
        syntax: ['phrase/code'],
        insert: {
            before: '`',
            after: '`',
            placeholder: 'code',
        },
    },

    {
        id: 'inline-quote',
        labelKey: 'button.inlineQuote',
        titleKey: 'button.inlineQuote.title',
        icon: null,
        group: 'format',
        menu: 'more-format',
        type: 'wrap',
        syntax: ['phrase/quote'],
        insert: {
            before: '>>',
            after: '<<',
            placeholder: 'quotation',
        },
    },

    {
        id: 'acronym',
        labelKey: 'button.acronym',
        titleKey: 'button.acronym.title',
        icon: 'acronym.png',
        group: 'format',
        menu: 'more-format',
        type: 'dialog',
        syntaxAny: ['phrase/acronym', 'phrase/acronym-alt'],
        insert: {
            variants: {
                'phrase/acronym': '"{text}"(({title}))',
                'phrase/acronym-alt': '{text}(({title}))',
            },
            preferredSyntax: 'phrase/acronym',
        },
        dialog: {
            id: 'acronym',
            fields: [
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'title',
                    type: 'text',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'span',
        labelKey: 'button.span',
        titleKey: 'button.span.title',
        icon: 'color.png',
        group: 'format',
        menu: 'more-format',
        type: 'dialog',
        syntaxAny: ['phrase/span', 'phrase/span-alt'],
        insert: {
            variants: {
                'phrase/span': '"{text}"{modifier}',
                'phrase/span-alt': '~{text}~{modifier}',
            },
            preferredSyntax: 'phrase/span',
        },
        dialog: {
            id: 'span',
            fields: [
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'modifier',
                    type: 'modifier',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'notexy',
        labelKey: 'button.noTexy',
        titleKey: 'button.noTexy.title',
        icon: 'notexy.png',
        group: 'format',
        menu: 'more-format',
        type: 'wrap',
        syntax: ['phrase/notexy'],
        insert: {
            before: "''",
            after: "''",
            placeholder: 'literal text',
        },
    },


    // =========================================================
    // ODKAZY
    // =========================================================

    {
        id: 'link',
        labelKey: 'button.link',
        titleKey: 'button.link.title',
        icon: 'link.png',
        group: 'links',
        menu: null,
        type: 'dialog',
        syntax: ['phrase/link'],
        insert: {
            template: '"{text}":{url}',
        },
        dialog: {
            id: 'link',
            fields: [
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'quick-link',
        labelKey: 'button.quickLink',
        titleKey: 'button.quickLink.title',
        icon: null,
        group: 'links',
        menu: 'link-types',
        type: 'dialog',
        syntax: ['phrase/quicklink'],
        insert: {
            template: '{text}:[{url}]',
        },
        dialog: {
            id: 'quick-link',
            fields: [
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'wiki-link',
        labelKey: 'button.wikiLink',
        titleKey: 'button.wikiLink.title',
        icon: null,
        group: 'links',
        menu: 'link-types',
        type: 'dialog',
        syntax: ['phrase/wikilink'],
        insert: {
            template: '[{text}|{url}]',
        },
        dialog: {
            id: 'wiki-link',
            fields: [
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'markdown-link',
        labelKey: 'button.markdownLink',
        titleKey: 'button.markdownLink.title',
        icon: null,
        group: 'links',
        menu: 'link-types',
        type: 'dialog',
        syntax: ['phrase/markdown'],
        insert: {
            template: '[{text}]({url})',
        },
        dialog: {
            id: 'markdown-link',
            fields: [
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'link-definition',
        labelKey: 'button.linkDefinition',
        titleKey: 'button.linkDefinition.title',
        icon: null,
        group: 'links',
        menu: 'link-advanced',
        type: 'dialog',
        syntax: ['link/definition'],
        insert: {
            template: '[{name}]: {url}',
        },
        dialog: {
            id: 'link-definition',
            fields: [
                {
                    name: 'name',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
            ],
        },
    },


    // =========================================================
    // OBRÁZKY
    // =========================================================

    {
        id: 'image',
        labelKey: 'button.image',
        titleKey: 'button.image.title',
        icon: 'img.png',
        group: 'media',
        menu: null,
        type: 'dialog',
        syntax: ['image'],
        insert: {
            template: '[* {url} *]',
        },
        dialog: {
            id: 'image',
            fields: [
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
                {
                    name: 'alt',
                    type: 'text',
                    required: false,
                },
            ],
        },
    },

    {
        id: 'figure',
        labelKey: 'button.figure',
        titleKey: 'button.figure.title',
        icon: 'img_gallery.png',
        group: 'media',
        menu: 'image-types',
        type: 'dialog',
        syntax: ['figure'],
        insert: {
            template: '[* {url} *] *** {caption}',
        },
        dialog: {
            id: 'figure',
            fields: [
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
                {
                    name: 'alt',
                    type: 'text',
                    required: false,
                },
                {
                    name: 'caption',
                    type: 'text',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'image-definition',
        labelKey: 'button.imageDefinition',
        titleKey: 'button.imageDefinition.title',
        icon: null,
        group: 'media',
        menu: 'image-types',
        type: 'dialog',
        syntax: ['image/definition'],
        insert: {
            template: '[*{name}*]: {url}',
        },
        dialog: {
            id: 'image-definition',
            fields: [
                {
                    name: 'name',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'url',
                    type: 'url',
                    required: true,
                },
            ],
        },
    },


    // =========================================================
    // NADPISY
    // =========================================================

    {
        id: 'heading',
        labelKey: 'button.heading',
        titleKey: 'button.heading.title',
        icon: 'h1.png',
        group: 'headings',
        menu: 'heading-levels',
        type: 'dialog',
        syntax: ['heading/surrounded'],
        insert: {
            template: '{marker} {text}',
            markerFromLevel: true,
        },
        dialog: {
            id: 'heading',
            fields: [
                {
                    name: 'level',
                    type: 'select',
                    required: true,
                    options: [1, 2, 3, 4, 5, 6],
                },
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
            ],
        },
    },

    {
        id: 'heading-underlined',
        labelKey: 'button.headingUnderlined',
        titleKey: 'button.headingUnderlined.title',
        icon: 'h2.png',
        group: 'headings',
        menu: 'heading-levels',
        type: 'dialog',
        syntax: ['heading/underlined'],
        insert: {
            template: '{text}\n{underline}',
            underlineFromLevel: true,
        },
        dialog: {
            id: 'heading-underlined',
            fields: [
                {
                    name: 'level',
                    type: 'select',
                    required: true,
                    options: [1, 2, 3, 4, 5, 6],
                },
                {
                    name: 'text',
                    type: 'text',
                    required: true,
                },
            ],
        },
    },


    // =========================================================
    // SEZNAMY
    // =========================================================

    {
        id: 'list-bullet',
        labelKey: 'button.listBullet',
        titleKey: 'button.listBullet.title',
        icon: 'ul.png',
        group: 'lists',
        menu: 'lists',
        type: 'prefix-lines',
        syntax: ['list'],
        insert: {
            prefix: '- ',
        },
    },

    {
        id: 'list-decimal',
        labelKey: 'button.listDecimal',
        titleKey: 'button.listDecimal.title',
        icon: 'ol.png',
        group: 'lists',
        menu: 'lists',
        type: 'prefix-lines',
        syntax: ['list', 'list/decimal'],
        insert: {
            prefix: '1) ',
            incrementNumbering: true,
        },
    },

    {
        id: 'list-roman',
        labelKey: 'button.listRoman',
        titleKey: 'button.listRoman.title',
        icon: 'olRomans.png',
        group: 'lists',
        menu: 'lists',
        type: 'prefix-lines',
        syntax: ['list', 'list/roman'],
        insert: {
            prefix: 'I) ',
            incrementNumbering: true,
        },
    },

    {
        id: 'list-alpha',
        labelKey: 'button.listAlpha',
        titleKey: 'button.listAlpha.title',
        icon: 'olAlphabetSmall.png',
        group: 'lists',
        menu: 'lists',
        type: 'prefix-lines',
        syntax: ['list', 'list/alpha'],
        insert: {
            prefix: 'a) ',
            incrementNumbering: true,
        },
    },

    {
        id: 'list-definition',
        labelKey: 'button.listDefinition',
        titleKey: 'button.listDefinition.title',
        icon: null,
        group: 'lists',
        menu: 'lists',
        type: 'dialog',
        syntax: ['list/definition'],
        insert: {
            template: '{term}:\n  - {definition}',
        },
        dialog: {
            id: 'definition-list',
            fields: [
                {
                    name: 'term',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'definition',
                    type: 'textarea',
                    required: true,
                },
            ],
        },
    },


    // =========================================================
    // BLOKY
    // =========================================================

    {
        id: 'blockquote',
        labelKey: 'button.blockquote',
        titleKey: 'button.blockquote.title',
        icon: 'blockquote.png',
        group: 'blocks',
        menu: 'blocks',
        type: 'prefix-lines',
        syntax: ['blockquote'],
        insert: {
            prefix: '> ',
        },
    },

    {
        id: 'code-block',
        labelKey: 'button.codeBlock',
        titleKey: 'button.codeBlock.title',
        icon: 'code.png',
        group: 'blocks',
        menu: 'blocks',
        type: 'dialog',
        syntax: ['blocks', 'block/code'],
        insert: {
            template: '/--code {language}\n{code}\n\\--',
        },
        dialog: {
            id: 'code-block',
            fields: [
                {
                    name: 'language',
                    type: 'select',
                    required: false,
                    options: [
                        'text', 'html', 'css', 'javascript',
                        'php', 'sql',
                    ],
                },
                {
                    name: 'code',
                    type: 'textarea',
                    required: true,
                    useSelection: true,
                },
            ],
        },
    },

    {
        id: 'fenced-code',
        labelKey: 'button.fencedCode',
        titleKey: 'button.fencedCode.title',
        icon: null,
        group: 'blocks',
        menu: 'blocks',
        type: 'dialog',
        syntax: ['fenced-code'],
        insert: {
            template: '```{language}\n{code}\n```',
        },
        dialog: {
            id: 'fenced-code',
            fields: [
                {
                    name: 'language',
                    type: 'text',
                    required: false,
                },
                {
                    name: 'code',
                    type: 'textarea',
                    required: true,
                    useSelection: true,
                },
            ],
        },
    },

    {
        id: 'preformatted',
        labelKey: 'button.preformatted',
        titleKey: 'button.preformatted.title',
        icon: 'text.png',
        group: 'blocks',
        menu: 'blocks',
        type: 'wrap-block',
        syntax: ['blocks', 'block/pre'],
        insert: {
            before: '/--pre\n',
            after: '\n\\--',
            useSelection: true,
        },
    },

    {
        id: 'html-block',
        labelKey: 'button.htmlBlock',
        titleKey: 'button.htmlBlock.title',
        icon: 'html.png',
        group: 'blocks',
        menu: 'blocks-advanced',
        type: 'wrap-block',
        syntax: ['blocks', 'block/html'],
        insert: {
            before: '/--html\n',
            after: '\n\\--',
            useSelection: true,
        },
    },

    {
        id: 'text-block',
        labelKey: 'button.textBlock',
        titleKey: 'button.textBlock.title',
        icon: 'text.png',
        group: 'blocks',
        menu: 'blocks-advanced',
        type: 'wrap-block',
        syntax: ['blocks', 'block/text'],
        insert: {
            before: '/--text\n',
            after: '\n\\--',
            useSelection: true,
        },
    },

    {
        id: 'comment-block',
        labelKey: 'button.commentBlock',
     