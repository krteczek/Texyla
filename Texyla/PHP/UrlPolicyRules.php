<?php

declare(strict_types=1);

namespace Texyla;

/**
 * URL scheme policy rules: parsing a client pattern into a set of schemes
 * and building the pattern the endpoint actually runs.
 *
 * The client pattern is never executed. It is only parsed, and only in
 * the shape `~scheme:|scheme:~A` (including the shorthand `https?:`,
 * which expands to http + https). Anything else — groups, quantifiers,
 * backreferences, a missing anchor — is invalid, so a client-supplied
 * pattern cannot cause catastrophic backtracking (ReDoS) on a public
 * endpoint. The schemes must come from the shared registry
 * `Texyla/config/url-schemes.json`, the single source of truth for PHP
 * and JS; a scheme outside the registry (e.g. `javascript:`) never
 * passes, whatever the server cap says.
 *
 * `null` and the empty pattern mean "no scheme allowed" in the
 * transfer contract — the opposite of Texy, where a null pattern means
 * "no restriction". Scheme-less (relative) URLs always pass, as in Texy.
 *
 * Internal class.
 *
 * @internal
 */
final class UrlPolicyRules
{
    /**
     * Pattern matching nothing: the applied form of "no scheme allowed".
     * Relative URLs still pass because Texy checks for a scheme first.
     */
    public const NO_SCHEME_PATTERN = '~(?!)~A';

    /**
     * Shipped default cap (Texy's own default schemes), used when the
     * server cap has no `urlPolicy` section. The shipped
     * texyla-security.json carries the same lists.
     *
     * @var list<string>
     */
    public const DEFAULT_LINK_SCHEMES = ['http', 'https', 'ftp', 'mailto'];

    /** @var list<string> */
    public const DEFAULT_IMAGE_SCHEMES = ['http', 'https'];

    /**
     * Parses a client pattern into the set of schemes it names.
     *
     * @param 'link'|'image' $kind
     *
     * @return list<string>|null schemes in registry order, or null when
     *         the pattern has an invalid shape or names a scheme outside
     *         the registry
     */
    public static function parsePattern(?string $pattern, string $kind): ?array
    {
        if ($pattern === null || $pattern === '' || $pattern === self::NO_SCHEME_PATTERN) {
            return [];
        }

        if (
            !str_starts_with($pattern, '~')
            || !str_ends_with($pattern, '~A')
            || strlen($pattern) < 5
        ) {
            return null;
        }

        $body = substr($pattern, 1, -2);
        $registry = ConfigLoader::loadUrlSchemes()[$kind];
        $schemes = [];

        foreach (explode('|', $body) as $alternative) {
            foreach (self::parseAlternative($alternative) ?? [null] as $scheme) {
                if ($scheme === null || !in_array($scheme, $registry, true)) {
                    return null;
                }

                $schemes[$scheme] = true;
            }
        }

        return array_values(
            array_filter(
                $registry,
                static fn (string $scheme): bool => isset($schemes[$scheme]),
            ),
        );
    }

    /**
     * One alternative: `scheme:` or the shorthand `scheme?:`, where the
     * `?` makes the last letter optional (`https?:` = http + https).
     *
     * @return list<string>|null
     */
    private static function parseAlternative(string $alternative): ?array
    {
        if (preg_match('/^([a-z][a-z0-9+.\-]*)([a-z])\?:$/', $alternative, $matches) === 1) {
            return [$matches[1], $matches[1] . $matches[2]];
        }

        if (preg_match('/^[a-z][a-z0-9+.\-]*:$/', $alternative) === 1) {
            return [substr($alternative, 0, -1)];
        }

        return null;
    }

    /**
     * Builds the pattern Texy runs, deterministically, from a set of
     * schemes. An empty set builds the never-matching pattern.
     *
     * @param 'link'|'image' $kind
     * @param list<string> $schemes
     */
    public static function buildPattern(array $schemes, string $kind): string
    {
        $registry = ConfigLoader::loadUrlSchemes()[$kind];
        $ordered = array_values(
            array_filter(
                $registry,
                static fn (string $scheme): bool => in_array($scheme, $schemes, true),
            ),
        );

        if ($ordered === []) {
            return self::NO_SCHEME_PATTERN;
        }

        return '~' . implode(':|', $ordered) . ':~A';
    }
}
