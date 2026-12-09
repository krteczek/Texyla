<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

/**
 * Sdílené konstanty pravidel pro blok "config" (podporované klíče a meze hodnot).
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
     * Podporované položky bloku "config".
     *
     * @var list<string>
     */
    public const TEXY_CONFIG_KEYS = [
        'typography',
        'hyphenation',
        'headingIds',
        'mergeLines',
        'locale',
        'headingTop',
        'headingIdPrefix',
        'hyphenationWordLimit',
    ];
}
