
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
      'emoticons',
    ],
    'config',
  );

  const typography = parseBoolean(value.typography, 'config.typography');
  const locale = parseString(value.locale, 'config.locale');
  const locales = parseLocales(value.locales);
  const hyphenation = parseBoolean(value.hyphenation, 'config.hyphenation');
  // Horní mez je limit PCRE2 kvantifikátoru, ze kterého Texy skládá
  // vzor pro dělení slov; větší hodnota by při renderu selhala.
  const hyphenationWordLimit = parseIntegerInRange(
    value.hyphenationWordLimit,
    'config.hyphenationWordLimit',
    0,
    65535,
  );
  const headingTop = parseInteger(value.headingTop, 'config.headingTop');

  // Stejná strukturální pravidla jako PHP (Texy Config::validate()).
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
  // Číselný klíč emoticons by se v PHP poli změnil na int a Texy by
  // při renderu spadla na typu klíče; odmítá se stejně jako v PHP.
  const emoticons = parseStringMap(value.emoticons, 'config.emoticons', false, true);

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
    emoticons,
  };
}

/**
 * Zvaliduje mapu locales: locale → {quotes: 4 řetězce, oneLetterWords?}.
 * Prázdné pole představuje prázdnou mapu (PHP serializace).
 */
function parseLocales(
  value: unknown,
): Record<string, TexylaLocaleDefinition> {
  const map = parseMapObject(value, 'config.locales');
  const result: Record<string, TexylaLocaleDefinition> = {};

  for (const [locale, definition] of Object.entries(map)) {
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

    const entry: TexylaLocaleDefinition = {
      quotes: quotes as [string, string, string, string],
    };

    if (definition.oneLetterWords !== undefined) {
      entry.oneLetterWords = parseString(
        definition.oneLetterWords,
        `config.locales.${locale}.oneLetterWords`,
      );
    }

    result[locale] = entry;
  }

  return result;
}

/**
 * Zvaliduje blok urlPolicy. Vzory se tu nekompilují – to je práce
 * serveru, který je spouští.
 */
function parseUrlPolicy(value: unknown): TexylaUrlPolicy {
  if (!isObject(value)) {
    throw new Error('Texyla: urlPolicy musí být objekt.');
  }

  assertRequiredKeys(value, ['linkPattern', 'imagePattern'], 'urlPolicy');

  return {
    linkPattern: parseNullableString(
      value.linkPattern,
      'urlPolicy.linkPattern',
    ),
    imagePattern: parseNullableString(
      value.imagePattern,
      'urlPolicy.imagePattern',
    ),
  };
}

const TAG_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9-]*$/;

/**
 * Zvaliduje blok htmlOutput včetně tvaru názvů značek.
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
    // Horní mez je vlastní ochrana Texyly inspirovaná MaxIndent
    // Texy (není to horní mez Texy): ochrana endpointu před alokací
    // obřího řetězce tabulátorů z klientské hodnoty.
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
    emoticonClass: parseNullableString(
      value.emoticonClass,
      'htmlOutput.emoticonClass',
    ),
    figureTag: parseTagName(value.figureTag, 'htmlOutput.figureTag'),
    figureClass: parseNullableString(
      value.figureClass,
      'htmlOutput.figureClass',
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
    imageBaseUrl: parseNullableString(
      value.imageBaseUrl,
      'htmlOutput.imageBaseUrl',
    ),
    linkNoFollow: parseBoolean(value.linkNoFollow, 'htmlOutput.linkNoFollow'),
    linkBaseUrl: parseNullableString(
      value.linkBaseUrl,
      'htmlOutput.linkBaseUrl',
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

  return value;
}

/**
 * Zvaliduje mapu řetězec → řetězec (případně null).
 * Prázdné pole představuje prázdnou mapu (PHP serializace).
 */
function parseStringMap(
  value: unknown,
  path: string,
  nullable: false,
  rejectNumericKeys?: boolean,
): Record<string, string>;
function parseStringMap(
  value: unknown,
  path: string,
  nullable: true,
  rejectNumericKeys?: boolean,
): Record<string, string | null>;
function parseStringMap(
  value: unknown,
  path: string,
  nullable: boolean,
  rejectNumericKeys = false,
): Record<string, string | null> {
  const map = parseMapObject(value, path);
  const result: Record<string, string | null> = {};

  for (const [key, item] of Object.entries(map)) {
    if (key.length === 0 || (rejectNumericKeys && /^(?:0|-?[1-9]\d*)$/.test(key))) {
      throw new Error(`Texyla: ${path} obsahuje neplatný klíč.`);
    }

    result[key] = nullable
      ? parseNullableString(item, `${path}.${key}`)
      : parseString(item, `${path}.${key}`);
  }

  return result;
}

/** Objekt mapy; prázdné pole z PHP serializace znamená prázdnou mapu. */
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
