
import type {
  TexylaConfigPayload,
  TexylaHtmlOutput,
  TexylaHtmlPolicy,
  TexylaLocaleDefinition,
  TexylaTexyConfig,
  TexylaUrlPolicy,
  TexylaWarning,
} from './types.js';
import { getValidSyntaxKeys } from './syntax-registry.js';
import { validateUrlSchemeList } from './url-schemes.js';

/**
 * Length limits (in bytes) mirroring PHP TexyConfigRules, so a
 * configuration the editor accepts is not refused by the endpoint
 * only at preview time. PHP counts bytes (strlen), so JS must count
 * UTF-8 bytes too, not UTF-16 code units (`.length`).
 */
const MAX_HEADING_ID_PREFIX_BYTES = 128;
const MAX_BASE_URL_BYTES = 512;
const MAX_CLASS_BYTES = 128;
const MAX_QUOTE_BYTES = 64;
const MAX_ONE_LETTER_WORDS_BYTES = 256;
const MAX_LOCALE_NAME_BYTES = 64;
const MAX_LOCALES = 64;
const MAX_TAG_NAME_BYTES = 64;

const utf8Encoder = new TextEncoder();

function assertMaxBytes(value: string, path: string, maxBytes: number): void {
  if (utf8Encoder.encode(value).length > maxBytes) {
    throw new Error(
      `Texyla: ${path} smí mít nejvýše ${maxBytes} bajtů.`,
    );
  }
}

/**
 * Loads and validates the configuration from the data-texyla-config attribute.
 *
 * Missing attribute, invalid JSON or invalid structure → throw.
 * Invalid data is never silently replaced with a default configuration.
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
    [
      'allowedSyntax',
      'warnings',
      'config',
      'htmlPolicy',
      'urlPolicy',
      'htmlOutput',
    ],
    'data-texyla-config',
  );

  const allowedSyntax = parseAllowedSyntax(parsed.allowedSyntax);
  const warnings = parseWarnings(parsed.warnings);
  const config = parseConfig(parsed.config);
  const htmlPolicy = parseHtmlPolicy(parsed.htmlPolicy);
  const urlPolicy = parseUrlPolicy(parsed.urlPolicy);
  const htmlOutput = parseHtmlOutput(parsed.htmlOutput);
  const toolbar = parseToolbar(textarea);

  return {
    allowedSyntax,
    warnings,
    config,
    htmlPolicy,
    urlPolicy,
    htmlOutput,
    ...(toolbar === undefined ? {} : { toolbar }),
  };
}

/**
 * Loads the optional toolbar map from the data-texyla-toolbar attribute.
 *
 * The content is validated in detail only in button-registry, so that any error
 * is reported uniformly. Here we only check that it is valid JSON.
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
 * Checks the list of allowed syntaxes against the shared registry.
 *
 * The valid-syntax-keys.json registry is the single source of known
 * syntax identifiers for both PHP and TypeScript.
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
 * Processes the warnings passed from PHP.
 *
 * PHP always returns a warnings array, even when it is empty.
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

    if (
      item.code !== 'unknown-syntax' &&
      item.code !== 'unsupported-url-policy'
    ) {
      throw new Error(
        `Texyla: warnings[${i}].code má neplatnou hodnotu.`,
      );
    }

    if (typeof item.message !== 'string' || item.message.length === 0) {
      throw new Error(
        `Texyla: warnings[${i}].message musí být neprázdný řetězec.`,
      );
    }

    if (item.code === 'unknown-syntax') {
      assertRequiredKeys(
        item,
        ['code', 'message', 'syntax'],
        `warnings[${i}]`,
      );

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
    } else {
      assertRequiredKeys(
        item,
        ['code', 'message', 'option', 'params'],
        `warnings[${i}]`,
      );

      if (
        item.option !== 'linkSchemes' &&
        item.option !== 'imageSchemes'
      ) {
        throw new Error(
          `Texyla: warnings[${i}].option má neplatnou hodnotu.`,
        );
      }

      result.push({
        code: item.code,
        message: item.message,
        option: item.option,
        params: { option: item.option },
      });
    }
  }

  return result;
}

/**
 * Validates the Texy settings passed in the config block.
 */
function parseConfig(value: unknown): TexylaTexyConfig {
  if (!isObject(value)) {
    throw new Error('Texyla: config musí být objekt.');
  }

  assertRequiredKeys(
    value,
    [
      'typography',
      'locale',
      'locales',
      'hyphenation',
      'hyphenationWordLimit',
      'headingTop',
      'headingIds',
      'headingIdPrefix',
      'headingBalancing',
      'headingMoreMeansHigher',
      'mergeLines',
    ],
    'config',
  );

  const typography = parseBoolean(value.typography, 'config.typography');
  const locale = parseString(value.locale, 'config.locale');
  const locales = parseLocales(value.locales);
  const hyphenation = parseBoolean(value.hyphenation, 'config.hyphenation');
  // The upper bound is the PCRE2 quantifier limit from which Texy builds
  // the word-splitting pattern; a larger value would fail when rendering.
  const hyphenationWordLimit = parseIntegerInRange(
    value.hyphenationWordLimit,
    'config.hyphenationWordLimit',
    0,
    65535,
  );
  const headingTop = parseInteger(value.headingTop, 'config.headingTop');

  // The same structural rules as PHP (Texy Config::validate()).
  if (headingTop < 1 || headingTop > 6) {
    throw new Error(
      'Texyla: config.headingTop musí být celé číslo od 1 do 6.',
    );
  }

  if (!Object.prototype.hasOwnProperty.call(locales, locale)) {
    throw new Error(
      'Texyla: config.locale musí být klíčem mapy config.locales.',
    );
  }
  const headingIds = parseBoolean(value.headingIds, 'config.headingIds');
  const headingIdPrefix = parseString(
    value.headingIdPrefix,
    'config.headingIdPrefix',
  );
  assertMaxBytes(
    headingIdPrefix,
    'config.headingIdPrefix',
    MAX_HEADING_ID_PREFIX_BYTES,
  );

  if (
    value.headingBalancing !== 'dynamic' &&
    value.headingBalancing !== 'fixed'
  ) {
    throw new Error(
      'Texyla: config.headingBalancing musí být "dynamic" nebo "fixed".',
    );
  }

  const headingMoreMeansHigher = parseBoolean(
    value.headingMoreMeansHigher,
    'config.headingMoreMeansHigher',
  );
  const mergeLines = parseBoolean(value.mergeLines, 'config.mergeLines');

  return {
    typography,
    locale,
    locales,
    hyphenation,
    hyphenationWordLimit,
    headingTop,
    headingIds,
    headingIdPrefix,
    headingBalancing: value.headingBalancing,
    headingMoreMeansHigher,
    mergeLines,
  };
}

/**
 * Validates the locales map: locale → {quotes: 4 strings, oneLetterWords?}.
 * An empty array represents an empty map (PHP serialization).
 */
function parseLocales(
  value: unknown,
): Record<string, TexylaLocaleDefinition> {
  const map = parseMapObject(value, 'config.locales');
  const entries = Object.entries(map);

  if (entries.length > MAX_LOCALES) {
    throw new Error(
      `Texyla: config.locales smí mít nejvýše ${MAX_LOCALES} položek.`,
    );
  }

  const result: Record<string, TexylaLocaleDefinition> = {};

  for (const [locale, definition] of entries) {
    assertMaxBytes(locale, 'config.locales', MAX_LOCALE_NAME_BYTES);

    if (locale.length === 0 || !isObject(definition)) {
      throw new Error(
        'Texyla: config.locales musí mapovat názvy locale na objekty.',
      );
    }

    assertRequiredKeys(definition, ['quotes'], `config.locales.${locale}`);

    const quotes = definition.quotes;

    if (
      !Array.isArray(quotes) ||
      quotes.length !== 4 ||
      quotes.some((quote) => typeof quote !== 'string')
    ) {
      throw new Error(
        `Texyla: config.locales.${locale}.quotes musí být seznam čtyř řetězců.`,
      );
    }

    for (const quote of quotes as string[]) {
      assertMaxBytes(
        quote,
        `config.locales.${locale}.quotes`,
        MAX_QUOTE_BYTES,
      );
    }

    const entry: TexylaLocaleDefinition = {
      quotes: quotes as [string, string, string, string],
    };

    if (definition.oneLetterWords !== undefined) {
      entry.oneLetterWords = parseString(
        definition.oneLetterWords,
        `config.locales.${locale}.oneLetterWords`,
      );
      assertMaxBytes(
        entry.oneLetterWords,
        `config.locales.${locale}.oneLetterWords`,
        MAX_ONE_LETTER_WORDS_BYTES,
      );
    }

    result[locale] = entry;
  }

  return result;
}

/**
 * Validates the urlPolicy block: scheme lists naming only schemes from
 * the shared url-schemes registry, mirroring the PHP validation. The
 * server cap is enforced by PHP only; JS does not know it. An empty
 * list means "no scheme allowed".
 */
function parseUrlPolicy(value: unknown): TexylaUrlPolicy {
  if (!isObject(value)) {
    throw new Error('Texyla: urlPolicy musí být objekt.');
  }

  assertRequiredKeys(value, ['linkSchemes', 'imageSchemes'], 'urlPolicy');

  return {
    linkSchemes: parseUrlSchemeList(
      value.linkSchemes,
      'urlPolicy.linkSchemes',
      'link',
    ),
    imageSchemes: parseUrlSchemeList(
      value.imageSchemes,
      'urlPolicy.imageSchemes',
      'image',
    ),
  };
}

function parseUrlSchemeList(
  value: unknown,
  path: string,
  kind: 'link' | 'image',
): string[] {
  const schemes = validateUrlSchemeList(value, kind);

  if (schemes === null) {
    throw new Error(
      `Texyla: ${path} musí být seznam schémat z registru url-schemes.`,
    );
  }

  return schemes;
}

const TAG_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9-]*$/;

/**
 * Validates the htmlOutput block, including the shape of tag names.
 */
function parseHtmlOutput(value: unknown): TexylaHtmlOutput {
  if (!isObject(value)) {
    throw new Error('Texyla: htmlOutput musí být objekt.');
  }

  assertRequiredKeys(
    value,
    [
      'indent',
      'preserveSpaces',
      'baseIndent',
      'lineWrap',
      'textAlignClasses',
      'verticalAlignClasses',
      'floatClasses',
      'obfuscateEmail',
      'imageParagraphTag',
      'shortenUrls',
      'emoticonClass',
      'figureTag',
      'figureClass',
      'horizontalRuleClasses',
      'passHtmlComments',
      'imageBaseUrl',
      'linkNoFollow',
      'linkBaseUrl',
      'phraseTags',
    ],
    'htmlOutput',
  );

  return {
    indent: parseBoolean(value.indent, 'htmlOutput.indent'),
    preserveSpaces: parseTagList(
      value.preserveSpaces,
      'htmlOutput.preserveSpaces',
    ),
    // The upper bound is Texyla's own safeguard inspired by Texy's MaxIndent
    // (it is not Texy's upper bound): it protects the endpoint from allocating
    // a huge string of tabs from a client-supplied value.
    baseIndent: parseIntegerInRange(value.baseIndent, 'htmlOutput.baseIndent', 0, 100),
    lineWrap: parseInteger(value.lineWrap, 'htmlOutput.lineWrap'),
    textAlignClasses: parseStringMap(
      value.textAlignClasses,
      'htmlOutput.textAlignClasses',
      true,
    ),
    verticalAlignClasses: parseStringMap(
      value.verticalAlignClasses,
      'htmlOutput.verticalAlignClasses',
      true,
    ),
    floatClasses: parseStringMap(
      value.floatClasses,
      'htmlOutput.floatClasses',
      true,
    ),
    obfuscateEmail: parseBoolean(
      value.obfuscateEmail,
      'htmlOutput.obfuscateEmail',
    ),
    imageParagraphTag: parseTagName(
      value.imageParagraphTag,
      'htmlOutput.imageParagraphTag',
    ),
    shortenUrls: parseBoolean(value.shortenUrls, 'htmlOutput.shortenUrls'),
    emoticonClass: parseNullableStringWithMaxBytes(
      value.emoticonClass,
      'htmlOutput.emoticonClass',
      MAX_CLASS_BYTES,
    ),
    figureTag: parseTagName(value.figureTag, 'htmlOutput.figureTag'),
    figureClass: parseNullableStringWithMaxBytes(
      value.figureClass,
      'htmlOutput.figureClass',
      MAX_CLASS_BYTES,
    ),
    horizontalRuleClasses: parseStringMap(
      value.horizontalRuleClasses,
      'htmlOutput.horizontalRuleClasses',
      true,
    ),
    passHtmlComments: parseBoolean(
      value.passHtmlComments,
      'htmlOutput.passHtmlComments',
    ),
    imageBaseUrl: parseNullableStringWithMaxBytes(
      value.imageBaseUrl,
      'htmlOutput.imageBaseUrl',
      MAX_BASE_URL_BYTES,
    ),
    linkNoFollow: parseBoolean(value.linkNoFollow, 'htmlOutput.linkNoFollow'),
    linkBaseUrl: parseNullableStringWithMaxBytes(
      value.linkBaseUrl,
      'htmlOutput.linkBaseUrl',
      MAX_BASE_URL_BYTES,
    ),
    phraseTags: parsePhraseTags(value.phraseTags),
  };
}

function parsePhraseTags(value: unknown): Record<string, string> {
  const map = parseMapObject(value, 'htmlOutput.phraseTags');
  const result: Record<string, string> = {};

  for (const [phrase, tag] of Object.entries(map)) {
    result[phrase] = parseTagName(tag, `htmlOutput.phraseTags.${phrase}`);
  }

  return result;
}

function parseTagList(value: unknown, path: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`Texyla: ${path} musí být seznam názvů značek.`);
  }

  return value.map((item, index) => parseTagName(item, `${path}[${index}]`));
}

function parseTagName(value: unknown, path: string): string {
  if (typeof value !== 'string' || !TAG_NAME_PATTERN.test(value)) {
    throw new Error(`Texyla: ${path} musí být název HTML značky.`);
  }

  assertMaxBytes(value, path, MAX_TAG_NAME_BYTES);

  return value;
}

/**
 * Validates a string → string map (possibly null).
 * An empty array represents an empty map (PHP serialization).
 */
function parseStringMap(
  value: unknown,
  path: string,
  nullable: false,
): Record<string, string>;
function parseStringMap(
  value: unknown,
  path: string,
  nullable: true,
): Record<string, string | null>;
function parseStringMap(
  value: unknown,
  path: string,
  nullable: boolean,
): Record<string, string | null> {
  const map = parseMapObject(value, path);
  const result: Record<string, string | null> = {};

  for (const [key, item] of Object.entries(map)) {
    if (key.length === 0) {
      throw new Error(`Texyla: ${path} obsahuje neplatný klíč.`);
    }

    assertMaxBytes(key, path, MAX_CLASS_BYTES);

    result[key] = nullable
      ? parseNullableStringWithMaxBytes(item, `${path}.${key}`, MAX_CLASS_BYTES)
      : parseString(item, `${path}.${key}`);

    if (!nullable && typeof result[key] === 'string') {
      assertMaxBytes(result[key], `${path}.${key}`, MAX_CLASS_BYTES);
    }
  }

  return result;
}

/** A map object; an empty array from PHP serialization means an empty map. */
function parseMapObject(
  value: unknown,
  path: string,
): Record<string, unknown> {
  if (Array.isArray(value) && value.length === 0) {
    return {};
  }

  if (!isObject(value)) {
    throw new Error(`Texyla: ${path} musí být objekt.`);
  }

  return value;
}

function parseBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Texyla: ${path} musí být boolean.`);
  }

  return value;
}

function parseString(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Texyla: ${path} musí být řetězec.`);
  }

  return value;
}

function parseNullableString(value: unknown, path: string): string | null {
  if (value !== null && typeof value !== 'string') {
    throw new Error(`Texyla: ${path} musí být řetězec nebo null.`);
  }

  return value;
}

function parseNullableStringWithMaxBytes(
  value: unknown,
  path: string,
  maxBytes: number,
): string | null {
  const result = parseNullableString(value, path);

  if (result !== null) {
    assertMaxBytes(result, path, maxBytes);
  }

  return result;
}

function parseIntegerInRange(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number {
  const result = parseInteger(value, path);

  if (result < min || result > max) {
    throw new Error(
      `Texyla: ${path} musí být celé číslo od ${min} do ${max}.`,
    );
  }

  return result;
}

function parseInteger(value: unknown, path: string): number {
  if (!isSafeInteger(value)) {
    throw new Error(`Texyla: ${path} musí být bezpečné celé číslo.`);
  }

  return value;
}

/**
 * Validates the HTML policy, including all nested values.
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
 * - an object whose values are boolean, string or an array of strings
 *
 * PHP may serialize an empty allowedTags array as JSON [].
 * In this particular field, an empty array represents an empty tag map.
 * Non-empty arrays are still rejected.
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
    assertMaxBytes(tag, 'htmlPolicy.allowedTags', MAX_TAG_NAME_BYTES);

    if (!TAG_NAME_PATTERN.test(tag)) {
      throw new Error(
        'Texyla: htmlPolicy.allowedTags obsahuje neplatný název značky.',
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
 * Validates an array of strings or a boolean.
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
 * Checks that the object contains all required properties.
 *
 * Extra properties are ignored: the PHP side may extend the configuration in the future
 * and older JavaScript must not stop working because of that.
 * A missing required property, on the other hand, means a broken contract.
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
