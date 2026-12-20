import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import translations from '../../Texyla/config/translations.json';

let dom: JSDOM;
let window: Window;
let document: Document;

const VALID_CONFIG = {
  allowedSyntax: ['phrase/strong', 'phrase/em'],
  warnings: [],
  config: {
    // Typografické locale Texy. S jazykem editoru nesouvisí.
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
    emoticons: {},
  },
  htmlPolicy: {
    allowedTags: false,
    allowedClasses: false,
    allowedStyles: false,
  },
  urlPolicy: { linkPattern: null, imagePattern: null },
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

    // chybí {syntax}
    expect(localizeMessage('en', 'UNKNOWN_SYNTAX', 'server text', {})).toBe(
      'server text',
    );
    // neznámá varianta a žádný obecný překlad
    expect(
      localizeMessage('en', 'INVALID_TEXY_CONFIG_VALUE', 'server text', {
        reason: 'neexistuje',
      }),
    ).toBe('server text');
    // neznámý kód
    expect(localizeMessage('en', 'NEEXISTUJE', 'server text', {})).toBe(
      'server text',
    );
  });

  it('každý jazyk má stejné klíče a zástupné znaky', () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

    for (const key of Object.keys(cs).filter((k) => k.startsWith('message.'))) {
      expect(en[key], key).toBeDefined();
      expect(placeholders(en[key]!), key).toEqual(placeholders(cs[key]!));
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
  it('bez data-lang se použije výchozí jazyk', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea());

    expect(editor.getLanguage()).toBe('cs');
    expect(boldTitle()).toBe(cs['button.bold.title']);

    editor.destroy();
  });

  it('data-lang vybere jazyk nezávisle na config.locale', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'en' }));

    expect(editor.getLanguage()).toBe('en');
    expect(boldTitle()).toBe(en['button.bold.title']);

    editor.destroy();
  });

  it('neznámý jazyk spadne na výchozí', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'xx' }));

    expect(editor.getLanguage()).toBe('cs');

    editor.destroy();
  });

  it('setLanguage přestaví toolbar a nechá obsah textarey', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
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

  it('setLanguage s neznámým jazykem nic nezmění', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea());

    editor.setLanguage('xx');

    expect(editor.getLanguage()).toBe('cs');

    editor.destroy();
  });

  it('tlačítko jazyka je jen s data-lang-switch', async () => {
    const Texyla = await loadLibrary();
    const without = Texyla.init(makeTextarea());

    expect(document.querySelector('[data-action="language"]')).toBeNull();

    without.destroy();

    const editor = Texyla.init(makeTextarea({ 'data-lang-switch': '1' }));

    expect(document.querySelector('[data-action="language"]')).not.toBeNull();

    editor.destroy();
  });

  it('classic zobrazuje u jazyka vlajku a po přepnutí ji vymění', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(
      makeTextarea({ 'data-theme': 'classic', 'data-lang-switch': '1' }),
    );

    const flag = () =>
      document.querySelector(
        '[data-action="language"] img.texyla-toolbar__icon',
      ) as HTMLImageElement | null;

    expect(flag()?.getAttribute('src')).toContain('flags/cs.svg');

    (document.querySelector('[data-action="language"]') as HTMLElement).click();

    expect(flag()?.getAttribute('src')).toContain('flags/en.svg');

    editor.destroy();
  });

  it('kliknutí na tlačítko jazyka přepne jazyk', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang-switch': '1' }));

    const button = () =>
      document.querySelector('[data-action="language"]') as HTMLElement;

    expect(button().textContent).toBe('CS');

    button().click();

    expect(editor.getLanguage()).toBe('en');
    expect(button().textContent).toBe('EN');
    expect(button().getAttribute('title')).toBe(en['language.switch']);

    button().click();

    expect(editor.getLanguage()).toBe('cs');

    editor.destroy();
  });

  it('chyba se v dialogu zobrazí přeložená podle kódu', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea({ 'data-lang': 'en' }));

    editor.addError('REQUEST_TOO_LARGE', 'Vstup je příliš dlouhý.');
    (document.querySelector('[data-action="errors"]') as HTMLElement).click();

    const text = document.body.textContent ?? '';
    expect(text).toContain(en['message.REQUEST_TOO_LARGE']);

    // Uložená chyba zůstává beze změny.
    expect(editor.getErrors()[0]?.message).toBe('Vstup je příliš dlouhý.');

    editor.destroy();
  });

  it('překlady existují pro všechny jazyky stejně', () => {
    const keys = (lang: string) => Object.keys(t[lang] ?? {}).sort();

    expect(keys('cs')).toEqual(keys('en'));
    expect(keys('cs').length).toBeGreaterThan(0);
  });
});
