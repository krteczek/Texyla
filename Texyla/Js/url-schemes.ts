import urlSchemes from '../config/url-schemes.json';

export type UrlSchemeKind = 'link' | 'image';

let cached: Record<UrlSchemeKind, string[]> | null = null;

/**
 * Loads the registry of URL schemes a client pattern may name.
 *
 * Source: Texyla/config/url-schemes.json — the single source of truth
 * for both PHP and TS, and the absolute ceiling: a scheme outside the
 * registry never passes, whatever the server cap or the client says.
 *
 * @throws Error on an invalid JSON structure
 */
export function getUrlSchemes(): Record<UrlSchemeKind, string[]> {
  if (cached !== null) {
    return cached;
  }

  if (
    typeof urlSchemes !== 'object' ||
    urlSchemes === null ||
    Array.isArray(urlSchemes)
  ) {
    throw new Error('Texyla: url-schemes.json musí být objekt.');
  }

  const result = {} as Record<UrlSchemeKind, string[]>;

  for (const kind of ['link', 'image'] as const) {
    const schemes: unknown = (urlSchemes as Record<string, unknown>)[kind];

    if (!Array.isArray(schemes)) {
      throw new Error(
        `Texyla: url-schemes.json.${kind} musí být seznam řetězců.`,
      );
    }

    const list: string[] = [];

    for (let i = 0; i < schemes.length; i++) {
      const scheme: unknown = schemes[i];

      if (typeof scheme !== 'string' || scheme.length === 0) {
        throw new Error(
          `Texyla: url-schemes.json.${kind}[${i}] musí být řetězec.`,
        );
      }

      list.push(scheme);
    }

    result[kind] = list;
  }

  cached = result;
  return result;
}

/**
 * Parses a client pattern into the set of schemes it names, mirroring
 * PHP UrlPolicyRules::parsePattern(). Only the shape
 * `~scheme:|scheme:~A` is accepted (including the shorthand `https?:`,
 * which expands to http + https); the pattern is never executed, on
 * either side. `null` and the empty pattern mean "no scheme allowed"
 * in the contract — the opposite of Texy, where null means no
 * restriction.
 *
 * @returns schemes in registry order, or null for an invalid shape or
 *          a scheme outside the registry
 */
export function parseUrlPatternSchemes(
  pattern: string | null,
  kind: UrlSchemeKind,
): string[] | null {
  if (pattern === null || pattern === '' || pattern === '~(?!)~A') {
    return [];
  }

  if (
    !pattern.startsWith('~') ||
    !pattern.endsWith('~A') ||
    pattern.length < 5
  ) {
    return null;
  }

  const body = pattern.slice(1, -2);
  const registry = getUrlSchemes()[kind];
  const schemes = new Set<string>();

  for (const alternative of body.split('|')) {
    const parsed = parseAlternative(alternative);

    if (parsed === null) {
      return null;
    }

    for (const scheme of parsed) {
      if (!registry.includes(scheme)) {
        return null;
      }

      schemes.add(scheme);
    }
  }

  return registry.filter((scheme) => schemes.has(scheme));
}

/**
 * One alternative: `scheme:` or the shorthand `scheme?:`, where the `?`
 * makes the last letter optional (`https?:` = http + https).
 */
function parseAlternative(alternative: string): string[] | null {
  const shorthand = /^([a-z][a-z0-9+.-]*)([a-z])\?:$/.exec(alternative);

  if (shorthand !== null) {
    const base = shorthand[1] as string;
    return [base, base + (shorthand[2] as string)];
  }

  if (/^[a-z][a-z0-9+.-]*:$/.test(alternative)) {
    return [alternative.slice(0, -1)];
  }

  return null;
}

/** For tests — cache reset. */
export function resetUrlSchemesCache(): void {
  cached = null;
}
