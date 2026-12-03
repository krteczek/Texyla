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
     * Cache pro loadValidSyntaxKeys().
     *
     * @var list<string>|null
     */
    private static ?array $validSyntaxKeysCache = null;

    /**
     * Načte registr platných syntaxí Texy 4.
     *
     * Zdroj: Texyla/config/valid-syntax-keys.json — jediný zdroj pravdy
     * pro PHP i JS/TS. Obsahuje všechny nativní syntaxe Texy 4.
     *
     * @return list<string>
     *
     * @throws \RuntimeException při chybě načtení nebo neplatné struktuře
     */
    public static function loadValidSyntaxKeys(): array
    {
        if (self::$validSyntaxKeysCache !== null) {
            return self::$validSyntaxKeysCache;
        }

        $path = __DIR__ . '/../config/valid-syntax-keys.json';
        $raw = @file_get_contents($path);

        if ($raw === false) {
            throw new \RuntimeException(
                sprintf('Nelze načíst registr syntaxí: %s', $path),
            );
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new \RuntimeException(
                sprintf('Neplatný JSON v registru syntaxí: %s', $e->getMessage()),
                0,
                $e,
            );
        }

        if (!is_array($data) || !array_is_list($data)) {
            throw new \RuntimeException('Registr syntaxí musí být pole.');
        }

        $result = [];

        foreach ($data as $i => $key) {
            if (!is_string($key)) {
                throw new \RuntimeException(
                    sprintf('Položka %d v registru syntaxí musí být řetězec.', $i),
                );
            }

            $result[] = $key;
        }

        self::$validSyntaxKeysCache = $result;

        return $result;
    }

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
            'allowedSyntax' => self::extractAllowedSyntax(
                $texy->allowedSyntax,
                $warnings,
            ),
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
                'allowedTags' => self::ensureObject($texy->htmlPolicy->allowedTags),
                'allowedClasses' => $texy->htmlPolicy->allowedClasses,
                'allowedStyles' => $texy->htmlPolicy->allowedStyles,
            ],
        ];
    }

    private static function ensureObject(mixed $value): mixed
    {
        if (is_array($value) && $value === []) {
            return new \stdClass();
        }

        return $value;
    }

    /**
     * Převede asociativní pole syntaxí na seznam pouze povolených (true).
     * Uživatelské syntaxe (mimo valid-syntax-keys.json) vyfiltruje
     * a zaznamená do warnings.
     *
     * @param array<string, bool> $allowedSyntax
     * @param list<array{code: string, message: string, syntax: string}> $warnings
     * @return list<string>
     */
    private static function extractAllowedSyntax(
        array $allowedSyntax,
        array &$warnings,
    ): array {
        $validKeys = self::loadValidSyntaxKeys();
        $result = [];

        foreach ($allowedSyntax as $name => $enabled) {
            if ($enabled !== true) {
                continue;
            }

            if (in_array($name, $validKeys, true)) {
                $result[] = $name;
            } else {
                $warnings[] = [
                    'code' => 'unknown-syntax',
                    'message' => sprintf(
                        'Syntaxe "%s" je povolena ve vašem nastavení Texy, ale Texyla ji nezná. Z důvodu bezpečnosti byla ignorována.',
                        $name,
                    ),
                    'syntax' => $name,
                ];
            }
        }

        return $result;
    }

    /**
     * Aplikuje konfiguraci na Texy instanci.
     *
     * Neplatné položky se ignorují, ostatní platné položky se aplikují.
     *
     * @param array<string, mixed> $config
     *
     * @return array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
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
                self::addWarning(
                    $messages,
                    'UNKNOWN_CONFIG_OPTION',
                    sprintf('Unknown configuration option "%s" was ignored.', $key),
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

        foreach (self::loadValidSyntaxKeys() as $name) {
            $result[$name] = false;
        }

        return $result;
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function applyAllowedSyntax(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || !array_is_list($value)) {
            self::addError(
                $messages,
                'INVALID_ALLOWED_SYNTAX',
                'allowedSyntax must be a list of strings.',
            );

            return;
        }

        $validKeys = self::loadValidSyntaxKeys();

        foreach ($value as $name) {
            if (!is_string($name)) {
                self::addError(
                    $messages,
                    'INVALID_ALLOWED_SYNTAX_ITEM',
                    'allowedSyntax must contain only strings.',
                );

                continue;
            }

            if (!in_array($name, $validKeys, true)) {
                self::addWarning(
                    $messages,
                    'UNKNOWN_SYNTAX',
                    sprintf('Unknown syntax "%s" was ignored.', $name),
                );

                continue;
            }

            $texy->allowedSyntax[$name] = true;
        }
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function applyTexyConfig(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || (array_is_list($value) && $value !== [])) {
            self::addError(
                $messages,
                'INVALID_TEXY_CONFIG',
                'config must be an object.',
            );

            return;
        }

        $knownOptions = [
            'typography',
            'hyphenation',
            'headingIds',
            'mergeLines',
            'locale',
            'headingTop',
            'headingIdPrefix',
            'hyphenationWordLimit',
        ];

        foreach ($value as $key => $optionValue) {
            if (!is_string($key) || !in_array($key, $knownOptions, true)) {
                self::addWarning(
                    $messages,
                    'UNKNOWN_TEXY_CONFIG_OPTION',
                    sprintf('Unknown config option "%s" was ignored.', (string) $key),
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
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf('config.%s must be a boolean.', $key),
                    );

                    continue;
                }

                $texy->config->$key = $optionValue;

                continue;
            }

            if (in_array($key, ['locale', 'headingIdPrefix'], true)) {
                if (!is_string($optionValue)) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf('config.%s must be a string.', $key),
                    );

                    continue;
                }

                $texy->config->$key = $optionValue;

                continue;
            }

            if ($key === 'headingTop') {
                if (!is_int($optionValue) || $optionValue < 1 || $optionValue > 6) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        'config.headingTop must be an integer between 1 and 6.',
                    );
                    continue;
                }
                $texy->config->headingTop = $optionValue;
                continue;
            }

            if (!is_int($optionValue)) {
                self::addError(
                    $messages,
                    'INVALID_TEXY_CONFIG_VALUE',
                    sprintf('config.%s must be an integer.', $key),
                );
                continue;
            }

            $texy->config->$key = $optionValue;        
        }
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function applyHtmlPolicy(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || (array_is_list($value) && $value !== [])) {
            self::addError(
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
                self::addWarning(
                    $messages,
                    'UNKNOWN_HTML_POLICY_OPTION',
                    sprintf('Unknown htmlPolicy option "%s" was ignored.', (string) $key),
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
                    self::addError(
                        $messages,
                        'INVALID_HTML_POLICY_VALUE',
                        'htmlPolicy.allowedTags must be a boolean or object.',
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
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_VALUE',
                    sprintf(
                        'htmlPolicy.%s must be a boolean or array.',
                        $key,
                    ),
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
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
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
                self::addError(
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
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_TAG_VALUE',
                    sprintf(
                        'htmlPolicy.allowedTags["%s"] must be a boolean, string, or array.',
                        $tag,
                    ),
                );

                continue;
            }

            $list = [];

            foreach ($attrs as $attr) {
                if (!is_string($attr)) {
                    self::addError(
                        $messages,
                        'INVALID_HTML_POLICY_ATTRIBUTE',
                        sprintf(
                            'htmlPolicy.allowedTags["%s"] must contain only strings.',
                            $tag,
                        ),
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
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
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
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_ITEM',
                    sprintf('%s must contain only strings.', $path),
                );

                continue;
            }

            $result[] = $item;
        }

        return $result;
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function addError(
        array &$messages,
        string $code,
        string $message,
    ): void {
        $messages['error'][] = [
            'code' => $code,
            'message' => $message,
        ];
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function addWarning(
        array &$messages,
        string $code,
        string $message,
    ): void {
        $messages['warning'][] = [
            'code' => $code,
            'message' => $message,
        ];
    }
}
