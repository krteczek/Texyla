import validSyntaxKeys from '../config/valid-syntax-keys.json';

let cached: string[] | null = null;

/**
 * Loads the registry of valid Texy 4 syntaxes.
 *
 * Source: Texyla/config/valid-syntax-keys.json — the single source of truth
 * for both PHP and TS. It contains all native Texy 4 syntaxes.
 *
 * @throws Error on an invalid JSON structure
 */
export function getValidSyntaxKeys(): string[] {
  if (cached !== null) {
    return cached;
  }

  if (!Array.isArray(validSyntaxKeys)) {
    throw new Error('Texyla: valid-syntax-keys.json musí být pole.');
  }

  const result: string[] = [];
  for (let i = 0; i < validSyntaxKeys.length; i++) {
    const key = validSyntaxKeys[i];
    if (typeof key !== 'string') {
      throw new Error(`Texyla: valid-syntax-keys.json[${i}] musí být řetězec.`);
    }
    result.push(key);
  }

  cached = result;
  return result;
}

/** For tests — cache reset. */
export function resetValidSyntaxKeysCache(): void {
  cached = null;
}