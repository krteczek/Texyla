import urlSchemes from '../config/url-schemes.json';

export type UrlSchemeKind = 'link' | 'image';

let cached: Record<UrlSchemeKind, string[]> | null = null;

/**
 * Loads the registry of URL schemes a client scheme list may name.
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
 * Validates a client scheme list against the registry, mirroring PHP
 * UrlPolicyRules::validateSchemeList(). The contract carries scheme
 * lists, never a pattern; an empty list means "no scheme allowed"
 * (relative URLs still pass).
 *
 * @returns schemes deduplicated in registry order, or null when the
 *          value is not a list of strings naming only registry schemes
 */
export function validateUrlSchemeList(
  value: unknown,
  kind: UrlSchemeKind,
): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const registry = getUrlSchemes()[kind];
  const schemes = new Set<string>();

  for (const scheme of value) {
    if (typeof scheme !== 'string' || !registry.includes(scheme)) {
      return null;
    }

    schemes.add(scheme);
  }

  return registry.filter((scheme) => schemes.has(scheme));
}

/** For tests — cache reset. */
export function resetUrlSchemesCache(): void {
  cached = null;
}
