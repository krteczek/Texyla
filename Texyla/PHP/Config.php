<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

/**
 * Extrakce a aplikace serializovatelné konfigurace Texy 4.
 *
 * Nezahrnuje callbacky, vlastní renderery ani AST průchody – ty nejsou
 * přes JSON přenositelné. Hostitelská aplikace je musí řešit sama.
 */
final class Config
{
    /**
     * Explicitní seznam všech syntaxí Texy 4 (zdroj: vendor/texy/texy/src/Syntax.php).
     * Slouží jako dokumentace, co všechno lze v Texy ovlivnit.
     * "Vše zakázáno" = každá je nastavena na false.
     *
     * NEobsahuje deprecated 'phrase/em-alt2' (Texy 4 by hlásil deprecation warning).
     *
     * Údržba: když Texy 4 přidá novou syntaxi, doplňte ji sem.
     *
     * @var list<string>
     */
    private const ALL_SYNTAXES = [
        // Block – delimited (/--xxx)
        'blocks',
        'block/default',
        'block/pre',
        'block/code',
        'block/html',
        'block/text',
        'block/texysource',
        'block/comment',
        'block/div',
        // Block – struktury
        'fenced-code',
        'blockquote',
        'figure',
        'heading/underlined',
        'heading/surrounded',
        'horizline',
        'list',
        'list/decimal',
        'list/roman',
        'list/alpha',
        'list/definition',
        'table',
        // Block – referenční definice
        'image/definition',
        'link/definition',
        'link/reference',
        // Inline – formátování textu
        'phrase/strong',
        'phrase/strong+em',
        'phrase/em',
        'phrase/em-alt',
        'phrase/ins',
        'phrase/del',
        'phrase/sup',
        'phrase/sup-alt',
        'phrase/sub',
        'phrase/sub-alt',
        'phrase/span',
        'phrase/span-alt',
        'phrase/acronym',
        'phrase/acronym-alt',
        'phrase/code',
        'phrase/quote',
        'phrase/notexy',
        'phrase/escaped-asterix',
        // Inline – odkazy
        'phrase/link',
        'phrase/quicklink',
        'phrase/wikilink',
        'phrase/markdown',
        'link/url',
        'link/email',
        // Inline – obrázky
        'image',
        // Inline – speciální
        'emoticon',
        'html/tag',
        'html/comment',
        'html/entity',
        'script',
    ];

    /**
     * Extrahuje serializovatelnou konfiguraci z Texy instance.
     *
     * @return array{
     *     allowedSyntax: array<string, bool>,
     *     config: array<string, mixed>,
     *     htmlPolicy: array{
     *         allowedTags: bool|array<mixed>,
     *         allowedClasses: bool|array<int, string>,
     *         allowedStyles: bool|array<int, string>,
     *     },
     * }
     */
    public static function extract(Texy $texy): array
    {
        return [
            'allowedSyntax' => $texy->allowedSyntax,
            'config' => [
                'locale' => $texy->config->locale,
                'typography' => $texy->config->typography,
                'hyphenation' => $texy->config->hyphenation,
                'hyphenationWordLimit' => $texy->config->hyphenationWordLimit,
                'headingTop' => $texy->config->headingTop,
                'headingIds' => $texy->config->headingIds,
                'headingIdPrefix' => $texy->config->headingIdPrefix,
                'mergeLines' => $texy->config->mergeLines,
            ],
            'htmlPolicy' => [
                'allowedTags' => $texy->htmlPolicy->allowedTags,
                'allowedClasses' => $texy->htmlPolicy->allowedClasses,
                'allowedStyles' => $texy->htmlPolicy->allowedStyles,
            ],
        ];
    }

    /**
     * Aplikuje konfiguraci na Texy instanci.
     *
     * Výchozí stav: vše zakázáno (allowedSyntax = všechny false, htmlPolicy = false).
     * Povolí se jen to, co je v $config.
     *
     * @param array<string, mixed> $config
     *
     * @throws \InvalidArgumentException při nevalidní struktuře
     */
    public static function apply(Texy $texy, array $config): void
    {
        // 1. Výchozí stav: vše zakázáno
        $texy->allowedSyntax = self::createDefaultDisabledSyntaxes();
        $texy->htmlPolicy->allowedTags = false;
        $texy->htmlPolicy->allowedClasses = false;
        $texy->htmlPolicy->allowedStyles = false;

        // 2. Validace a aplikace allowedSyntax
        if (array_key_exists('allowedSyntax', $config)) {
            self::applyAllowedSyntax($texy, $config['allowedSyntax']);
        }

        // 3. Validace a aplikace config
        if (array_key_exists('config', $config)) {
            self::applyTexyConfig($texy, $config['config']);
        }

        // 4. Validace a aplikace htmlPolicy
        if (array_key_exists('htmlPolicy', $config)) {
            self::applyHtmlPolicy($texy, $config['htmlPolicy']);
        }

        // 5. Neznámé klíče na top level – ignorujeme (pro hostitelská metadata).
    }

    /**
     * Serializuje konfiguraci do JSON.
     *
     * HTML citlivé znaky jsou zakódovány pomocí JSON_HEX_*.
     * Při vkládání výsledku do HTML atributu je přesto nutné
     * provést HTML escapování pomocí htmlspecialchars().
     *
     * @param array<string, mixed> $config
     */
    public static function toJson(array $config): string
    {
        return json_encode(
            $config,
            JSON_THROW_ON_ERROR
                | JSON_UNESCAPED_SLASHES
                | JSON_UNESCAPED_UNICODE
                | JSON_HEX_TAG
                | JSON_HEX_AMP
                | JSON_HEX_APOS
                | JSON_HEX_QUOT,
        );
    }

    /**
     * Vytvoří seznam všech známých syntaxí ve výchozím zakázaném stavu.
     *
     * @return array<string, false>
     */
    private static function createDefaultDisabledSyntaxes(): array
    {
        $result = [];

        foreach (self::ALL_SYNTAXES as $name) {
            $result[$name] = false;
        }

        return $result;
    }

    /**
     * @param mixed $value
     */
    private static function applyAllowedSyntax(Texy $texy, mixed $value): void
    {
        if (!is_array($value)) {
            throw new \InvalidArgumentException('allowedSyntax must be an object.');
        }

        foreach ($value as $name => $enabled) {
            if (!is_string($name)) {
                throw new \InvalidArgumentException('allowedSyntax keys must be strings.');
            }

            if (!is_bool($enabled)) {
                throw new \InvalidArgumentException(
                    sprintf('allowedSyntax["%s"] must be a boolean.', $name),
                );
            }

            $texy->allowedSyntax[$name] = $enabled;
        }
    }

    /**
     * @param mixed $value
     */
    private static function applyTexyConfig(Texy $texy, mixed $value): void
    {
        if (!is_array($value)) {
            throw new \InvalidArgumentException('config must be an object.');
        }

        $boolProps = ['typography', 'hyphenation', 'headingIds', 'mergeLines'];

        foreach ($boolProps as $prop) {
            if (!array_key_exists($prop, $value)) {
                continue;
            }

            if (!is_bool($value[$prop])) {
                throw new \InvalidArgumentException(
                    sprintf('config.%s must be a boolean.', $prop),
                );
            }

            $texy->config->$prop = $value[$prop];
        }

        if (array_key_exists('locale', $value)) {
            if (!is_string($value['locale'])) {
                throw new \InvalidArgumentException('config.locale must be a string.');
            }

            $texy->config->locale = $value['locale'];
        }

        if (array_key_exists('headingTop', $value)) {
            if (!is_int($value['headingTop'])) {
                throw new \InvalidArgumentException('config.headingTop must be an integer.');
            }

            $texy->config->headingTop = $value['headingTop'];
        }

        if (array_key_exists('headingIdPrefix', $value)) {
            if (!is_string($value['headingIdPrefix'])) {
                throw new \InvalidArgumentException('config.headingIdPrefix must be a string.');
            }

            $texy->config->headingIdPrefix = $value['headingIdPrefix'];
        }

        if (array_key_exists('hyphenationWordLimit', $value)) {
            if (!is_int($value['hyphenationWordLimit'])) {
                throw new \InvalidArgumentException('config.hyphenationWordLimit must be an integer.');
            }

            $texy->config->hyphenationWordLimit = $value['hyphenationWordLimit'];
        }
    }

    /**
     * @param mixed $value
     */
    private static function applyHtmlPolicy(Texy $texy, mixed $value): void
    {
        if (!is_array($value)) {
            throw new \InvalidArgumentException('htmlPolicy must be an object.');
        }

        if (array_key_exists('allowedTags', $value)) {
            $tags = $value['allowedTags'];

            if (is_bool($tags)) {
                $texy->htmlPolicy->allowedTags = $tags;
            } elseif (is_array($tags)) {
                $texy->htmlPolicy->allowedTags = self::validateAllowedTags($tags);
            } else {
                throw new \InvalidArgumentException('htmlPolicy.allowedTags must be a boolean or object.');
            }
        }

        if (array_key_exists('allowedClasses', $value)) {
            $classes = $value['allowedClasses'];

            if (is_bool($classes)) {
                $texy->htmlPolicy->allowedClasses = $classes;
            } elseif (is_array($classes)) {
                $texy->htmlPolicy->allowedClasses = self::validateStringList(
                    $classes,
                    'htmlPolicy.allowedClasses',
                );
            } else {
                throw new \InvalidArgumentException('htmlPolicy.allowedClasses must be a boolean or array.');
            }
        }

        if (array_key_exists('allowedStyles', $value)) {
            $styles = $value['allowedStyles'];

            if (is_bool($styles)) {
                $texy->htmlPolicy->allowedStyles = $styles;
            } elseif (is_array($styles)) {
                $texy->htmlPolicy->allowedStyles = self::validateStringList(
                    $styles,
                    'htmlPolicy.allowedStyles',
                );
            } else {
                throw new \InvalidArgumentException('htmlPolicy.allowedStyles must be a boolean or array.');
            }
        }
    }

    /**
     * @param array<mixed, mixed> $value
     *
     * @return array<array<int, string>|bool|string>
     */
    private static function validateAllowedTags(array $value): array
    {
        $result = [];

        foreach ($value as $tag => $attrs) {
            if (!is_string($tag)) {
                throw new \InvalidArgumentException('htmlPolicy.allowedTags keys must be strings.');
            }

            if (is_bool($attrs) || is_string($attrs)) {
                $result[$tag] = $attrs;
            } elseif (is_array($attrs)) {
                $list = [];

                foreach ($attrs as $attr) {
                    if (!is_string($attr)) {
                        throw new \InvalidArgumentException(
                            sprintf('htmlPolicy.allowedTags["%s"] must contain only strings.', $tag),
                        );
                    }

                    $list[] = $attr;
                }

                $result[$tag] = $list;
            } else {
                throw new \InvalidArgumentException(
                    sprintf('htmlPolicy.allowedTags["%s"] must be a boolean, string, or array.', $tag),
                );
            }
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed> $value
     *
     * @return list<string>
     */
    private static function validateStringList(array $value, string $path): array
    {
        $result = [];

        foreach ($value as $item) {
            if (!is_string($item)) {
                throw new \InvalidArgumentException(sprintf('%s must contain only strings.', $path));
            }

            $result[] = $item;
        }

        return $result;
    }
}