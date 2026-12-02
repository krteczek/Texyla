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
                'allowedTags' => self::ensureObject($texy->htmlPolicy->allowedTags),                'allowedClasses' => $texy->htmlPolicy->allowedClasses,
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
     * @param list<array{code: string, message: string, syntax: string}> $warnings (předáváno odkazem)
     * @return list<string>
     */
    private static function extractAllowedSyntax(array $allowedSyntax, array &$warnings): array
    {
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
     * @param array<string, mixed> $config
     *
     * @throws \InvalidArgumentException při nevalidní struktuře
     */
    public static function apply(Texy $texy, array $config): void
    {
        $texy->allowedSyntax = self::createDefaultDisabledSyntaxes();
        $texy->htmlPolicy->allowedTags = false;
        $texy->htmlPolicy->allowedClasses = false;
        $texy->htmlPolicy->allowedStyles = false;

        if (array_key_exists('allowedSyntax', $config)) {
            self::applyAllowedSyntax($texy, $config['allowedSyntax']);
        }

        if (array_key_exists('config', $config)) {
            self::applyTexyConfig($texy, $config['config']);
        }

        if (array_key_exists('htmlPolicy', $config)) {
            self::applyHtmlPolicy($texy, $config['htmlPolicy']);
        }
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
     */
    private static function applyAllowedSyntax(Texy $texy, mixed $value): void
    {
        if (!is_array($value) || !array_is_list($value)) {
            throw new \InvalidArgumentException(
                'allowedSyntax must be a list of strings.',
            );
        }

        $validKeys = self::loadValidSyntaxKeys();

        foreach ($value as $name) {
            if (!is_string($name)) {
                throw new \InvalidArgumentException(
                    'allowedSyntax must contain only strings.',
                );
            }

            if (!in_array($name, $validKeys, true)) {
                throw new \InvalidArgumentException(
                    sprintf('allowedSyntax contains unknown syntax "%s".', $name),
                );
            }

            $texy->allowedSyntax[$name] = true;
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