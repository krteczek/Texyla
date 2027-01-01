import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import translations from '../../Texyla/config/translations.json';
import dePack from '../fixtures/lang/de.json';
import skPack from '../../Texyla/lang/sk.json';

let dom: JSDOM;
let window: Window;
let document: Document;

const VALID_CONFIG = {
  allowedSyntax: ['phrase/strong', 'phrase/em'],
  warnings: [],
  config: {
    // Texy's typographic locale. Unrelated to the editor language.
    locale: 'cs',
    typography: true,
    hyphenation: false,
    hyphenationWordLimit: 0,
    headingTop: 1,
    headingIds: true,
    headingIdPrefix: '',
    mergeLines: true,
    headingBalancing: 'dynamic',
    headingMoreMeansHigher: true,
    locales: { cs: { quotes: ['„', '“', '‚', '‘'] } },
  },
  htmlPolicy: {
    allowedTags: false,
    allowedClasses: false,
    allowedStyles: false,
  },
  urlPolicy: { linkSchemes: [], imageSchemes: [] },
  htmlOutput: {
    indent: true,
    preserveSpaces: ['pre', 'code'],
    baseIndent: 0,
    lineWrap: 80,
    textAlignClasses: { left: null, right: null, center: null, justify: null },
    verticalAlignClasses: { top: null, middle: null, bottom: null },
    floatClasses: { left: null, right: null },
    obfuscateEmail: true,
    imageParagraphTag: 'div',
    shortenUrls: true,
    emoticonClass: null,
    figureTag: 'figure',
    figureClass: null,
    horizontalRuleClasses: { '-': null, '*': null },
    passHtmlComments: true,
    imageBaseUrl: null,
    linkNoFollow: false,
    linkBaseUrl: null,
    phraseTags: { strong: 'strong', emphasis: 'em', code: 'code' },
  },
};

const t = translations as Record<string, Record<string, string>>;
const cs = t.cs!;
const en = t.en!;

type FetchHandler = (
  url: string,
  init?: RequestInit,
) => Promise<Response>;

/** The fetch mock of the current test; by default every pack is a 404. */
let fetchMock: ReturnType<typeof vi.fn>;
let fetchHandler: FetchHandler;
let warnMock: ReturnType<typeof vi.spyOn>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(
    typeof body === 'string' ? body : JSON.stringify(body),
    { status },
  );
}

/** A minimal valid pack for `code` with the given strings. */
function packFor(
  code: string,
  strings: Record<string, unknown> = {},
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { format: 1, language: code, strings, ...extra };
}

/** Serves packs/index from a map keyed by URL suffix, 404 otherwise. */
function serveFiles(files: Record<string, unknown>): void {
  fetchHandler = async (url) => {
    for (const [suffix, body] of Object.entries(files)) {
      if (url.includes(suffix)) {
        return jsonResponse(body);
      }
    }

    return jsonResponse('not found', 404);
  };
}

/** A promise the test resolves by hand (a slow pack fetch). */
function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

/** Lets pending pack loads and instance reactions settle. */
async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function fetchedUrls(): string[] {
  return fetchMock.mock.calls.map((call) => String(call[0]));
}

beforeEach(() => {
  dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'http://localhost/',
  });
  window = dom.window as unknown as Window;
  document = window.document;
  (globalThis as any).window = window;
  (globalThis as any).document = document;
  (globalThis as any).HTMLTextAreaElement = (window as any).HTMLTextAreaElement;
  (globalThis as any).DOMException = (window as any).DOMException;
  vi.resetModules();

  fetchHandler = async () => jsonResponse('not found', 404);
  fetchMock = vi.fn((input: unknown, init?: RequestInit) =>
    fetchHandler(String(input), init),
  );
  vi.stubGlobal('fetch', fetchMock);
  warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function makeTextarea(attrs: Record<string, string> = {}): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-texyla-config', JSON.stringify(VALID_CONFIG));
  ta.setAttribute('data-endpoint', 'http://localhost/endpoint');
  for (const [name, value] of Object.entries(attrs)) {
    ta.setAttribute(name, value);
  }
  document.body.appendChild(ta);
  return ta;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

function boldTitle(): string | null {
  return (
    document
      .querySelector('[data-button-id="bold"]')
      ?.getAttribute('title') ?? null
  );
}

describe('překlad zpráv s parametry', () => {
  it('dosadí parametry do překladu podle jazyka', async () => {
    const { localizeMessage } = await import(
      '../../Texyla/Js/button-registry.js'
    );

    expect(
      localizeMessage('en', 'UNKNOWN_SYNTAX', 'fallback', { syntax: 'x/y' }),
    ).toBe('Unknown syntax "x/y" was ignored.');
    expect(
      localizeMessage('cs', 'UNKNOWN_SYNTAX', 'fallback', { syntax: 'x/y' }),
    ).toBe('Neznámá syntaxe „x/y“ byla ignorována.');
  });

  it('podle params.reason vybere variantu téhož kódu', async () => {
    const { localizeMessage } = await import(
      '../../Texyla/Js/button-registry.js'
    );

    expect(
      localizeMessage('en', 'INVALID_TEXY_CONFIG_VALUE', 'fallback', {
        reason: 'range',
        option: 'headingTop',
        min: 1,
        max: 6,
      }),
    ).toBe('config.headingTop must be an integer between 1 and 6.');
    expect(
      localizeMessage('cs', 'INVALID_TEXY_CONFIG_VALUE', 'fallback', {
        reason: 'boolean',
        option: 'typography',
      }),
    ).toBe('config.typography musí být boolean.');
  });

  it('přeloží varianty INVALID_REQUEST podle reason', async () => {
    const { localizeMessage } = await import(
      '../../Texyla/Js/button-registry.js'
    );

    for (const reason of [
      'empty_body',
      'not_object',
      'text_not_string',
      'texy_config_not_object',
    ]) {
      expect(
        localizeMessage('cs', 'INVALID_REQUEST', 'server text', { reason }),
        reason,
      ).not.toBe('server text');
      expect(
        localizeMessage('en', 'INVALID_REQUEST', 'server text', { reason }),
        reason,
      ).not.toBe('server text');
    }

    expect(
      localizeMessage('en', 'INVALID_REQUEST', 'x', { reason: 'text_not_string' }),
    ).toBe('The "text" field must be a string.');
  });

  it('chybí-li parametr nebo překlad, vrátí původní text', async () => {
    const { localizeMessage } = await import(
      '../../Texyla/Js/button-registry.js'
    );

    // {syntax} is missing
    expect(localizeMessage('en', 'UNKNOWN_SYNTAX', 'server text', {})).toBe(
      'server text',
    );
    // unknown variant and no generic translation
    expect(
      localizeMessage('en', 'INVALID_TEXY_CONFIG_VALUE', 'server text', {
        reason: 'neexistuje',
      }),
    ).toBe('server text');
    // unknown code
    expect(localizeMessage('en', 'NEEXISTUJE', 'server text', {})).toBe(
      'server text',
    );
  });

  it('zapečené cs a en mají stejné klíče a zástupné znaky', () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

    // Official languages in the repo stay complete (R3); only manually
    // added packs may be partial.
    for (const key of Object.keys(cs)) {
      expect(en[key], key).toBeDefined();
      expect(placeholders(en[key]!), key).toEqual(placeholders(cs[key]!));
    }
  });

  it('slovenský balíček je úplný: stejné klíče a zástupné znaky jako cs/en', () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const sk = skPack.strings as Record<string, string>;

    expect(skPack.format).toBe(1);
    expect(skPack.language).toBe('sk');
    expect(Object.keys(sk).sort()).toEqual(Object.keys(cs).sort());
    for (const key of Object.keys(cs)) {
      expect(sk[key], key).toBeTruthy();
      expect(placeholders(sk[key]!), key).toEqual(placeholders(cs[key]!));
    }
  });

  it('varování z payloadu se přeloží podle pole syntax', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({ 'data-lang': 'en' });
    ta.setAttribute(
      'data-texyla-config',
      JSON.stringify({
        ...VALID_CONFIG,
        warnings: [
          { code: 'unknown-syntax', message: 'server text', syntax: 'blog/x' },
        ],
      }),
    );
    const editor = Texyla.init(ta);

    (document.querySelector('[data-action="errors"]') as HTMLElement).click();

    const text = document.body.textContent ?? '';
    expect(text).toContain('Syntax "blog/x" is enabled in your Texy');
    expect(text).not.toContain('server text');

    editor.destroy();
  });
});

describe('jazyk editoru', () => {
  it('bez data-lang se použije výchozí angličtina bez fetche', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea());

    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);
    expect(fetchMock).not.toHaveBeenCalled();

    editor.destroy();
  });

  it('data-lang vybere jazyk nezávisle na config.locale', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'en' }));

    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);

    editor.destroy();
  });

  it('jazyk bez balíčku (xx) spadne po načtení na výchozí en', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'xx' }));

    // Initialization waits for the pack; no half-translated toolbar.
    expect(document.querySelector('.texyla-toolbar')).toBeNull();
    expect(editor.getLanguage()).toBe('en');

    await flush();

    expect(fetchedUrls()).toEqual(['texyla/lang/xx.json']);
    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);
    expect(warnMock).toHaveBeenCalled();

    editor.destroy();
  });

  it('externí jazyk + neplatný toolbar shodí init synchronně', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({ 'data-lang': 'de' });
    ta.setAttribute(
      'data-texyla-toolbar',
      JSON.stringify({
        buttons: [
          {
            id: 'x',
            labelKey: 'button.bold',
            titleKey: 'button.bold.title',
            icon: null,
            type: 'wrap',
            enabled: true,
          },
        ],
        layout: [{ type: 'button', id: 'x' }],
      }),
    );

    expect(() => Texyla.init(ta)).toThrow(/insert\.before/);
    expect(Texyla.getInstance(ta)).toBeNull();
    expect(Texyla.getInstances()).toHaveLength(0);
  });

  it('neplatný kód v data-lang spadne rovnou na en bez fetche', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(
      makeTextarea({ 'data-lang': '../../etc' }),
    );

    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);
    expect(fetchMock).not.toHaveBeenCalled();

    editor.destroy();
  });

  it('setLanguage přestaví toolbar a nechá obsah textarey', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({ 'data-lang': 'cs' });
    const editor = Texyla.init(ta);
    ta.value = 'obsah';

    editor.setLanguage('en');

    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);
    expect(ta.value).toBe('obsah');
    expect(document.querySelectorAll('.texyla-toolbar').length).toBe(1);
    expect(ta.parentElement?.querySelector('.texyla-toolbar')).not.toBeNull();

    editor.destroy();
  });

  it('selhaná přestavba při setLanguage: původní chyba, instance pryč z evidence', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({ 'data-lang': 'cs' });
    const editor = Texyla.init(ta);
    ta.value = 'obsah';

    // Detach the whole editor from the document: the rebuild then
    // fails in buildDom() because the textarea has no parent.
    ta.closest('.texyla')?.remove() ?? ta.parentElement?.remove();

    expect(() => editor.setLanguage('en')).toThrow(/rodičovský element/);
    expect(Texyla.getInstance(ta)).toBeNull();
    expect(Texyla.getInstances()).toHaveLength(0);
    expect(ta.value).toBe('obsah');

    // A repeated init() retries instead of returning the dead instance.
    document.body.appendChild(ta);
    const retry = Texyla.init(ta);
    expect(retry).not.toBe(editor);
    expect(boldTitle()).toBe(cs['button.bold.title']);

    retry.destroy();
  });

  it('selhaná asynchronní přestavba po načtení balíčku uklidí evidenci', async () => {
    serveFiles({
      'lang/de.json': packFor('de', {
        'button.bold.title': 'Fett',
      }),
    });
    const errorMock = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const Texyla = await loadLibrary();
    const ta = makeTextarea({ 'data-lang': 'cs' });
    const editor = Texyla.init(ta);

    editor.setLanguage('de');
    ta.parentElement?.remove();
    await flush();

    expect(errorMock).toHaveBeenCalledWith(
      'Texyla: switching the language failed:',
      expect.objectContaining({
        message: expect.stringContaining('rodičovský element'),
      }),
    );
    expect(Texyla.getInstance(ta)).toBeNull();
    expect(Texyla.getInstances()).toHaveLength(0);
  });

  it('setLanguage s jazykem bez balíčku nic nezmění', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'cs' }));

    editor.setLanguage('xx');
    await flush();

    expect(editor.getLanguage()).toBe('cs');
    expect(boldTitle()).toBe(cs['button.bold.title']);

    editor.destroy();
  });

  it('setLanguage s neplatným kódem ignoruje a nefetchuje', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea());

    editor.setLanguage('../../etc');
    editor.setLanguage('en-US');
    editor.setLanguage('');
    await flush();

    expect(editor.getLanguage()).toBe('en');
    expect(fetchMock).not.toHaveBeenCalled();

    editor.destroy();
  });

  it('tlačítko jazyka je jen s data-lang-switch', async () => {
    const Texyla = await loadLibrary();
    const without = Texyla.init(makeTextarea());

    expect(document.querySelector('[data-action="language"]')).toBeNull();

    without.destroy();

    const editor = Texyla.init(makeTextarea({ 'data-lang-switch': '1' }));

    expect(document.querySelector('[data-action="language"]')).not.toBeNull();
    // Without data-lang-list the index is fetched in the background.
    expect(fetchedUrls()).toEqual(['texyla/lang/index.json']);
    await flush();

    editor.destroy();
  });

  it.each(['classic', 'light', 'modern'])(
    'téma %s zobrazuje u jazyka vlajku a po přepnutí ji vymění',
    async (theme) => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(
      makeTextarea({ 'data-theme': theme, 'data-lang-switch': '1' }),
    );

    const flag = () =>
      document.querySelector(
        '[data-action="language"] img.texyla-toolbar__icon',
      ) as HTMLImageElement | null;

    expect(flag()?.getAttribute('src')).toContain('flags/en.svg');

    (document.querySelector('[data-action="language"]') as HTMLElement).click();

    expect(flag()?.getAttribute('src')).toContain('flags/cs.svg');
    await flush();

    editor.destroy();
    },
  );

  it('kliknutí na tlačítko jazyka přepne jazyk', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang-switch': '1' }));

    const button = () =>
      document.querySelector('[data-action="language"]') as HTMLElement;

    expect(button().textContent).toBe('EN');
    expect(button().getAttribute('title')).toBe(en['language.switch']);

    button().click();

    expect(editor.getLanguage()).toBe('cs');
    expect(button().textContent).toBe('CS');
    expect(button().getAttribute('title')).toBe(cs['language.switch']);

    button().click();

    expect(editor.getLanguage()).toBe('en');
    await flush();

    editor.destroy();
  });

  it('chyba se v dialogu zobrazí přeložená podle kódu', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'en' }));

    editor.addError('REQUEST_TOO_LARGE', 'Vstup je příliš dlouhý.');
    (document.querySelector('[data-action="errors"]') as HTMLElement).click();

    const text = document.body.textContent ?? '';
    expect(text).toContain(en['message.REQUEST_TOO_LARGE']);

    // The stored error remains unchanged.
    expect(editor.getErrors()[0]?.message).toBe('Vstup je příliš dlouhý.');

    editor.destroy();
  });

  it('překlady existují pro všechny jazyky stejně', () => {
    const keys = (lang: string) => Object.keys(t[lang] ?? {}).sort();

    expect(keys('cs')).toEqual(keys('en'));
    expect(keys('cs').length).toBeGreaterThan(0);
  });
});

describe('jazykové balíčky: modul language', () => {
  async function loadLanguageModule(): Promise<any> {
    return import('../../Texyla/Js/language.js');
  }

  it('normalizeLanguageCode a resolveLanguage', async () => {
    const lang = await loadLanguageModule();

    expect(lang.DEFAULT_LANGUAGE).toBe('en');
    expect(lang.BAKED_LANGUAGES).toEqual(['cs', 'en']);
    expect(lang.normalizeLanguageCode(' DE ')).toBe('de');
    expect(lang.normalizeLanguageCode('deu')).toBe('deu');
    expect(lang.normalizeLanguageCode('../../etc')).toBeNull();
    expect(lang.normalizeLanguageCode('en-US')).toBeNull();
    expect(lang.normalizeLanguageCode('d')).toBeNull();
    expect(lang.normalizeLanguageCode('')).toBeNull();
    expect(lang.normalizeLanguageCode(null)).toBeNull();
    expect(lang.normalizeLanguageCode(undefined)).toBeNull();

    // A valid external code resolves to itself; the pack load decides.
    expect(lang.resolveLanguage('de')).toBe('de');
    expect(lang.resolveLanguage('cs')).toBe('cs');
    expect(lang.resolveLanguage('../../etc')).toBe('en');
    expect(lang.resolveLanguage(null)).toBe('en');
    expect(lang.resolveLanguage(undefined)).toBe('en');
  });

  it('parseLanguageList validuje, deduplikuje a vždy obsahuje cs+en', async () => {
    const lang = await loadLanguageModule();

    expect(lang.parseLanguageList(null)).toBeNull();
    expect(lang.parseLanguageList(undefined)).toBeNull();
    expect(lang.parseLanguageList('')).toEqual(['cs', 'en']);
    expect(lang.parseLanguageList('de,en,,de,bad!,../x')).toEqual([
      'de',
      'en',
      'cs',
    ]);
    expect(lang.parseLanguageList('cs,en,de')).toEqual(['cs', 'en', 'de']);
    expect(lang.parseLanguageList(' DE , fr ')).toEqual([
      'de',
      'fr',
      'cs',
      'en',
    ]);
  });

  it('načte částečný de balíček a chybějící klíče doplní z en', async () => {
    const lang = await loadLanguageModule();
    serveFiles({ 'lang/de.json': dePack });

    const pack = await lang.loadLanguagePack('de', 'assets', '123');

    expect(fetchedUrls()).toEqual(['assets/lang/de.json?v=123']);
    expect(pack.language).toBe('de');
    expect(pack.name).toBe('Deutsch');
    expect(pack.translations['button.bold']).toBe('Fett');
    // Not in the fixture: falls back to English.
    expect(pack.translations['button.italic']).toBe(en['button.italic']);
    expect(Object.keys(pack.translations).sort()).toEqual(
      Object.keys(en).sort(),
    );

    const source = { assetsBase: 'assets', assetsVersion: '123' };

    expect(lang.getTranslations('de', source)['button.bold']).toBe('Fett');
    expect(lang.getLanguageName('de', source)).toBe('Deutsch');
    expect(lang.getAvailableLanguages(source)).toEqual(['cs', 'en', 'de']);
    expect(lang.isLanguageReady('de', source)).toBe(true);
    // Without the source (or with another one) the pack is not visible.
    expect(lang.isLanguageReady('de')).toBe(false);
    expect(lang.getTranslations('de')).toEqual(en);
    expect(
      lang.localizeMessage(
        'de',
        'UNKNOWN_SYNTAX',
        'fallback',
        { syntax: 'x/y' },
        source,
      ),
    ).toBe('Unbekannte Syntax „x/y“ wurde ignoriert.');
    // A message the pack does not translate comes from English.
    expect(
      lang.localizeMessage(
        'de',
        'INVALID_REQUEST',
        'fallback',
        { reason: 'text_not_string' },
        source,
      ),
    ).toBe('The "text" field must be a string.');
  });

  it('zapečený jazyk se nefetchuje a neznámý vrátí en slovník', async () => {
    const lang = await loadLanguageModule();

    const pack = await lang.loadLanguagePack('cs', 'assets');

    expect(pack.translations['button.bold']).toBe(cs['button.bold']);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(lang.getTranslations('xx')).toEqual(en);
    expect(lang.getTranslations('../../etc')).toEqual(en);
    expect(lang.getAvailableLanguages()).toEqual(['cs', 'en']);
  });

  it('neplatný kód balíčku se odmítne bez fetche (traversal)', async () => {
    const lang = await loadLanguageModule();

    expect(await lang.loadLanguagePack('../../etc', 'assets')).toBeNull();
    expect(await lang.loadLanguagePack('de/../../x', 'assets')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnMock).toHaveBeenCalled();
  });

  it('selhání načtení vrátí null: 404, JSON, format, language, velikost', async () => {
    const cases: Array<[string, FetchHandler]> = [
      ['404', async () => jsonResponse('nope', 404)],
      ['nevalidní JSON', async () => jsonResponse('not json{')],
      [
        'vyšší format',
        async () =>
          jsonResponse({ format: 2, language: 'de', strings: {} }),
      ],
      [
        'format není číslo',
        async () =>
          jsonResponse({ format: '1', language: 'de', strings: {} }),
      ],
      [
        'jiný language',
        async () => jsonResponse(packFor('fr')),
      ],
      ['kořen není objekt', async () => jsonResponse(['de'])],
      [
        'strings není objekt',
        async () =>
          jsonResponse({ format: 1, language: 'de', strings: 'x' }),
      ],
      [
        'příliš velká odpověď',
        async () => jsonResponse('x'.repeat(256 * 1024 + 1)),
      ],
      [
        'síťová chyba',
        async () => {
          throw new TypeError('fetch failed');
        },
      ],
    ];

    for (const [name, handler] of cases) {
      vi.resetModules();
      const lang = await loadLanguageModule();
      fetchHandler = handler;
      warnMock.mockClear();

      expect(await lang.loadLanguagePack('de', 'assets'), name).toBeNull();
      expect(lang.isLanguageReady('de'), name).toBe(false);
      expect(lang.getTranslations('de'), name).toEqual(en);
      expect(warnMock, name).toHaveBeenCalled();
    }
  });

  it('příliš velká odpověď se přestane stahovat po překročení limitu', async () => {
    const lang = await loadLanguageModule();
    let pulls = 0;
    let cancelled = false;
    const chunk = new Uint8Array(64 * 1024).fill(120); // 'x'
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(chunk);
      },
      cancel() {
        cancelled = true;
      },
    });
    fetchHandler = async () => new Response(body);

    expect(await lang.loadLanguagePack('de', 'assets')).toBeNull();
    expect(cancelled).toBe(true);
    // 4 chunks fill the 256 KiB cap, the 5th crosses it; the endless
    // stream must not be drained beyond that.
    expect(pulls).toBeLessThanOrEqual(6);
  });

  it('deklarovaná příliš velká odpověď se vůbec nečte', async () => {
    const lang = await loadLanguageModule();
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new Uint8Array([120]));
      },
    });
    fetchHandler = async () =>
      new Response(body, {
        headers: { 'content-length': String(256 * 1024 + 1) },
      });

    expect(await lang.loadLanguagePack('de', 'assets')).toBeNull();
    expect(pulls).toBeLessThanOrEqual(1);
  });

  it('neplatné položky balíčku se zahodí, zbytek platí', async () => {
    const lang = await loadLanguageModule();
    serveFiles({
      'lang/de.json': packFor(
        'de',
        {
          'button.bold': 'Fett',
          'button.italic': 42,
          'button.link': 'x'.repeat(2001),
          'unknown.key': 'Boom',
          // {foo} is not a placeholder of the English original.
          'button.bold.title': 'Fett {foo}',
          'message.UNKNOWN_SYNTAX': 'Unbekannt „{syntax}“ {foo}',
          'preview.show': 'Vorschau {syntax}',
        },
        { name: 'x'.repeat(101) },
      ),
    });

    const pack = await lang.loadLanguagePack('de', 'assets');

    expect(pack).not.toBeNull();
    expect(pack.translations['button.bold']).toBe('Fett');
    expect(pack.translations['button.italic']).toBe(en['button.italic']);
    expect(pack.translations['button.link']).toBe(en['button.link']);
    expect(pack.translations['unknown.key']).toBeUndefined();
    expect(pack.translations['button.bold.title']).toBe(
      en['button.bold.title'],
    );
    expect(pack.translations['message.UNKNOWN_SYNTAX']).toBe(
      en['message.UNKNOWN_SYNTAX'],
    );
    expect(pack.translations['preview.show']).toBe(en['preview.show']);
    // An overlong name is dropped, the pack itself is still accepted.
    expect(pack.name).toBeNull();
  });

  it('souběžné načtení sdílí jeden fetch, úspěch se drží v cache', async () => {
    const lang = await loadLanguageModule();
    const slow = deferred<Response>();
    fetchHandler = () => slow.promise;

    const first = lang.loadLanguagePack('de', 'assets', '1');
    const second = lang.loadLanguagePack('de', 'assets', '1');
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    slow.resolve(jsonResponse(dePack));
    expect((await first).language).toBe('de');

    // Same base+version+code: no second fetch.
    await lang.loadLanguagePack('de', 'assets', '1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // A different assets version is a different cache entry.
    fetchHandler = async () => jsonResponse(dePack);
    await lang.loadLanguagePack('de', 'assets', '2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchedUrls()[1]).toBe('assets/lang/de.json?v=2');
  });

  it('balíčky stejného jazyka z různých verzí se nemíchají', async () => {
    const lang = await loadLanguageModule();
    const first = { assetsBase: 'assets', assetsVersion: '1' };
    const second = { assetsBase: 'assets', assetsVersion: '2' };
    const otherBase = { assetsBase: 'other', assetsVersion: '1' };

    fetchHandler = async (url) =>
      jsonResponse(
        url.includes('v=2')
          ? packFor('de', { 'button.bold': 'Fett Zwei' }, { name: 'Deutsch Zwei' })
          : packFor('de', { 'button.bold': 'Fett Eins' }, { name: 'Deutsch Eins' }),
      );

    await lang.loadLanguagePack('de', first.assetsBase, first.assetsVersion);

    // The second instance has not loaded its own pack yet: the first
    // instance's pack must not make the language ready for it.
    expect(lang.isLanguageReady('de', first)).toBe(true);
    expect(lang.isLanguageReady('de', second)).toBe(false);
    expect(lang.getTranslations('de', second)).toEqual(en);
    expect(lang.getAvailableLanguages(second)).toEqual(['cs', 'en']);

    await lang.loadLanguagePack('de', second.assetsBase, second.assetsVersion);

    // Each source keeps its own translations and name, both ways.
    expect(lang.getTranslations('de', first)['button.bold']).toBe('Fett Eins');
    expect(lang.getTranslations('de', second)['button.bold']).toBe('Fett Zwei');
    expect(lang.getLanguageName('de', first)).toBe('Deutsch Eins');
    expect(lang.getLanguageName('de', second)).toBe('Deutsch Zwei');
    expect(lang.getAvailableLanguages(first)).toEqual(['cs', 'en', 'de']);
    expect(lang.getAvailableLanguages(second)).toEqual(['cs', 'en', 'de']);
    expect(lang.isLanguageReady('de', otherBase)).toBe(false);
    expect(lang.getTranslations('de', otherBase)).toEqual(en);
  });

  it('zdroje lišící se jen posunem oddělovače nesdílejí balíček', async () => {
    const lang = await loadLanguageModule();
    // With a newline-joined cache key these two sources would collide:
    // "x\nv" + "w" and "x" + "v\nw" join to the same string.
    const first = { assetsBase: 'x\nv', assetsVersion: 'w' };
    const second = { assetsBase: 'x', assetsVersion: 'v\nw' };

    fetchHandler = async (url) =>
      jsonResponse(
        url.includes('%0A')
          ? packFor('de', { 'button.bold': 'Fett Zwei' })
          : packFor('de', { 'button.bold': 'Fett Eins' }),
      );

    await lang.loadLanguagePack('de', first.assetsBase, first.assetsVersion);

    expect(lang.isLanguageReady('de', first)).toBe(true);
    expect(lang.isLanguageReady('de', second)).toBe(false);
    expect(lang.getAvailableLanguages(second)).toEqual(['cs', 'en']);

    await lang.loadLanguagePack('de', second.assetsBase, second.assetsVersion);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(lang.getTranslations('de', first)['button.bold']).toBe('Fett Eins');
    expect(lang.getTranslations('de', second)['button.bold']).toBe('Fett Zwei');
    expect(lang.getAvailableLanguages(first)).toEqual(['cs', 'en', 'de']);
    expect(lang.getAvailableLanguages(second)).toEqual(['cs', 'en', 'de']);
  });

  it('selhání se z cache odstraní a další pokus může uspět', async () => {
    const lang = await loadLanguageModule();

    expect(await lang.loadLanguagePack('de', 'assets')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    serveFiles({ 'lang/de.json': dePack });
    const pack = await lang.loadLanguagePack('de', 'assets');

    expect(pack.language).toBe('de');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('timeout načtení vrátí null', async () => {
    const lang = await loadLanguageModule();
    vi.useFakeTimers();

    try {
      fetchHandler = (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });

      const request = lang.loadLanguagePack('de', 'assets');
      await vi.advanceTimersByTimeAsync(lang.LANGUAGE_PACK_TIMEOUT_MS);

      expect(await request).toBeNull();
      expect(warnMock).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('index jazyků: validace, dedupe, zapečené první', async () => {
    const lang = await loadLanguageModule();
    serveFiles({
      'lang/index.json': {
        format: 1,
        languages: ['de', 'fr', 'de', 'bad!', 'en', 42, '../x'],
      },
    });

    expect(await lang.loadLanguageIndex('assets', '9')).toEqual([
      'cs',
      'en',
      'de',
      'fr',
    ]);
    expect(fetchedUrls()).toEqual(['assets/lang/index.json?v=9']);

    // Shared cache: no second fetch for the same base+version.
    await lang.loadLanguageIndex('assets', '9');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('neplatný index vrátí null a selhání se necachuje', async () => {
    const cases: unknown[] = [
      { format: 2, languages: ['de'] },
      { format: 1, languages: 'de' },
      ['de'],
      'not json{',
    ];

    for (const body of cases) {
      vi.resetModules();
      const lang = await loadLanguageModule();
      fetchHandler = async () => jsonResponse(body);

      expect(await lang.loadLanguageIndex('assets')).toBeNull();
    }

    vi.resetModules();
    const lang = await loadLanguageModule();
    expect(await lang.loadLanguageIndex('assets')).toBeNull();

    serveFiles({
      'lang/index.json': { format: 1, languages: ['de'] },
    });
    expect(await lang.loadLanguageIndex('assets')).toEqual([
      'cs',
      'en',
      'de',
    ]);
  });
});

describe('jazykové balíčky: instance', () => {
  function languageButton(): HTMLElement {
    return document.querySelector(
      '[data-action="language"]',
    ) as HTMLElement;
  }

  it('init s externím jazykem počká na balíček a postaví přeložený toolbar', async () => {
    const Texyla = await loadLibrary();
    const slow = deferred<Response>();
    fetchHandler = () => slow.promise;

    const editor = Texyla.init(
      makeTextarea({
        'data-lang': 'de',
        'data-assets-base': 'assets',
        'data-assets-version': '7',
      }),
    );

    expect(document.querySelector('.texyla-toolbar')).toBeNull();
    expect(editor.getLanguage()).toBe('en');
    expect(Texyla.getInstances()[0].lifecycle.state).toBe('initializing');
    expect(fetchedUrls()).toEqual(['assets/lang/de.json?v=7']);

    slow.resolve(jsonResponse(dePack));
    await flush();

    expect(editor.getLanguage()).toBe('de');
    expect(Texyla.getInstances()[0].lifecycle.state).toBe('ready');
    expect(boldTitle()).toBe('Fettschrift (**Text**)');
    // Missing keys in the partial pack stay English.
    expect(
      document
        .querySelector('[data-button-id="italic"]')
        ?.getAttribute('title'),
    ).toBe(en['button.italic.title']);

    editor.destroy();
  });

  it('dva editory s různými zdroji drží každý své překlady', async () => {
    const Texyla = await loadLibrary();
    fetchHandler = async (url) =>
      jsonResponse(
        url.includes('v=2')
          ? packFor(
              'de',
              { 'button.bold.title': 'Fett Zwei (**Text**)' },
              { name: 'Deutsch Zwei' },
            )
          : packFor(
              'de',
              { 'button.bold.title': 'Fett Eins (**Text**)' },
              { name: 'Deutsch Eins' },
            ),
      );

    const first = Texyla.init(
      makeTextarea({
        'data-lang': 'de',
        'data-assets-base': 'assets',
        'data-assets-version': '1',
      }),
    );
    const second = Texyla.init(
      makeTextarea({
        'data-lang': 'de',
        'data-assets-base': 'assets',
        'data-assets-version': '2',
      }),
    );
    await flush();

    const boldTitles = (): (string | null)[] =>
      [...document.querySelectorAll('.texyla-wrap')].map(
        (wrap) =>
          wrap
            .querySelector('[data-button-id="bold"]')
            ?.getAttribute('title') ?? null,
      );

    expect(first.getLanguage()).toBe('de');
    expect(second.getLanguage()).toBe('de');
    expect(boldTitles()).toEqual([
      'Fett Eins (**Text**)',
      'Fett Zwei (**Text**)',
    ]);

    // Switching one editor leaves the other's language and texts alone,
    // and switching back reuses its own pack, not the other's.
    first.setLanguage('cs');
    expect(first.getLanguage()).toBe('cs');
    expect(second.getLanguage()).toBe('de');
    expect(boldTitles()).toEqual([
      cs['button.bold.title'],
      'Fett Zwei (**Text**)',
    ]);

    first.setLanguage('de');
    expect(boldTitles()).toEqual([
      'Fett Eins (**Text**)',
      'Fett Zwei (**Text**)',
    ]);

    first.destroy();
    second.destroy();
  });

  it('init s nedostupným balíčkem postaví editor anglicky', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'de' }));

    await flush();

    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);
    expect(warnMock).toHaveBeenCalled();

    editor.destroy();
  });

  it('destroy během čekání na balíček nepostaví DOM a nespadne', async () => {
    const Texyla = await loadLibrary();
    const slow = deferred<Response>();
    fetchHandler = () => slow.promise;

    const ta = makeTextarea({ 'data-lang': 'de' });
    const editor = Texyla.init(ta);

    expect(() => editor.destroy()).not.toThrow();
    expect(Texyla.getInstances()).toHaveLength(0);

    slow.resolve(jsonResponse(dePack));
    await flush();

    expect(document.querySelector('.texyla-toolbar')).toBeNull();
    expect(document.querySelector('.texyla-wrap')).toBeNull();
    expect(ta.parentElement).toBe(document.body);
  });

  it('setLanguage během čekání na init ruší předchozí požadavek', async () => {
    const Texyla = await loadLibrary();
    const slow = deferred<Response>();
    fetchHandler = () => slow.promise;

    const editor = Texyla.init(makeTextarea({ 'data-lang': 'de' }));
    editor.setLanguage('cs');

    // Built at once in Czech, without waiting for the German pack.
    expect(editor.getLanguage()).toBe('cs');
    expect(boldTitle()).toBe(cs['button.bold.title']);

    slow.resolve(jsonResponse(dePack));
    await flush();

    expect(editor.getLanguage()).toBe('cs');
    expect(boldTitle()).toBe(cs['button.bold.title']);

    editor.destroy();
  });

  it('setLanguage na jiný externí jazyk během čekání: zastaralá odpověď se zahodí', async () => {
    const Texyla = await loadLibrary();
    const de = deferred<Response>();
    const fr = deferred<Response>();
    fetchHandler = async (url) =>
      url.includes('/fr.json') ? fr.promise : de.promise;

    const editor = Texyla.init(makeTextarea({ 'data-lang': 'de' }));
    editor.setLanguage('fr');

    fr.resolve(
      jsonResponse(
        packFor('fr', { 'button.bold.title': 'Gras (**texte**)' }),
      ),
    );
    await flush();

    expect(editor.getLanguage()).toBe('fr');
    expect(boldTitle()).toBe('Gras (**texte**)');

    de.resolve(jsonResponse(dePack));
    await flush();

    expect(editor.getLanguage()).toBe('fr');
    expect(boldTitle()).toBe('Gras (**texte**)');

    editor.destroy();
  });

  it('přepnutí za běhu načte balíček, název jazyka jde do title tlačítka', async () => {
    const Texyla = await loadLibrary();
    serveFiles({ 'lang/de.json': dePack });

    const editor = Texyla.init(
      makeTextarea({
        'data-lang-switch': '1',
        'data-lang-list': 'cs,en,de',
      }),
    );

    expect(editor.getLanguage()).toBe('en');
    // The attribute wins: no index fetch.
    expect(fetchMock).not.toHaveBeenCalled();

    languageButton().click(); // en -> de (async load)
    expect(editor.getLanguage()).toBe('en');
    await flush();

    expect(editor.getLanguage()).toBe('de');
    expect(boldTitle()).toBe('Fettschrift (**Text**)');
    expect(languageButton().textContent).toBe('DE');
    expect(languageButton().getAttribute('title')).toBe('Deutsch');

    languageButton().click(); // de -> cs (baked, immediate)
    expect(editor.getLanguage()).toBe('cs');

    languageButton().click(); // cs -> en
    languageButton().click(); // en -> de (already loaded, immediate)
    expect(editor.getLanguage()).toBe('de');
    expect(fetchedUrls()).toEqual(['texyla/lang/de.json']);

    editor.destroy();
  });

  it('přepnutí na jazyk bez balíčku zůstane u současného jazyka', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'cs' }));

    editor.setLanguage('de');
    await flush();

    expect(editor.getLanguage()).toBe('cs');
    expect(boldTitle()).toBe(cs['button.bold.title']);

    editor.destroy();
  });

  it('zastaralá odpověď při rychlém přepnutí za běhu se zahodí', async () => {
    const Texyla = await loadLibrary();
    const de = deferred<Response>();
    const fr = deferred<Response>();
    fetchHandler = async (url) =>
      url.includes('/fr.json') ? fr.promise : de.promise;

    const editor = Texyla.init(makeTextarea());
    editor.setLanguage('de');
    editor.setLanguage('fr');

    fr.resolve(
      jsonResponse(
        packFor('fr', { 'button.bold.title': 'Gras (**texte**)' }),
      ),
    );
    await flush();
    expect(editor.getLanguage()).toBe('fr');

    de.resolve(jsonResponse(dePack));
    await flush();

    expect(editor.getLanguage()).toBe('fr');
    expect(boldTitle()).toBe('Gras (**texte**)');

    editor.destroy();
  });

  it('seznam z data-lang-list má přednost a určuje pořadí přepínače', async () => {
    const Texyla = await loadLibrary();
    serveFiles({
      'lang/de.json': dePack,
      'lang/index.json': { format: 1, languages: ['fr'] },
    });

    const editor = Texyla.init(
      makeTextarea({
        'data-lang-switch': '1',
        'data-lang-list': 'en,de',
      }),
    );

    // cs is appended to the host's list, so the cycle is en -> de -> cs.
    languageButton().click();
    await flush();
    expect(editor.getLanguage()).toBe('de');

    languageButton().click();
    expect(editor.getLanguage()).toBe('cs');

    languageButton().click();
    expect(editor.getLanguage()).toBe('en');
    expect(fetchedUrls()).toEqual(['texyla/lang/de.json']);

    editor.destroy();
  });

  it('bez data-lang-list se seznam vezme z indexu na pozadí, bez přestavby', async () => {
    const Texyla = await loadLibrary();
    serveFiles({
      'lang/de.json': dePack,
      'lang/index.json': { format: 1, languages: ['de'] },
    });

    const editor = Texyla.init(makeTextarea({ 'data-lang-switch': '1' }));
    const toolbar = document.querySelector('.texyla-toolbar');

    expect(editor.getLanguage()).toBe('en');
    await flush();

    // The index only updated the list; the DOM was not rebuilt.
    expect(document.querySelector('.texyla-toolbar')).toBe(toolbar);
    expect(fetchedUrls()).toEqual(['texyla/lang/index.json']);

    languageButton().click(); // en -> de, from the index list
    await flush();
    expect(editor.getLanguage()).toBe('de');

    languageButton().click(); // de -> cs
    expect(editor.getLanguage()).toBe('cs');

    editor.destroy();
  });

  it('bez seznamu i indexu přepínač cykluje zapečené jazyky', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang-switch': '1' }));

    await flush(); // index 404
    expect(fetchedUrls()).toEqual(['texyla/lang/index.json']);

    languageButton().click();
    expect(editor.getLanguage()).toBe('cs');
    languageButton().click();
    expect(editor.getLanguage()).toBe('en');

    editor.destroy();
  });

  it('dvě instance sdílejí jeden fetch balíčku', async () => {
    const Texyla = await loadLibrary();
    serveFiles({ 'lang/de.json': dePack });

    const first = Texyla.init(makeTextarea({ 'data-lang': 'de' }));
    const second = Texyla.init(makeTextarea({ 'data-lang': 'de' }));
    await flush();

    expect(fetchedUrls()).toEqual(['texyla/lang/de.json']);
    expect(first.getLanguage()).toBe('de');
    expect(second.getLanguage()).toBe('de');
    expect(document.querySelectorAll('.texyla-toolbar')).toHaveLength(2);
    for (const button of document.querySelectorAll(
      '[data-button-id="bold"]',
    )) {
      expect(button.getAttribute('title')).toBe('Fettschrift (**Text**)');
    }

    first.destroy();
    second.destroy();
  });

  it('druhá instance s již načteným balíčkem se postaví hned', async () => {
    const Texyla = await loadLibrary();
    serveFiles({ 'lang/de.json': dePack });

    const first = Texyla.init(makeTextarea({ 'data-lang': 'de' }));
    await flush();
    expect(first.getLanguage()).toBe('de');

    const second = Texyla.init(makeTextarea({ 'data-lang': 'de' }));

    // No waiting: the pack is already on the page.
    expect(second.getLanguage()).toBe('de');
    expect(document.querySelectorAll('.texyla-toolbar')).toHaveLength(2);
    expect(fetchedUrls()).toEqual(['texyla/lang/de.json']);

    first.destroy();
    second.destroy();
  });
});
