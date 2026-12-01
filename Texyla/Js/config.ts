import type {
  TexylaConfigPayload,
  TexylaHtmlPolicy,
  TexylaTexyConfig,
  TexylaWarning,
} from './types.js';

/**
 * Načte a zvaliduje konfiguraci z atributu data-texyla-config.
 *
 * Chybějící atribut, neplatný JSON, neplatná struktura → throw.
 * Neplatná data se NIKDY tiše nenahrazují prázdnou konfigurací.
 */
export function readConfigFromTextarea(textarea: HTMLTextAreaElement): TexylaConfigPayload {
  const raw = textarea.getAttribute('data-texyla-config');
  if (raw === null) {
    throw new Error('Texyla: chybí atribut data-texyla-config.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Texyla: neplatný JSON v data-texyla-config: ${msg}`);
  }

  if (!isObject(parsed)) {
    throw new Error('Texyla: kořen data-texyla-config musí být objekt.');
  }

  const allowedSyntax = parseAllowedSyntax(parsed.allowedSyntax);
  const warnings = parseWarnings(parsed.warnings);
  const config = parseConfig(parsed.config);
  const htmlPolicy = parseHtmlPolicy(parsed.htmlPolicy);

  return { allowedSyntax, warnings, config, htmlPolicy };
}

function parseAllowedSyntax(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: allowedSyntax musí být pole řetězců.');
  }
  const result: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (typeof item !== 'string') {
      throw new Error(`Texyla: allowedSyntax[${i}] musí být řetězec.`);
    }
    result.push(item);
  }
  return result;
}

function parseWarnings(value: unknown): TexylaWarning[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error('Texyla: warnings musí být pole objektů.');
  }
  const result: TexylaWarning[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isObject(item)) {
      throw new Error(`Texyla: warnings[${i}] musí být objekt.`);
    }
    const code = item.code;
    const message = item.message;
    const syntax = item.syntax;
    if (code !== 'unknown-syntax' && code !== 'unknown-texy-syntax') {
      throw new Error(`Texyla: warnings[${i}].code má neplatnou hodnotu.`);
    }
    if (typeof message !== 'string') {
      throw new Error(`Texyla: warnings[${i}].message musí být řetězec.`);
    }
    if (typeof syntax !== 'string') {
      throw new Error(`Texyla: warnings[${i}].syntax musí být řetězec.`);
    }
    result.push({ code, message, syntax });
  }
  return result;
}

function parseConfig(value: unknown): TexylaTexyConfig {
  if (!isObject(value)) {
    throw new Error('Texyla: config musí být objekt.');
  }

  const locale = value.locale;
  if (typeof locale !== 'string') {
    throw new Error('Texyla: config.locale musí být řetězec.');
  }

  const typography = value.typography;
  if (typeof typography !== 'boolean') {
    throw new Error('Texyla: config.typography musí být boolean.');
  }

  const hyphenation = value.hyphenation;
  if (typeof hyphenation !== 'boolean') {
    throw new Error('Texyla: config.hyphenation musí být boolean.');
  }

  const hyphenationWordLimit = value.hyphenationWordLimit;
  if (typeof hyphenationWordLimit !== 'number' || !Number.isInteger(hyphenationWordLimit)) {
    throw new Error('Texyla: config.hyphenationWordLimit musí být celé číslo.');
  }

  const headingTop = value.headingTop;
  if (typeof headingTop !== 'number' || !Number.isInteger(headingTop)) {
    throw new Error('Texyla: config.headingTop musí být celé číslo.');
  }

  const headingIds = value.headingIds;
  if (typeof headingIds !== 'boolean') {
    throw new Error('Texyla: config.headingIds musí být boolean.');
  }

  const headingIdPrefix = value.headingIdPrefix;
  if (typeof headingIdPrefix !== 'string') {
    throw new Error('Texyla: config.headingIdPrefix musí být řetězec.');
  }

  const mergeLines = value.mergeLines;
  if (typeof mergeLines !== 'boolean') {
    throw new Error('Texyla: config.mergeLines musí být boolean.');
  }

  return {
    locale,
    typography,
    hyphenation,
    hyphenationWordLimit,
    headingTop,
    headingIds,
    headingIdPrefix,
    mergeLines,
  };
}

function parseHtmlPolicy(value: unknown): TexylaHtmlPolicy {
  if (!isObject(value)) {
    throw new Error('Texyla: htmlPolicy musí být objekt.');
  }

  const allowedTags = value.allowedTags;
  if (
    typeof allowedTags !== 'boolean' &&
    !isObject(allowedTags)
  ) {
    throw new Error('Texyla: htmlPolicy.allowedTags musí být boolean nebo objekt.');
  }

  const allowedClasses = value.allowedClasses;
  if (
    typeof allowedClasses !== 'boolean' &&
    !Array.isArray(allowedClasses)
  ) {
    throw new Error('Texyla: htmlPolicy.allowedClasses musí být boolean nebo pole.');
  }
  if (Array.isArray(allowedClasses)) {
    for (let i = 0; i < allowedClasses.length; i++) {
      if (typeof allowedClasses[i] !== 'string') {
        throw new Error(`Texyla: htmlPolicy.allowedClasses[${i}] musí být řetězec.`);
      }
    }
  }

  const allowedStyles = value.allowedStyles;
  if (
    typeof allowedStyles !== 'boolean' &&
    !Array.isArray(allowedStyles)
  ) {
    throw new Error('Texyla: htmlPolicy.allowedStyles musí být boolean nebo pole.');
  }
  if (Array.isArray(allowedStyles)) {
    for (let i = 0; i < allowedStyles.length; i++) {
      if (typeof allowedStyles[i] !== 'string') {
        throw new Error(`Texyla: htmlPolicy.allowedStyles[${i}] musí být řetězec.`);
      }
    }
  }

  return {
    allowedTags: allowedTags as TexylaHtmlPolicy['allowedTags'],
    allowedClasses: allowedClasses as TexylaHtmlPolicy['allowedClasses'],
    allowedStyles: allowedStyles as TexylaHtmlPolicy['allowedStyles'],
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}