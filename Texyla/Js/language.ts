import translations from '../config/translations.json';
import { assetUrl } from './theme.js';

/**
 * Editor interface languages.
 *
 * Czech and English are baked into the bundle, so they work synchronously
 * and without the network. Any other language is a language pack: a JSON
 * file `lang/<code>.json` next to the other assets, fetched on demand and
 * merged over the baked English dictionary, so a pack may be partial —
 * missing keys stay English.
 *
 * A pack is untrusted input from the web. It is validated before use:
 * the language code must match the requested one, only known keys with
 * string values are kept, and a translation may only use placeholders
 * that the English original of the same key uses. Strings reach the DOM
 * as text (`textContent`, `title`, `aria-label`), never as HTML.
 */

/** Translations for one language. */
export type Translations = Record<string, string>;

/** A validated language pack, already merged over English. */
export interface LanguagePack {
  /** Language code, e.g. `de`. */
  language: string;
  /** Name of the language in itself (e.g. `Deutsch`), or null. */
  name: string | null;
  /** Complete dictionary: English with the pack's strings on top. */
  translations: Translations;
}

/**
 * Default editor interface language. This is different from `config.locale`
 * (that is Texy's typographic setting, not the language of buttons and messages).
 * English is the source language and the fallback for everything, so an
 * editor without `data-lang` needs no fetch at all.
 */
export const DEFAULT_LANGUAGE = 'en';

/**
 * Languages baked into the bundle, in switch-button order.
 * They are always available, with no fetch.
 */
export const BAKED_LANGUAGES: readonly string[] = ['cs', 'en'];

/** Highest language-pack `format` this editor understands. */
const SUPPORTED_PACK_FORMAT = 1;

/** Response size cap for a pack or the index (a full language is ~12 KiB). */
const MAX_PACK_BYTES = 256 * 1024;

/** Cap on a single translated string, in characters. */
const MAX_STRING_LENGTH = 2000;

/** Cap on the pack's `name`, in characters. */
const MAX_NAME_LENGTH = 100;

/** How long initialization waits for a pack before falling back to English. */
export const LANGUAGE_PACK_TIMEOUT_MS = 3000;

/**
 * Allowed language code: 2–3 lowercase letters (the same rule the PHP side
 * applies). The code goes into a file path, so anything else — including
 * a traversal attempt like `../../etc` — is rejected before a URL is built.
 */
const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}$/;

const baked = translations as Record<string, Translations>;
const english: Translations = baked[DEFAULT_LANGUAGE] ?? {};

/** Where an instance's language packs come from: its assets base + version. */
export interface LanguageSource {
  assetsBase: string;
  assetsVersion?: string | null;
}

/**
 * Packs loaded on this page, by assets base + version + language code —
 * the same key as the request cache. Two instances serving packs from
 * different bases or versions must not see each other's translations
 * for the same language.
 */
const loadedPacks = new Map<string, LanguagePack>();

function packKey(source: LanguageSource, code: string): string {
  // JSON tuple, not a joined string: a separator inside assetsBase or
  // the version must not let two different sources share one key.
  return JSON.stringify([source.assetsBase, source.assetsVersion ?? '', code]);
}

/**
 * In-flight (and finished) pack loads, by assets base + version + code,
 * so several instances asking for the same pack share one fetch.
 * A failed load is evicted, so a later attempt may succeed.
 */
const packRequests = new Map<string, Promise<LanguagePack | null>>();

/** Same sharing for `lang/index.json`, by assets base + version. */
const indexRequests = new Map<string, Promise<string[] | null>>();

/**
 * Normalizes a language code (trim + lowercase) and validates it.
 * Returns null for anything that is not a 2–3 letter code.
 */
export function normalizeLanguageCode(
  requested: string | null | undefined,
): string | null {
  if (typeof requested !== 'string') {
    return null;
  }

  const normalized = requested.trim().toLowerCase();

  return LANGUAGE_CODE_PATTERN.test(normalized) ? normalized : null;
}

/** Is the language baked into the bundle (no fetch needed)? */
export function isBakedLanguage(code: string): boolean {
  return BAKED_LANGUAGES.includes(code);
}

/**
 * Can the editor speak this language right now, without fetching?
 * True for baked languages and for a pack already loaded from the
 * given source. Without a source only baked languages are ready: a
 * pack loaded for another instance's assets is not this one's.
 */
export function isLanguageReady(
  code: string,
  source?: LanguageSource,
): boolean {
  return (
    isBakedLanguage(code) ||
    (source !== undefined && loadedPacks.has(packKey(source, code)))
  );
}

/**
 * Selects the interface language. A valid code is returned as-is, even an
 * external one whose pack is not loaded yet; an invalid or missing code
 * is replaced by the default.
 */
export function resolveLanguage(requested: string | null | undefined): string {
  return normalizeLanguageCode(requested) ?? DEFAULT_LANGUAGE;
}

/**
 * Languages the editor can speak right now: baked + packs loaded from
 * the given source (without one, only the baked languages).
 */
export function getAvailableLanguages(source?: LanguageSource): string[] {
  const languages = [...BAKED_LANGUAGES];

  if (source !== undefined) {
    for (const key of loadedPacks.keys()) {
      const [assetsBase, assetsVersion, code] = JSON.parse(key) as [
        string,
        string,
        string,
      ];

      if (
        assetsBase === source.assetsBase &&
        assetsVersion === (source.assetsVersion ?? '') &&
        !languages.includes(code)
      ) {
        languages.push(code);
      }
    }
  }

  return languages;
}

/**
 * Returns the translations for the given language: a loaded pack's merged
 * dictionary, a baked dictionary, or — for a language that is not (yet)
 * available — English, so the editor always has complete texts.
 */
export function getTranslations(
  language: string,
  source?: LanguageSource,
): Translations {
  const code = normalizeLanguageCode(language);

  if (code !== null) {
    const pack =
      source === undefined
        ? undefined
        : loadedPacks.get(packKey(source, code));

    if (pack !== undefined) {
      return pack.translations;
    }

    const dictionary = baked[code];

    if (dictionary !== undefined) {
      return dictionary;
    }
  }

  return english;
}

/**
 * Name of a loaded pack's language in itself (e.g. `Deutsch`), for the
 * switch button's title. Null for baked and not-yet-loaded languages.
 */
export function getLanguageName(
  language: string,
  source?: LanguageSource,
): string | null {
  const code = normalizeLanguageCode(language);

  if (code === null || source === undefined) {
    return null;
  }

  return loadedPacks.get(packKey(source, code))?.name ?? null;
}

/**
 * Parses the `data-lang-list` attribute (`cs,en,de`): codes are validated,
 * duplicates removed, order kept. The baked languages are always part of
 * the list (appended when the host did not name them), because they are
 * available without a file. Returns null when the attribute is absent,
 * so the caller can fall back to `lang/index.json`.
 */
export function parseLanguageList(
  raw: string | null | undefined,
): string[] | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  const languages: string[] = [];

  for (const part of raw.split(',')) {
    const code = normalizeLanguageCode(part);

    if (code !== null && !languages.includes(code)) {
      languages.push(code);
    }
  }

  for (const code of BAKED_LANGUAGES) {
    if (!languages.includes(code)) {
      languages.push(code);
    }
  }

  return languages;
}

/**
 * Loads (and validates) the pack for an external language from
 * `<assetsBase>/lang/<code>.json`, with the assets version as `?v=…`
 * like every other asset. Concurrent calls for the same base, version
 * and code share one fetch; a successful pack is kept for the page.
 *
 * Returns null — with a `console.warn` for the developer — on any failure:
 * invalid code, HTTP error, timeout, oversized or invalid response.
 * A failure is not cached, so a later call may retry and succeed.
 * Baked languages resolve immediately without a fetch.
 */
export function loadLanguagePack(
  code: string,
  assetsBase: string,
  assetsVersion: string | null = null,
): Promise<LanguagePack | null> {
  const normalized = normalizeLanguageCode(code);

  if (normalized === null) {
    console.warn(
      `Texyla: invalid language code "${code}"; no language pack was loaded.`,
    );
    return Promise.resolve(null);
  }

  if (isBakedLanguage(normalized)) {
    return Promise.resolve({
      language: normalized,
      name: null,
      translations: getTranslations(normalized),
    });
  }

  const key = packKey({ assetsBase, assetsVersion }, normalized);
  const existing = packRequests.get(key);

  if (existing !== undefined) {
    return existing;
  }

  const request = fetchLanguagePack(normalized, assetsBase, assetsVersion);
  packRequests.set(key, request);

  // Evict a failure so the next attempt fetches again instead of
  // replaying the error for the rest of the page's life.
  void request.then((pack) => {
    if (pack === null && packRequests.get(key) === request) {
      packRequests.delete(key);
    }
  });

  return request;
}

async function fetchLanguagePack(
  code: string,
  assetsBase: string,
  assetsVersion: string | null,
): Promise<LanguagePack | null> {
  const url = assetUrl(assetsBase, `lang/${code}.json`, assetsVersion);
  const data = await fetchJson(url, `language pack "${code}"`);

  if (data === null) {
    return null;
  }

  const pack = validateLanguagePack(data, code);

  if (pack === null) {
    console.warn(
      `Texyla: language pack "${code}" (${url}) is not a valid pack; ignoring it.`,
    );
    return null;
  }

  loadedPacks.set(packKey({ assetsBase, assetsVersion }, code), pack);

  return pack;
}

/**
 * Loads `lang/index.json` (`{"format":1,"languages":[…]}`), the list of
 * packs publish put next to the assets. Returns the validated codes with
 * the baked languages first, or null on any failure. Calls for the same
 * base and version share one fetch; a failure is not cached.
 */
export function loadLanguageIndex(
  assetsBase: string,
  assetsVersion: string | null = null,
): Promise<string[] | null> {
  const key = JSON.stringify([assetsBase, assetsVersion ?? '']);
  const existing = indexRequests.get(key);

  if (existing !== undefined) {
    return existing;
  }

  const request = fetchLanguageIndex(assetsBase, assetsVersion);
  indexRequests.set(key, request);

  void request.then((languages) => {
    if (languages === null && indexRequests.get(key) === request) {
      indexRequests.delete(key);
    }
  });

  return request;
}

async function fetchLanguageIndex(
  assetsBase: string,
  assetsVersion: string | null,
): Promise<string[] | null> {
  const url = assetUrl(assetsBase, 'lang/index.json', assetsVersion);
  const data = await fetchJson(url, 'language index');

  if (data === null) {
    return null;
  }

  const languages = validateLanguageIndex(data);

  if (languages === null) {
    console.warn(
      `Texyla: language index (${url}) is not valid; ignoring it.`,
    );
    return null;
  }

  return languages;
}

/**
 * Reads a response body up to MAX_PACK_BYTES, counting the bytes as they
 * arrive so an oversized body is refused without first downloading it
 * whole into memory. `Content-Length` is only a preliminary check — it
 * may be missing or lie — so the streamed count is what decides.
 * Returns the decoded text, or null when the cap is exceeded.
 */
async function readBodyWithCap(
  response: Response,
  controller: AbortController,
): Promise<string | null> {
  const declared = Number(response.headers.get('content-length'));

  if (Number.isFinite(declared) && declared > MAX_PACK_BYTES) {
    controller.abort();
    return null;
  }

  if (response.body === null) {
    const text = await response.text();

    return new TextEncoder().encode(text).length > MAX_PACK_BYTES
      ? null
      : text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      total += value.byteLength;

      if (total > MAX_PACK_BYTES) {
        await reader.cancel();
        return null;
      }

      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }

  return text + decoder.decode();
}

/**
 * Fetches a JSON document with a timeout and a size cap.
 * Returns the parsed value, or null (with a warning) on any failure.
 */
async function fetchJson(url: string, what: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, LANGUAGE_PACK_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (!response.ok) {
      console.warn(
        `Texyla: ${what} could not be loaded (${url}: HTTP ${response.status}).`,
      );
      return null;
    }

    const text = await readBodyWithCap(response, controller);

    if (text === null) {
      console.warn(
        `Texyla: ${what} (${url}) is larger than ${MAX_PACK_BYTES} bytes; ignoring it.`,
      );
      return null;
    }

    try {
      return JSON.parse(text) as unknown;
    } catch {
      console.warn(`Texyla: ${what} (${url}) is not valid JSON; ignoring it.`);
      return null;
    }
  } catch {
    // Network error, timeout abort, or no fetch at all. The editor
    // carries on in the language it already speaks.
    console.warn(`Texyla: ${what} could not be loaded (${url}).`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Validates a pack document for the requested code and merges its strings
 * over English. Returns null when the document as a whole is unusable;
 * individual bad entries (unknown key, non-string or overlong value,
 * unknown placeholder) are dropped and stay English.
 */
export function validateLanguagePack(
  value: unknown,
  code: string,
): LanguagePack | null {
  if (!isObject(value)) {
    return null;
  }

  if (!isSupportedFormat(value.format)) {
    return null;
  }

  // The pack must be the language that was asked for — a guard against
  // swapped or misnamed files.
  if (value.language !== code) {
    return null;
  }

  if (!isObject(value.strings)) {
    return null;
  }

  const translations: Translations = { ...english };

  for (const [key, text] of Object.entries(value.strings)) {
    const original = english[key];

    if (original === undefined) {
      continue; // Unknown key: not stored.
    }

    if (typeof text !== 'string' || text.length > MAX_STRING_LENGTH) {
      continue;
    }

    if (!placeholdersAreSubset(text, original)) {
      continue;
    }

    translations[key] = text;
  }

  return {
    language: code,
    name: validatePackName(value.name),
    translations,
  };
}

/** The pack's `name`: an optional short string; anything else is dropped. */
function validatePackName(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const name = value.trim();

  return name !== '' && name.length <= MAX_NAME_LENGTH ? name : null;
}

/**
 * Validates an index document. Invalid entries are dropped; the baked
 * languages always lead the list, then the packs in index order.
 */
export function validateLanguageIndex(value: unknown): string[] | null {
  if (!isObject(value) || !isSupportedFormat(value.format)) {
    return null;
  }

  if (!Array.isArray(value.languages)) {
    return null;
  }

  const languages = [...BAKED_LANGUAGES];

  for (const entry of value.languages) {
    const code =
      typeof entry === 'string' ? normalizeLanguageCode(entry) : null;

    if (code !== null && !languages.includes(code)) {
      languages.push(code);
    }
  }

  return languages;
}

/**
 * A `format` this editor understands: a whole number from 1 up to the
 * supported format. A newer pack is refused rather than misread.
 */
function isSupportedFormat(value: unknown): boolean {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= SUPPORTED_PACK_FORMAT
  );
}

/** May `text` use only placeholders that the English original uses? */
function placeholdersAreSubset(text: string, original: string): boolean {
  const allowed = new Set(placeholdersOf(original));

  return placeholdersOf(text).every((name) => allowed.has(name));
}

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '');
}

/**
 * Translates a message by its code.
 *
 * Looks up `message.<CODE>.<reason>` (when `params.reason` exists)
 * and then `message.<CODE>`. In the translation, `{name}` is replaced by the value from `params`.
 * If the translation or a parameter is missing, the original text is returned (for example
 * the English one from the server), so the user never sees an unfilled placeholder.
 */
export function localizeMessage(
  language: string,
  code: string,
  fallback: string,
  params: Readonly<Record<string, string | number>> = {},
  source?: LanguageSource,
): string {
  const dictionary = getTranslations(language, source);
  const reason = params.reason;
  const template =
    (typeof reason === 'string'
      ? dictionary[`message.${code}.${reason}`]
      : undefined) ?? dictionary[`message.${code}`];

  if (template === undefined) {
    return fallback;
  }

  let unresolved = false;
  const text = template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = params[name];

    if (value === undefined) {
      unresolved = true;
      return '';
    }

    return String(value);
  });

  return unresolved ? fallback : text;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
