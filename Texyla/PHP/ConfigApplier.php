<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

/**
 * Aplikace konfigurace od klienta na Texy instanci s validací a hlášením chyb.
 *
 * Interní třída. Veřejné rozhraní je fasáda {@see Config}.
 *
 * @internal
 */
final class ConfigApplier
{
    /**
     * Aplikuje konfiguraci na Texy instanci.
     *
     * Neplatné položky se ignorují, ostatní platné položky se aplikují.
     *
     * @param array<string, mixed> $config
     *
     * @return array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * }
     */
    public static function apply(Texy $texy, array $config): array
    {
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        // Bezpečné výchozí nastavení.
        $texy->allowedSyntax = self::createDefaultDisabledSyntaxes();
        $texy->htmlPolicy->allowedTags = false;
        $texy->htmlPolicy->allowedClasses = false;
        $texy->htmlPolicy->allowedStyles = false;

        $knownOptions = [
            'allowedSyntax',
            'config',
            'htmlPolicy',
        ];

        foreach ($config as $key => $_value) {
            if (!in_array($key, $knownOptions, true)) {
                ConfigMessages::addWarning(
                    $messages,
                    'UNKNOWN_CONFIG_OPTION',
                    sprintf('Unknown configuration option "%s" was ignored.', $key),
                    ['option' => $key],
                );
            }
        }

        if (array_key_exists('allowedSyntax', $config)) {
            self::applyAllowedSyntax(
                $texy,
                $config['allowedSyntax'],
                $messages,
            );
        }

        if (array_key_exists('config', $config)) {
            self::applyTexyConfig(
                $texy,
                $config['config'],
                $messages,
            );
        }

        if (array_key_exists('htmlPolicy', $config)) {
            self::applyHtmlPolicy(
                $texy,
                $config['htmlPolicy'],
                $messages,
            );
        }

        return $messages;
    }

    /**
     * @return array<string, false>
     */
    private static function createDefaultDisabledSyntaxes(): array
    {
        $result = [];

        foreach (ConfigLoader::loadValidSyntaxKeys() as $name) {
            $result[$name] = false;
        }

        return $result;
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     */
    private static function applyAllowedSyntax(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || !array_is_list($value)) {
            ConfigMessages::addError(
                $messages,
                'INVALID_ALLOWED_SYNTAX',
                'allowedSyntax must be a list of strings.',
            );

            return;
        }

        $validKeys = ConfigLoader::loadValidSyntaxKeys();

        foreach ($value as $name) {
            if (!is_string($name)) {
                ConfigMessages::addError(
                    $messages,
                    'INVALID_ALLOWED_SYNTAX_ITEM',
                    'allowedSyntax must contain only strings.',
                );

                continue;
            }

            if (!in_array($name, $validKeys, true)) {
                ConfigMessages::addWarning(
                    $messages,
                    'UNKNOWN_SYNTAX',
                    sprintf('Unknown syntax "%s" was ignored.', $name),
                    ['syntax' => $name],
                );

                continue;
            }

            $texy->allowedSyntax[$name] = true;
        }
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     */
    private static function applyTexyConfig(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || (array_is_list($value) && $value !== [])) {
            ConfigMessages::addError(
                $messages,
                'INVALID_TEXY_CONFIG',
                'config must be an object.',
            );

            return;
        }

        $knownOptions = TexyConfigRules::TEXY_CONFIG_KEYS;

        foreach ($value as $key => $optionValue) {
            if (!is_string($key) || !in_array($key, $knownOptions, true)) {
                ConfigMessages::addWarning(
                    $messages,
                    'UNKNOWN_TEXY_CONFIG_OPTION',
                    sprintf('Unknown config option "%s" was ignored.', (string) $key),
                    ['option' => (string) $key],
                );

                continue;
            }

            if (in_array($key, [
                'typography',
                'hyphenation',
                'headingIds',
                'mergeLines',
            ], true)) {
                if (!is_bool($optionValue)) {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf('config.%s must be a boolean.', $key),
                        ['reason' => 'boolean', 'option' => $key],
                    );

                    continue;
                }

                $texy->config->$key = $optionValue;

                continue;
            }

            if (in_array($key, ['locale', 'headingIdPrefix'], true)) {
                if (!is_string($optionValue)) {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf('config.%s must be a string.', $key),
                        ['reason' => 'string', 'option' => $key],
                    );

                    continue;
                }

                if ($key === 'locale' && !array_key_exists($optionValue, $texy->config->locales)) {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf(
                            'config.locale must be one of: %s.',
                            implode(', ', array_map('strval', array_keys($texy->config->locales))),
                        ),
                        ['reason' => 'locale', 'locales' => implode(', ', array_map('strval', array_keys($texy->config->locales)))],
                    );

                    continue;
                }

                if (
                    $key === 'headingIdPrefix'
                    && mb_strlen($optionValue, 'UTF-8') > TexyConfigRules::MAX_HEADING_ID_PREFIX_LENGTH
                ) {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf(
                            'config.headingIdPrefix must be at most %d characters.',
                            TexyConfigRules::MAX_HEADING_ID_PREFIX_LENGTH,
                        ),
                        ['reason' => 'max_length', 'option' => 'headingIdPrefix', 'max' => TexyConfigRules::MAX_HEADING_ID_PREFIX_LENGTH],
                    );

                    continue;
                }

                $texy->config->$key = $optionValue;

                continue;
            }

            if ($key === 'headingTop') {
                if (!is_int($optionValue) || $optionValue < 1 || $optionValue > 6) {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        'config.headingTop must be an integer between 1 and 6.',
                        ['reason' => 'range', 'option' => 'headingTop', 'min' => 1, 'max' => 6],
                    );
                    continue;
                }
                $texy->config->headingTop = $optionValue;
                continue;
            }

            if (
                !is_int($optionValue)
                || $optionValue < TexyConfigRules::MIN_HYPHENATION_WORD_LIMIT
                || $optionValue > TexyConfigRules::MAX_HYPHENATION_WORD_LIMIT
            ) {
                ConfigMessages::addError(
                    $messages,
                    'INVALID_TEXY_CONFIG_VALUE',
                    sprintf(
                        'config.hyphenationWordLimit must be an integer between %d and %d.',
                        TexyConfigRules::MIN_HYPHENATION_WORD_LIMIT,
                        TexyConfigRules::MAX_HYPHENATION_WORD_LIMIT,
                    ),
                    ['reason' => 'range', 'option' => 'hyphenationWordLimit', 'min' => TexyConfigRules::MIN_HYPHENATION_WORD_LIMIT, 'max' => TexyConfigRules::MAX_HYPHENATION_WORD_LIMIT],
                );

                continue;
            }

            $texy->config->hyphenationWordLimit = $optionValue;

        }
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     */
    private static function applyHtmlPolicy(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || (array_is_list($value) && $value !== [])) {
            ConfigMessages::addError(
                $messages,
                'INVALID_HTML_POLICY',
                'htmlPolicy must be an object.',
            );

            return;
        }

        $knownOptions = [
            'allowedTags',
            'allowedClasses',
            'allowedStyles',
        ];

        foreach ($value as $key => $optionValue) {
            if (!is_string($key) || !in_array($key, $knownOptions, true)) {
                ConfigMessages::addWarning(
                    $messages,
                    'UNKNOWN_HTML_POLICY_OPTION',
                    sprintf('Unknown htmlPolicy option "%s" was ignored.', (string) $key),
                    ['option' => (string) $key],
                );

                continue;
            }

            if ($key === 'allowedTags') {
                if (is_bool($optionValue)) {
                    $texy->htmlPolicy->allowedTags = $optionValue;
                } elseif (is_array($optionValue)) {
                    $texy->htmlPolicy->allowedTags = self::validateAllowedTags(
                        $optionValue,
                        $messages,
                    );
                } else {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_HTML_POLICY_VALUE',
                        'htmlPolicy.allowedTags must be a boolean or object.',
                        ['reason' => 'allowed_tags'],
                    );
                }

                continue;
            }

            if (is_bool($optionValue)) {
                if ($key === 'allowedClasses') {
                    $texy->htmlPolicy->allowedClasses = $optionValue;
                } else {
                    $texy->htmlPolicy->allowedStyles = $optionValue;
                }

                continue;
            }

            if (!is_array($optionValue)) {
                ConfigMessages::addError(
                    $messages,
                    'INVALID_HTML_POLICY_VALUE',
                    sprintf(
                        'htmlPolicy.%s must be a boolean or array.',
                        $key,
                    ),
                    ['reason' => 'bool_or_array', 'option' => $key],
                );

                continue;
            }

            $validated = self::validateStringList(
                $optionValue,
                'htmlPolicy.' . $key,
                $messages,
            );

            if ($key === 'allowedClasses') {
                $texy->htmlPolicy->allowedClasses = $validated;
            } else {
                $texy->htmlPolicy->allowedStyles = $validated;
            }
        }
    }

    /**
     * @param array<mixed, mixed> $value
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     *
     * @return array<array<int, string>|bool|string>
     */
    private static function validateAllowedTags(
        array $value,
        array &$messages,
    ): array {
        $result = [];

        foreach ($value as $tag => $attrs) {
            if (!is_string($tag)) {
                ConfigMessages::addError(
                    $messages,
                    'INVALID_HTML_POLICY_TAG',
                    'htmlPolicy.allowedTags keys must be strings.',
                );

                continue;
            }

            if (is_bool($attrs) || is_string($attrs)) {
                $result[$tag] = $attrs;

                continue;
            }

            if (!is_array($attrs)) {
                ConfigMessages::addError(
                    $messages,
                    'INVALID_HTML_POLICY_TAG_VALUE',
                    sprintf(
                        'htmlPolicy.allowedTags["%s"] must be a boolean, string, or array.',
                        $tag,
                    ),
                    ['tag' => $tag],
                );

                continue;
            }

            $list = [];

            foreach ($attrs as $attr) {
                if (!is_string($attr)) {
                    ConfigMessages::addError(
                        $messages,
                        'INVALID_HTML_POLICY_ATTRIBUTE',
                        sprintf(
                            'htmlPolicy.allowedTags["%s"] must contain only strings.',
                            $tag,
                        ),
                        ['tag' => $tag],
                    );

                    continue;
                }

                $list[] = $attr;
            }

            $result[$tag] = $list;
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed> $value
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     *
     * @return list<string>
     */
    private static function validateStringList(
        array $value,
        string $path,
        array &$messages,
    ): array {
        $result = [];

        foreach ($value as $item) {
            if (!is_string($item)) {
                ConfigMessages::addError(
                    $messages,
                    'INVALID_HTML_POLICY_ITEM',
                    sprintf('%s must contain only strings.', $path),
                    ['path' => $path],
                );

                continue;
            }

            $result[] = $item;
        }

        return $result;
    }
}
