import validSyntaxKeys from '../config/valid-syntax-keys.json';

let cached: string[] | null = null;

/**
 * Načte registr platných syntaxí Texy 4.
 *
 * Zdroj: Texyla/config/valid-syntax-keys.json — jediný zdroj pravdy
 * pro PHP i TS. Obsahuje všechny nativní syntaxe Texy 4.
 *
 * @throws Error při neplatné struktuře JSON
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

/** Pro testy — reset cache. */
export function resetValidSyntaxKeysCache(): void {
  cached = null;
}