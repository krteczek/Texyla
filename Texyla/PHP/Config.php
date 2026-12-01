<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class Config
{
    /**
     * Explicitní seznam všech syntaxí Texy 4 (zdroj: vendor/texy/texy/src/Syntax.php).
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
     * Syntaxe, které Texyla umí ovládat v UI.
     * Zatím jen ty, které jsou v TexylaButtonMap.
     * Až mapa poroste, poroste i tento seznam.
     *
     * @var list<string>
     */
    private const KNOWN_SYNTAXES = [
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
        'phrase/code',
        'phrase/quote',
        'phrase/acronym',
        'phrase/acronym-alt',
    ];

    /**
     * Extrahuje serializovatelnou konfiguraci z Texy instance.
     *
     * @return array{
     *     allowedSyntax: list<string>,
     *     warnings: list<array{code: string, message: string, syntax: string}>,
     *     config: array<string, mixed>,
     *     htmlPolicy: array<string, mixed>,
     * }
     */
    public static function extract(Texy $texy): array
    {
        $warnings = [];

        return [
            'allowedSyntax' => self::extractAllowedSyntax($texy->allowedSyntax, $warnings),
            'warnings' => $warnings,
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
     * Převede asociativní pole syntaxí na seznam pouze povolených (true),
     * vyfiltruje neznámé Texyla syntaxe a zaznamená je do warnings.
     *
     * @param array<string, bool> $allowedSyntax
     * @param list<array{code: string, message: string, syntax: string}> $warnings (předáváno odkazem)
     * @return list<string>
     */
    private static function extractAllowedSyntax(array $allowedSyntax, array &$warnings): array
    {
        $result = [];

        foreach ($allowedSyntax as $name => $enabled) {
            if ($enabled !== true) {
                continue;
            }

            if (!in_array($name, self::ALL_SYNTAXES, true)) {
                $warnings[] = [
                    'code' => 'unknown-texy-syntax',
                    'message' => sprintf(
                        'Syntaxe "%s" je povolena, ale Texy 4 ji nezná. Bude ignorována.',
                        $name,
                    ),
                    'syntax' => $name,
                ];
                continue;
            }

            if (!in_array($name, self::KNOWN_SYNTAXES, true)) {
                $warnings[] = [
                    'code' => 'unknown-syntax',
                    'message' => sprintf(
                        'Syntaxe "%s" je povolena v Texy, ale Texyla ji nezná. V editoru pro ni nebude tlačítko.',
                        $name,
                    ),
                    'syntax' => $name,
                ];
                continue;
            }

            $result[] = $name;
        }

        return $result;
    }

    /**
     * Aplikuje konfiguraci na Texy instanci.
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
            throw new \InvalidArgumentException('allowedSyntax must be an array.');
        }

        // Ověříme, že jde o list<string> (ne asociativní pole).
        if (!array_is_list($value)) {
            throw new \InvalidArgumentException(
                'allowedSyntax must be a list of strings, not an associative array.',
            );
        }

        foreach ($value as $name) {
            if (!is_string($name)) {
                throw new \InvalidArgumentException(
                    'allowedSyntax must contain only strings.',
                );
            }

            if (!in_array($name, self::ALL_SYNTAXES, true)) {
                throw new \InvalidArgumentException(
                    sprintf('allowedSyntax contains unknown syntax "%s".', $name),
                );
            }

            $texy->allowedSyntax[$name] = true;
        }
    }

    // ... applyTexyConfig(), applyHtmlPolicy(), validateAllowedTags(), validateStringList() beze změny
}