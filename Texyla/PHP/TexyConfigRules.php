<?php

declare(strict_types=1);

namespace Texyla;

/**
 * Sdílená pravidla přenosového kontraktu konfigurace (podporované klíče a meze hodnot).
 *
 * Interní třída.
 *
 * @internal
 */
final class TexyConfigRules
{
    /** Nejdelší povolená předpona id nadpisů (ve znacích). */
    public const MAX_HEADING_ID_PREFIX_LENGTH = 64;

    /** Meze `hyphenationWordLimit` (Texy z něj skládá kvantifikátor regulárního výrazu). */
    public const MIN_HYPHENATION_WORD_LIMIT = 0;

    public const MAX_HYPHENATION_WORD_LIMIT = 1000;

    /**
     * Nejdelší povolený vzor URL politiky (v bajtech). Vzor se spouští
     * na serveru na každou URL, proto má jako jediná položka kontraktu
     * délkový limit; ostatní položky omezuje jen strop těla požadavku.
     */
    public const MAX_URL_PATTERN_LENGTH = 1024;

    /** Meze `htmlOutput.baseIndent` (Texy odsazuje tabulátory, strop je její MaxIndent). */
    public const MIN_BASE_INDENT = 0;

    public const MAX_BASE_INDENT = 100;

    /**
     * Podporované položky bloku "config" v přenosovém kontraktu.
     *
     * @var list<string>
     */
    public const TEXY_CONFIG_KEYS = [
        'typography',
        'locale',
        'locales',
        'hyphenation',
        'hyphenationWordLimit',
        'headingTop',
        'headingIds',
        'headingIdPrefix',
        'headingBalancing',
        'headingMoreMeansHigher',
        'mergeLines',
        'emoticons',
    ];

    /**
     * Položky bloku "config", které smí vynutit serverový strop.
     *
     * Strop se novými položkami kontraktu nerozšiřuje: nové položky jsou
     * věrnost náhledu, ne bezpečnostní hranice.
     *
     * @var list<string>
     */
    public const SERVER_CONFIG_KEYS = [
        'typography',
        'hyphenation',
        'headingIds',
        'mergeLines',
        'locale',
        'headingTop',
        'headingIdPrefix',
        'hyphenationWordLimit',
    ];

    /**
     * Podporované položky bloku "htmlOutput" v přenosovém kontraktu.
     * `imageBasePath` tu záměrně chybí – je to cesta na serverovém disku.
     *
     * @var list<string>
     */
    public const HTML_OUTPUT_KEYS = [
        'indent',
        'preserveSpaces',
        'baseIndent',
        'lineWrap',
        'textAlignClasses',
        'verticalAlignClasses',
        'floatClasses',
        'obfuscateEmail',
        'imageParagraphTag',
        'shortenUrls',
        'emoticonClass',
        'figureTag',
        'figureClass',
        'horizontalRuleClasses',
        'passHtmlComments',
        'imageBaseUrl',
        'linkNoFollow',
        'linkBaseUrl',
        'phraseTags',
    ];

    /** Tvar názvu HTML značky (včetně vlastních prvků s pomlčkou). */
    public const TAG_NAME_PATTERN = '/^[a-zA-Z][a-zA-Z0-9-]*$/';
}
