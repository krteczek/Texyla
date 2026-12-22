<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

/**
 * Server cap: limiting the client configuration (client × server
 * intersection).
 *
 * Internal class. The public interface is the {@see Config} facade.
 *
 * @internal
 */
final class ServerCap
{
    /**
     * Intersects the client configuration with the server cap.
     *
     * The server cap has the same shape as the instance configuration.
     * Texyla never uses it to broaden what the client sent — only to narrow
     * it. Whatever the server does not mention is left to the client. An
     * allowedSyntax or htmlPolicy key that the client did not send at all
     * is not filled in from the cap (the safe default state from apply()
     * applies). The exception is config: server values are always enforced,
     * even if the client omitted the config block or sent it invalid.
     * urlPolicy is intersected with the server's scheme lists; when the
     * cap has no urlPolicy section, the shipped default schemes apply
     * ({@see UrlPolicyRules::DEFAULT_LINK_SCHEMES}), so a public endpoint
     * is covered even without its own cap file section.
     *
     * @param array<string, mixed> $requested
     * @param array<string, mixed> $server
     *
     * @return array{
     *     config: array<string, mixed>,
     *     messages: array{
     *         error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *         warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     *     }
     * }
     *
     * @throws \InvalidArgumentException on an invalid server cap
     */
    public static function constrain(array $requested, array $server): array
    {
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        $knownOptions = ['allowedSyntax', 'config', 'htmlPolicy', 'urlPolicy'];

        foreach ($server as $key => $_value) {
            if (!in_array($key, $knownOptions, true)) {
                throw new \InvalidArgumentException(
                    sprintf('Unknown server config option "%s".', $key),
                );
            }
        }

        $result = $requested;

        if (array_key_exists('allowedSyntax', $server)) {
            $result = self::constrainAllowedSyntax(
                $result,
                $server['allowedSyntax'],
                $messages,
            );
        }

        if (array_key_exists('config', $server)) {
            $result = self::constrainTexyConfig(
                $result,
                $server['config'],
                $messages,
            );
        }

        if (array_key_exists('htmlPolicy', $server)) {
            $result = self::constrainHtmlPolicy(
                $result,
                $server['htmlPolicy'],
                $messages,
            );
        }

        $result = self::constrainUrlPolicy(
            $result,
            $server['urlPolicy'] ?? null,
            $messages,
        );

        return [
            'config' => $result,
            'messages' => $messages,
        ];
    }

    /**
     * Intersects the client's URL schemes with the server's scheme lists.
     *
     * The client may narrow freely and broaden only up to the server cap;
     * broadening past it requires editing texyla-security.json on the
     * server. A missing section (or a missing list within it) means the
     * shipped default schemes. The registry is the absolute ceiling: a
     * server list naming a scheme outside it is an invalid cap, a hard
     * error like any other invalid cap value.
     *
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainUrlPolicy(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        $defaults = [
            'linkSchemes' => UrlPolicyRules::DEFAULT_LINK_SCHEMES,
            'imageSchemes' => UrlPolicyRules::DEFAULT_IMAGE_SCHEMES,
        ];

        // Server values are always validated, even if the client did not
        // send urlPolicy: an invalid cap is a deployment error.
        $allowed = $defaults;

        if ($server !== null) {
            $server = self::mapToArray($server);

            if ($server === null) {
                throw new \InvalidArgumentException(
                    'Server config "urlPolicy" must be an object.',
                );
            }

            foreach ($server as $key => $value) {
                if (!array_key_exists($key, $defaults)) {
                    throw new \InvalidArgumentException(
                        sprintf(
                            'Unknown server config option "urlPolicy.%s".',
                            $key,
                        ),
                    );
                }

                $kind = $key === 'linkSchemes' ? 'link' : 'image';
                $allowed[$key] = self::serverSchemes($value, $key, $kind);
            }
        }

        $current = self::mapToArray($requested['urlPolicy'] ?? null);

        if ($current === null) {
            // Absent or invalid shape: apply()'s safe default (no scheme)
            // or its error applies; nothing to intersect.
            return $requested;
        }

        $restricted = false;

        foreach (['linkPattern' => 'linkSchemes', 'imagePattern' => 'imageSchemes'] as $option => $listKey) {
            if (!array_key_exists($option, $current)) {
                continue;
            }

            $clientValue = $current[$option];

            if ($clientValue !== null && !is_string($clientValue)) {
                continue;
            }

            $kind = $option === 'linkPattern' ? 'link' : 'image';
            $schemes = UrlPolicyRules::parsePattern($clientValue, $kind);

            if ($schemes === null) {
                // Invalid shape or scheme outside the registry: apply()
                // reports it and keeps the safe default.
                continue;
            }

            $effective = array_values(
                array_intersect($schemes, $allowed[$listKey]),
            );

            if ($effective !== $schemes) {
                $restricted = true;

                ConfigMessages::addWarning(
                    $messages,
                    'SERVER_RESTRICTED_URL_POLICY',
                    sprintf(
                        'urlPolicy.%s was restricted by the server configuration.',
                        $option,
                    ),
                    ['option' => $option],
                );
            }

            $current[$option] = UrlPolicyRules::buildPattern($effective, $kind);
        }

        // Written back only on an actual restriction, like htmlPolicy:
        // an untouched client block keeps its exact shape (null stays
        // null, meaning no scheme allowed).
        if ($restricted) {
            $requested['urlPolicy'] = $current;
        }

        return $requested;
    }

    /**
     * @param 'link'|'image' $kind
     *
     * @return list<string>
     */
    private static function serverSchemes(
        mixed $value,
        string $key,
        string $kind,
    ): array {
        if (!is_array($value) || !array_is_list($value)) {
            throw new \InvalidArgumentException(
                sprintf(
                    'Server config "urlPolicy.%s" must be a list of strings.',
                    $key,
                ),
            );
        }

        $registry = ConfigLoader::loadUrlSchemes()[$kind];
        $result = [];

        foreach ($value as $scheme) {
            if (!is_string($scheme) || !in_array($scheme, $registry, true)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Server config "urlPolicy.%s" contains a scheme outside the url-schemes registry.',
                        $key,
                    ),
                );
            }

            $result[] = $scheme;
        }

        return $result;
    }

    /**
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainAllowedSyntax(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        if (!is_array($server) || !array_is_list($server)) {
            throw new \InvalidArgumentException(
                'Server config "allowedSyntax" must be a list of strings.',
            );
        }

        $validKeys = ConfigLoader::loadValidSyntaxKeys();
        $allowed = [];

        foreach ($server as $name) {
            if (!is_string($name) || !in_array($name, $validKeys, true)) {
                throw new \InvalidArgumentException(
                    'Server config "allowedSyntax" contains an unknown syntax.',
                );
            }

            $allowed[] = $name;
        }

        if (!array_key_exists('allowedSyntax', $requested)) {
            return $requested;
        }

        $client = $requested['allowedSyntax'];

        if (!is_array($client) || !array_is_list($client)) {
            // apply() reports the invalid shape — we do not change it here.
            return $requested;
        }

        $kept = [];
        $removed = [];

        foreach ($client as $name) {
            if (is_string($name) && !in_array($name, $allowed, true)) {
                $removed[] = $name;

                continue;
            }

            $kept[] = $name;
        }

        foreach ($removed as $name) {
            ConfigMessages::addWarning(
                $messages,
                'SERVER_RESTRICTED_SYNTAX',
                sprintf(
                    'Syntax "%s" is not allowed by the server configuration.',
                    $name,
                ),
                ['syntax' => $name],
            );
        }

        $requested['allowedSyntax'] = $kept;

        return $requested;
    }

    /**
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainTexyConfig(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        $server = self::mapToArray($server);

        if ($server === null) {
            throw new \InvalidArgumentException(
                'Server config "config" must be an object.',
            );
        }

        foreach ($server as $key => $value) {
            if (!in_array($key, TexyConfigRules::SERVER_CONFIG_KEYS, true)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Unknown server config option "config.%s".',
                        $key,
                    ),
                );
            }

            self::assertServerConfigValue($key, $value);
        }

        if ($server === []) {
            return $requested;
        }

        // Server config values are always enforced, even if the client did
        // not send the config block at all or sent it invalid. Otherwise,
        // omitting the block would bypass the enforcement that applies with
        // "config": {}. An invalid shape is reported with the same error
        // that apply() would give.
        $current = self::mapToArray($requested['config'] ?? null);

        if (!array_key_exists('config', $requested)) {
            $current = [];
        } elseif ($current === null) {
            ConfigMessages::addError(
                $messages,
                'INVALID_TEXY_CONFIG',
                'config must be an object.',
            );
            $current = [];
        }

        foreach ($server as $key => $value) {
            $hadValue = array_key_exists($key, $current);
            $previous = $current[$key] ?? null;

            $current[$key] = $value;

            if ($hadValue && $previous !== $value) {
                ConfigMessages::addWarning(
                    $messages,
                    'SERVER_FORCED_CONFIG',
                    sprintf(
                        'config.%s was overridden by the server configuration.',
                        $key,
                    ),
                    ['option' => $key],
                );
            }
        }

        $requested['config'] = $current;

        return $requested;
    }

    /**
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainHtmlPolicy(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        $server = self::mapToArray($server);

        if ($server === null) {
            throw new \InvalidArgumentException(
                'Server config "htmlPolicy" must be an object.',
            );
        }

        $knownOptions = ['allowedTags', 'allowedClasses', 'allowedStyles'];

        // Server values are always validated, even if the client did not
        // send htmlPolicy or sent it invalid. An invalid cap is a deployment
        // error and must not silently pass just because it did not happen
        // to apply.
        $validated = [];

        foreach ($server as $key => $value) {
            if (!in_array($key, $knownOptions, true)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Unknown server config option "htmlPolicy.%s".',
                        $key,
                    ),
                );
            }

            $validated[$key] = $key === 'allowedTags'
                ? self::serverTags($value)
                : self::serverBooleanOrList($value, $key);
        }

        $current = self::mapToArray($requested['htmlPolicy'] ?? null);

        if ($current === null) {
            return $requested;
        }

        $restricted = false;

        foreach ($validated as $key => $serverValue) {
            if (!array_key_exists($key, $current)) {
                continue;
            }

            $clientValue = $current[$key];

            if (!is_array($clientValue) && !is_bool($clientValue)) {
                continue;
            }

            $effective = $key === 'allowedTags'
                ? self::constrainTags($clientValue, $serverValue)
                : self::constrainBooleanOrList($clientValue, $serverValue);

            if ($effective !== $clientValue) {
                $restricted = true;

                ConfigMessages::addWarning(
                    $messages,
                    'SERVER_RESTRICTED_HTML_POLICY',
                    sprintf(
                        'htmlPolicy.%s was restricted by the server configuration.',
                        $key,
                    ),
                    ['option' => $key],
                );
            }

            $current[$key] = $effective;
        }

        // Written back only on an actual restriction. Otherwise an empty
        // JSON object {} would turn into an empty array [] and apply()
        // would reject a valid htmlPolicy:{} as an invalid shape.
        if ($restricted) {
            $requested['htmlPolicy'] = $current;
        }

        return $requested;
    }

    /**
     * The cap's allowedTags is validated strictly (an invalid cap is a
     * deployment error), but it also accepts Texy's native shapes — the
     * list item `'strong'` and the global key `'*'` — because the cap has
     * the same shape as the instance configuration and the host may copy
     * it from there. The shapes are then normalized as in extract() (list
     * to map, `'*'` dissolved into the tags) so that the intersection with
     * the client map compares like with like.
     *
     * @return array<string, bool|string|list<string>>|bool
     */
    private static function serverTags(mixed $value): array|bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if ($value instanceof \stdClass) {
            $value = get_object_vars($value);
        }

        if (!is_array($value)) {
            throw new \InvalidArgumentException(
                'Server config "htmlPolicy.allowedTags" must be a boolean or object.',
            );
        }

        foreach ($value as $tag => $attributes) {
            if (is_int($tag)) {
                // List shape: the value is a tag name without attributes.
                if (
                    !is_string($attributes)
                    || ($attributes !== '*'
                        && preg_match(TexyConfigRules::TAG_NAME_PATTERN, $attributes) !== 1)
                ) {
                    throw new \InvalidArgumentException(
                        'Server config "htmlPolicy.allowedTags" keys must be HTML tag names.',
                    );
                }

                continue;
            }

            if (
                $tag !== '*'
                && preg_match(TexyConfigRules::TAG_NAME_PATTERN, $tag) !== 1
            ) {
                throw new \InvalidArgumentException(
                    'Server config "htmlPolicy.allowedTags" keys must be HTML tag names.',
                );
            }

            if (is_bool($attributes) || is_string($attributes)) {
                continue;
            }

            if (!is_array($attributes) || !array_is_list($attributes)) {
                throw new \InvalidArgumentException(
                    'Server config "htmlPolicy.allowedTags" values must be boolean, string, or list of strings.',
                );
            }

            foreach ($attributes as $attribute) {
                if (!is_string($attribute)) {
                    throw new \InvalidArgumentException(
                        'Server config "htmlPolicy.allowedTags" attribute lists must contain strings only.',
                    );
                }
            }
        }

        return ConfigExtractor::normalizeAllowedTags($value);
    }

    /** @return array<int, string>|bool */
    private static function serverBooleanOrList(
        mixed $value,
        string $key,
    ): array|bool {
        if (is_bool($value)) {
            return $value;
        }

        if (!is_array($value) || !array_is_list($value)) {
            throw new \InvalidArgumentException(
                sprintf(
                    'Server config "htmlPolicy.%s" must be a boolean or list of strings.',
                    $key,
                ),
            );
        }

        $result = [];

        foreach ($value as $item) {
            if (!is_string($item)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Server config "htmlPolicy.%s" must contain strings only.',
                        $key,
                    ),
                );
            }

            $result[] = $item;
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed>|bool $requested
     * @param array<mixed, mixed>|bool $server
     *
     * @return array<mixed, mixed>|bool
     */
    private static function constrainTags(
        array|bool $requested,
        array|bool $server,
    ): array|bool {
        if ($server === false || $requested === false) {
            return false;
        }

        if ($server === true) {
            return $requested;
        }

        if ($requested === true) {
            return $server;
        }

        // Tag names are compared case-insensitively (as in Texy and in
        // HTML). The spelling the client sent remains in the result.
        $requestedTags = self::tagsByLowercaseName($requested);
        $result = [];

        foreach (self::tagsByLowercaseName($server) as $name => [, $serverAttributes]) {
            if (!isset($requestedTags[$name])) {
                continue;
            }

            [$requestedKey, $requestedAttributes] = $requestedTags[$name];

            $result[$requestedKey] = self::constrainAttributes(
                $requestedAttributes,
                $serverAttributes,
            );
        }

        return $result;
    }

    /**
     * Groups tags by lowercase name. Proceeds as Texy does: a key written
     * exactly in lowercase takes precedence, otherwise the first one wins.
     * Non-string keys are skipped (`ConfigApplier` rejects them later).
     *
     * @param array<mixed, mixed> $tags
     *
     * @return array<string, array{string, mixed}> lowercase name => [original key, value]
     */
    private static function tagsByLowercaseName(array $tags): array
    {
        $result = [];

        foreach ($tags as $key => $value) {
            if (!is_string($key)) {
                continue;
            }

            $name = strtolower($key);

            if (!isset($result[$name]) || $key === $name) {
                $result[$name] = [$key, $value];
            }
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed>|bool $requested
     * @param array<mixed, mixed>|bool $server
     *
     * @return array<mixed, mixed>|bool
     */
    private static function constrainBooleanOrList(
        array|bool $requested,
        array|bool $server,
    ): array|bool {
        if ($server === false || $requested === false) {
            return false;
        }

        if ($server === true) {
            return $requested;
        }

        if ($requested === true) {
            return $server;
        }

        return array_values(
            array_intersect(
                self::stringItems($requested),
                self::stringItems($server),
            ),
        );
    }

    /**
     * Intersection of one tag's attributes (client × server).
     *
     * Texy 4 reads a tag's value as follows (`HtmlPolicy::getAllowedAttrs()`):
     *  - `true` = any attributes,
     *  - a list = only the listed attributes,
     *  - anything else (`false`, `''`, another string) = the tag is allowed,
     *    but without attributes.
     *
     * The result never allows more than the client wanted, nor more than
     * the server permits.
     *
     * @param mixed $requested
     * @param mixed $server
     *
     * @return array<int, string>|bool|string
     */
    private static function constrainAttributes(
        mixed $requested,
        mixed $server,
    ): array|bool|string {
        if ($server === true) {
            return self::attributeValue($requested);
        }

        if ($requested === true) {
            return self::attributeValue($server);
        }

        if (!is_array($requested)) {
            // The client itself wants no attributes; nothing is broadened.
            return self::attributeValue($requested);
        }

        if (!is_array($server)) {
            // The server does not allow attributes.
            return self::attributeValue($server);
        }

        // Attribute names are compared case-insensitively (as in Texy);
        // kept items retain the client's spelling.
        $serverNames = array_map('strtolower', self::stringItems($server));

        return array_values(
            array_filter(
                self::stringItems($requested),
                static fn (string $attribute): bool => in_array(
                    strtolower($attribute),
                    $serverNames,
                    true,
                ),
            ),
        );
    }

    /** @return array<int, string>|bool|string */
    private static function attributeValue(mixed $value): array|bool|string
    {
        if (is_bool($value) || is_string($value)) {
            return $value;
        }

        if (is_array($value)) {
            return self::stringItems($value);
        }

        throw new \InvalidArgumentException(
            'Server config "htmlPolicy.allowedTags" contains an invalid value.',
        );
    }

    /**
     * @param array<mixed, mixed> $values
     *
     * @return array<int, string>
     */
    private static function stringItems(array $values): array
    {
        $result = [];

        foreach ($values as $value) {
            if (is_string($value)) {
                $result[] = $value;
            }
        }

        return $result;
    }

    private static function assertServerConfigValue(
        string $key,
        mixed $value,
    ): void {
        if (in_array($key, ['locale', 'headingIdPrefix'], true)) {
            if (!is_string($value)) {
                throw new \InvalidArgumentException(
                    sprintf('Server config "config.%s" must be a string.', $key),
                );
            }

            if ($key === 'locale') {
                $locales = (new Texy())->config->locales;

                if (!array_key_exists($value, $locales)) {
                    throw new \InvalidArgumentException(
                        sprintf(
                            'Server config "config.locale" must be one of: %s.',
                            implode(
                                ', ',
                                array_map('strval', array_keys($locales)),
                            ),
                        ),
                    );
                }
            }


            return;
        }

        if ($key === 'hyphenationWordLimit') {
            if (
                !is_int($value)
                || $value < TexyConfigRules::MIN_HYPHENATION_WORD_LIMIT
                || $value > TexyConfigRules::MAX_HYPHENATION_WORD_LIMIT
            ) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Server config "config.hyphenationWordLimit" must be an integer between %d and %d.',
                        TexyConfigRules::MIN_HYPHENATION_WORD_LIMIT,
                        TexyConfigRules::MAX_HYPHENATION_WORD_LIMIT,
                    ),
                );
            }

            return;
        }

        if ($key === 'headingTop') {
            if (!is_int($value) || $value < 1 || $value > 6) {
                throw new \InvalidArgumentException(
                    'Server config "config.headingTop" must be an integer between 1 and 6.',
                );
            }

            return;
        }

        // The remaining keys (typography, hyphenation, headingIds,
        // mergeLines) are boolean — just as strictly as for the client in
        // apply(). A number 0/1 would otherwise silently pass and apply()
        // would reject the enforced value as a client error.
        if (!is_bool($value)) {
            throw new \InvalidArgumentException(
                sprintf(
                    'Server config "config.%s" must be a boolean.',
                    $key,
                ),
            );
        }
    }

    /**
     * A value in a place where an object/map is expected. A JSON object
     * keeps its identity from decoding (stdClass) so that it is not
     * confused with a list even with numeric keys; here it is converted to
     * an array. An empty array `[]` is an empty map; a non-empty list or
     * any other type is not a map (null).
     *
     * @return array<mixed, mixed>|null
     */
    private static function mapToArray(mixed $value): ?array
    {
        if ($value instanceof \stdClass) {
            return get_object_vars($value);
        }

        if (is_array($value) && ($value === [] || !array_is_list($value))) {
            return $value;
        }

        return null;
    }
}
