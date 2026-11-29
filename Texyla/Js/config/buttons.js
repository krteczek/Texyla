/**
 * Mapa tlačítek: Texy klíč → definice tlačítka.
 *
 * icon  = název původní PNG ikony v themes/classic/icons/
 * group = skupina toolbaru; při změně skupiny se vloží oddělovač
 */
window.TexylaButtons = {
    // Formátování textu
    'phrase/strong': {
        label: 'B',
        icon: 'bold.png',
        marker: '**',
        title: 'Tučné',
        group: 'format',
    },

    'phrase/em': {
        label: 'I',
        icon: 'italic.png',
        marker: '*',
        title: 'Kurzíva',
        group: 'format',
    },

    'phrase/code': {
        label: '</>',
        icon: 'codeInline.png',
        marker: '`',
        title: 'Inline kód',
        group: 'format',
    },

    'phrase/ins': {
        label: 'U',
        icon: 'text.png',
        marker: '++',
        title: 'Vložený text',
        group: 'format',
    },

    'phrase/del': {
        label: 'S',
        icon: 'del.png',
        marker: '--',
        title: 'Přeškrtnutý text',
        group: 'format',
    },

    'phrase/sup': {
        label: 'x²',
        icon: 'sup.png',
        marker: '^^',
        title: 'Horní index',
        group: 'format',
    },

    'phrase/sub': {
        label: 'x₂',
        icon: 'sub.png',
        marker: '__',
        title: 'Dolní index',
        group: 'format',
    },

    // Odkazy
    'phrase/link': {
        label: 'Odkaz',
        icon: 'link.png',
        marker: 'LINK',
        title: 'Odkaz',
        group: 'links',
    },

    'link/url': {
        label: 'URL',
        icon: 'web.png',
        marker: 'URL',
        title: 'Holý odkaz',
        group: 'links',
    },

    'link/email': {
        label: '@',
        marker: 'EMAIL',
        title: 'E-mail',
        group: 'links',
    },

    // Obrázky
    'image': {
        label: 'Obrázek',
        icon: 'img.png',
        marker: 'IMAGE',
        title: 'Obrázek',
        group: 'media',
    },

    'figure': {
        label: 'Fig',
        icon: 'img_gallery.png',
        marker: 'FIGURE',
        title: 'Obrázek s popisem',
        group: 'media',
    },

    // Nadpisy
    'heading/surrounded': {
        label: 'H',
        icon: 'h1.png',
        marker: '### ',
        title: 'Nadpis',
        group: 'headings',
    },

    'heading/underlined': {
        label: 'H=',
        icon: 'h2.png',
        marker: '=== ',
        title: 'Nadpis (podtržený)',
        group: 'headings',
    },

    // Bloky a seznamy
    'blockquote': {
        label: 'Citace',
        icon: 'blockquote.png',
        marker: '> ',
        title: 'Citace',
        group: 'blocks',
    },

    'list': {
        label: 'Seznam',
        icon: 'ul.png',
        marker: '- ',
        title: 'Odrážkový seznam',
        group: 'blocks',
    },

    'list/definition': {
        label: 'Definice',
        icon: 'acronym.png',
        marker: 'DEF',
        title: 'Definiční seznam',
        group: 'blocks',
    },

    'table': {
        label: 'Tabulka',
        icon: 'table.png',
        marker: 'TABLE',
        title: 'Tabulka',
        group: 'blocks',
    },

    'horizline': {
        label: 'Čára',
        icon: 'hr.png',
        marker: '\n---\n',
        title: 'Vodorovná čára',
        group: 'blocks',
    },

    'block/code': {
        label: 'Kód',
        icon: 'code.png',
        marker: 'CODE',
        title: 'Blok kódu',
        group: 'blocks',
    },

    'block/pre': {
        label: 'Pre',
        icon: 'text.png',
        marker: 'PRE',
        title: 'Předformátovaný text',
        group: 'blocks',
    },

    // Doplňky
    'emoticon': {
        label: 'Emotikon',
        icon: 'emoticon.png',
        marker: 'EMO',
        title: 'Emotikon',
        group: 'extras',
    },
};