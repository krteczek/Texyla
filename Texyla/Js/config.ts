
import type {
  TexylaConfigPayload,
  TexylaHtmlPolicy,
  TexylaTexyConfig,
  TexylaWarning,
} from './types.js';
import { getValidSyntaxKeys } from './syntax-registry.js';

/**
 * Načte a zvaliduje konfiguraci z atributu data-texyla-config.
 *
 * Chybějící atribut, neplatný JSON nebo neplatná struktura → throw.
 * Neplatná data se nikdy tiše nenahrazují výchozí konfigurací.
 */
export function readConfigFromTextarea(
  textarea: HTMLTextAreaElement,
): TexylaConfigPayload {
  const raw = textarea.getAttribute('data-texyla-config');

  if (raw === null) {
    throw new Error('Texyla: chybí atribut data-texyla-config.');
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Texyla: neplatný JSON v data-texyla-config: ${message}`,
    );
  }

  if (!isObject(parsed)) {
    throw new Error('Texyla: kořen data-texyla-config musí být objekt.');
  }

  assertRequiredKeys(
    parsed,
    ['allowedSyntax', 'warnings', 'config', 'htmlPolicy'],
    'data-texyla-config',
  );

  const allowedSyntax = parseAllowedSyntax(parsed.allowedSyntax);
  const warnings = parseWarnings(parsed.warnings);
  const config = parseConfig(parsed.config);
  const htmlPolicy = parseHtmlPolicy(parsed.htmlPolicy);
  const toolbar = parseToolbar(textarea);

  return {
    allowedSyntax,
    warnings,
    config,
    htmlPolicy,
    ...(toolbar === undefined ? {} : { toolbar }),
  };
}

/**
 * Načte volitelnou mapu toolbaru z atributu data-texyla-toolbar.
 *
 * Obsah se podrobně validuje až v button-registry, aby případná chyba
 * byla hlášena jednotně. Tady se kontroluje jen to, že jde o platný JSON.
 */
function parseToolbar(textarea: HTMLTextAreaElement): unknown {
  const raw = textarea.getAttribute('data-texyla-toolbar');

  if (raw === null) {
    return undefined;
  }

  try {
    return JSON.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Texyla: neplatný JSON v data-texyla-toolbar: ${message}`,
    );
  }
}

/**
 * Ověří seznam povolených syntaxí proti společnému registru.
 *
 * Registr valid-syntax-keys.json je jediným zdrojem známých
 * identifikátorů syntaxí pro PHP i TypeScript.
 */
function parseAllowedSyntax(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: allowedSyntax musí být pole řetězců.');
  }

  const validKeys = new Set(getValidSyntaxKeys());
  const seen = new Set<string>();
  const result: string[] = [];

  for (let i = 0; i < value.length; i++) {
    const item: unknown = value[i];

    if (typeof item !== 'string' || item.length === 0) {
      throw new Error(
        `Texyla: allowedSyntax[${i}] musí být neprázdný řetězec.`,
      );
    }

    if (!validKeys.has(item)) {
      throw new Error(
        `Texyla: allowedSyntax[${i}] obsahuje neznámou syntaxi "${item}".`,
      );
    }

    if (seen.has(item)) {
      throw new Error(
        `Texyla: allowedSyntax obsahuje duplicitní syntaxi "${item}".`,
      );
    }

    seen.add(item);
    result.push(item);
  }

  return result;
}

/**
 * Zpracuje varování předaná z PHP.
 *
 * PHP vždy vrací pole warnings, i když je prázdné.
 */
function parseWarnings(value: unknown): TexylaWarning[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: warnings musí být pole objektů.');
  }

  const result: TexylaWarning[] = [];

  for (let i = 0; i < value.length; i++) {
    const item: unknown = value[i];

    if (!isObject(item)) {
      throw new Error(`Texyla: warnings[${i}] musí být objekt.`);
    }

    assertRequiredKeys(
      item,
      ['code', 'message', 'syntax'],
      `warnings[${i}]`,
    );

    if (item.code !== 'unknown-syntax') {
      throw new Error(
        `Texyla: warnings[${i}].code má neplatnou hodnotu.`,
      );
    }

    if (typeof item.message !== 'string' || item.message.length === 0) {
      throw new Error(
        `Texyla: warnings[${i}].message musí být neprázdný řetězec.`,
      );
    }

    if (typeof item.syntax !== 'string' || item.syntax.length === 0) {
      throw new Error(
        `Texyla: warnings[${i}].syntax musí být neprázdný řetězec.`,
      );
    }

    result.push({
      code: item.code,
      message: item.message,
      syntax: item.syntax,
    });
  }

  return result;
}

/**
 * Zvaliduje nastavení Texy předaná v bloku config.
 */
function parseConfig(value: unknown): TexylaTexyConfig {
  if (!isObject(value)) {
    throw new Error('Texyla: config musí být objekt.');
  }

  assertRequiredKeys(
    value,
    [
      'locale',
      'typography',
      'hyphenation',
      'hyphenationWordLimit',
      'headingTop',
      'headingIds',
      'headingIdPrefix',
      'mergeLines',
    ],
    'config',
  );

  if (typeof value.locale !== 'string') {
    throw new Error('Texyla: config.locale musí být řetězec.');
  }

  if (typeof value.typography !== 'boolean') {
    throw new Error('Texyla: config.typography musí být boolean.');
  }

  if (typeof value.hyphenation !== 'boolean') {
    throw new Error('Texyla: config.hyphenation musí být boolean.');
  }

  if (!isSafeInteger(value.hyphenationWordLimit)) {
    throw new Error(
      'Texyla: config.hyphenationWordLimit musí být bezpečné celé číslo.',
    );
  }

  if (!isSafeInteger(value.headingTop)) {
    throw new Error(
      'Texyla: config.headingTop musí být bezpečné celé číslo.',
    );
  }

  if (typeof value.headingIds !== 'boolean') {
    throw new Error('Texyla: config.headingIds musí být boolean.');
  }

  if (typeof value.headingIdPrefix !== 'string') {
    throw new Error('Texyla: config.headingIdPrefix musí být řetězec.');
  }

  if (typeof value.mergeLines !== 'boolean') {
    throw new Error('Texyla: config.mergeLines musí být boolean.');
  }

  return {
    locale: value.locale,
    typography: value.typography,
    hyphenation: value.hyphenation,
    hyphenationWordLimit: value.hyphenationWordLimit,
    headingTop: value.headingTop,
    headingIds: value.headingIds,
    headingIdPrefix: value.headingIdPrefix,
    mergeLines: value.mergeLines,
  };
}

/**
 * Zvaliduje HTML policy včetně všech vnořených hodnot.
 */
function parseHtmlPolicy(value: unknown): TexylaHtmlPolicy {
  if (!isObject(value)) {
    throw new Error('Texyla: htmlPolicy musí být objekt.');
  }

  assertRequiredKeys(
    value,
    ['allowedTags', 'allowedClasses', 'allowedStyles'],
    'htmlPolicy',
  );

  const allowedTags = parseAllowedTags(value.allowedTags);
  const allowedClasses = parseStringList(
    value.allowedClasses,
    'htmlPolicy.allowedClasses',
  );
  const allowedStyles = parseStringList(
    value.allowedStyles,
    'htmlPolicy.allowedStyles',
  );

  return {
    allowedTags,
    allowedClasses,
    allowedStyles,
  };
}

/**
 * allowedTags:
 * - boolean
 * - objekt, jehož hodnoty jsou boolean, string nebo pole stringů
 *
 * PHP může prázdné pole allowedTags serializovat jako JSON [].
 * V tomto konkrétním poli představuje prázdné pole prázdnou mapu značek.
 * Neprázdná pole jsou nadále odmítnuta.
 */
function parseAllowedTags(
  value: unknown,
): TexylaHtmlPolicy['allowedTags'] {
  if (typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value) && value.length === 0) {
    return {};
  }

  if (!isObject(value)) {
    throw new Error(
      'Texyla: htmlPolicy.allowedTags musí být boolean nebo objekt.',
    );
  }

  const result: Record<string, boolean | string | string[]> = {};

  for (const [tag, attributes] of Object.entries(value)) {
    if (tag.length === 0) {
      throw new Error(
        'Texyla: htmlPolicy.allowedTags obsahuje prázdný název značky.',
      );
    }

    if (
      typeof attributes === 'boolean' ||
      typeof attributes === 'string'
    ) {
      result[tag] = attributes;
      continue;
    }

    if (Array.isArray(attributes)) {
      result[tag] = parseStringList(
        attributes,
        `htmlPolicy.allowedTags.${tag}`,
      );
      continue;
    }

    throw new Error(
      `Texyla: htmlPolicy.allowedTags.${tag} musí být boolean, řetězec nebo pole řetězců.`,
    );
  }

  return result;
}

/**
 * Zvaliduje pole řetězců nebo boolean.
 */
function parseStringList(
  value: unknown,
  path: string,
): boolean | string[] {
  if (typeof value === 'boolean') {
    return value;
  }

  if (!Array.isArray(value)) {
    throw new Error(`${path} musí být boolean nebo pole řetězců.`);
  }

  const result: string[] = [];

  for (let i = 0; i < value.length; i++) {
    if (typeof value[i] !== 'string') {
      throw new Error(`${path}[${i}] musí být řetězec.`);
    }

    result.push(value[i]);
  }

  return result;
}

/**
 * Ověří, že objekt obsahuje všechny povinné vlastnosti.
 *
 * Vlastnosti navíc se ignorují: PHP část může konfiguraci v budoucnu
 * rozšířit a starší JavaScript kvůli tomu nesmí přestat fungovat.
 * Chybějící povinná vlastnost naopak znamená rozbitý kontrakt.
 */
function assertRequiredKeys(
  value: Record<string, unknown>,
  expected: readonly string[],
  path: string,
): void {
  for (const key of expected) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      throw new Error(`${path}: chybí povinná vlastnost "${key}".`);
    }
  }
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
