import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/** Tests for the toolbar status elements: errors and the "About Texyla" dialog. */

let dom: JSDOM;
let window: Window;
let document: Document;

const BASE_CONFIG = {
  allowedSyntax: [] as string[],
  warnings: [] as Array<{ code: string; message: string; syntax: string }>,
  config: {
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

beforeEach(() => {
  dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
    url: 'http://localhost/',
  });
  window = dom.window as unknown as Window;
  document = window.document;
  (globalThis as any).window = window;
  (globalThis as any).document = document;
  (globalThis as any).HTMLTextAreaElement = (window as any).HTMLTextAreaElement;
  (globalThis as any).Event = (window as any).Event;
  (globalThis as any).KeyboardEvent = (window as any).KeyboardEvent;
  vi.resetModules();
});

function makeTextarea(
  warnings: typeof BASE_CONFIG.warnings,
  theme: string = 'classic',
  lang: string = 'cs',
): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-lang', lang);
  ta.setAttribute(
    'data-texyla-config',
    JSON.stringify({ ...BASE_CONFIG, warnings }),
  );
  ta.setAttribute('data-endpoint', 'http://localhost/endpoint');
  ta.setAttribute('data-theme', theme);
  document.body.appendChild(ta);
  return ta;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

function errorsButton(): HTMLButtonElement {
  return document.querySelector(
    '[data-action="errors"]',
  ) as HTMLButtonElement;
}

function aboutButton(): HTMLButtonElement {
  return document.querySelector(
    '[data-action="about"]',
  ) as HTMLButtonElement;
}

describe('tlačítko chyb', () => {
  it('bez chyb je skryté', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea([]);
    const editor = Texyla.init(ta);

    expect(errorsButton().hidden).toBe(true);

    editor.destroy();
  });

  it('s chybou se zobrazí a ukáže počet', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea([
      { code: 'unknown-syntax', message: 'Neznámá syntaxe.', syntax: 'x' },
    ]);
    const editor = Texyla.init(ta);

    expect(errorsButton().hidden).toBe(false);
    expect(
      errorsButton().querySelector('.texyla-toolbar__badge')?.textContent,
    ).toBe('1');

    editor.destroy();
  });

  it('klik otevře seznam chyb s přeloženým varováním', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea([
      { code: 'unknown-syntax', message: 'Neznámá syntaxe.', syntax: 'x' },
    ]);
    const editor = Texyla.init(ta);

    errorsButton().click();

    const items = document.querySelectorAll('.texyla-errors__item');

    expect(items.length).toBe(1);
    expect(items[0]!.textContent).toContain('unknown-syntax');
    // The warning is translated by code and the syntax name is filled in.
    expect(items[0]!.textContent).toContain('Syntaxe „x“ je povolena');

    editor.destroy();
  });

  it('u varování serverového stropu nabídne odkaz na dokumentaci', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea([]));

    editor.addError(
      'SERVER_RESTRICTED_HTML_POLICY',
      'Server omezil HTML výstup.',
      'warning',
      'endpoint',
      undefined,
      { option: 'allowedTags' },
    );
    errorsButton().click();

    const link = document.querySelector('.texyla-errors__help a');

    expect(link).not.toBeNull();
    expect(link?.textContent).toBe('Jak funguje serverový strop');
    expect(link?.getAttribute('href')).toBe(
      'https://texyla.krteczek.cz/dokumentace/security.html#serverovy-strop',
    );
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener');

    editor.destroy();
  });

  it.each(['classic', 'light', 'modern'])(
    'téma %s používá místo znaku ⚠ SVG trojúhelník',
    async (theme) => {
      const Texyla = await loadLibrary();
      const editor = Texyla.init(makeTextarea([], theme));

      const icon = errorsButton().querySelector('img.texyla-toolbar__icon');

      expect(icon).not.toBeNull();
      expect(icon?.getAttribute('src')).toContain('icons-svg/Error.svg');

      editor.destroy();
    },
  );

  it('u běžné chyby se odkaz na dokumentaci nezobrazí', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea([]));

    editor.addError('custom-code', 'Vlastní zpráva.');
    errorsButton().click();

    expect(document.querySelector('.texyla-errors__help')).toBeNull();

    editor.destroy();
  });

  it('kód bez překladu zobrazí původní text zprávy', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea([]));

    editor.addError('custom-code', 'Vlastní zpráva.');
    errorsButton().click();

    const items = document.querySelectorAll('.texyla-errors__item');

    expect(items.length).toBe(1);
    expect(items[0]!.textContent).toContain('custom-code');
    expect(items[0]!.textContent).toContain('Vlastní zpráva.');

    editor.destroy();
  });
});

describe('dialog o aplikaci', () => {
  it.each([
    ['cs', 'https://texyla.krteczek.cz/dokumentace/'],
    ['en', 'https://texyla.krteczek.cz/en/docs/'],
  ])(
    'tlačítko s logem otevře dialog s odkazy v jazyce %s',
    async (lang, base) => {
      const Texyla = await loadLibrary();
      const ta = makeTextarea([], 'classic', lang);
      const editor = Texyla.init(ta);

      expect(aboutButton()).not.toBeNull();
      expect(
        aboutButton().querySelector('.texyla-toolbar__logo'),
      ).not.toBeNull();

      aboutButton().click();

      expect(document.querySelector('.texyla-about')).not.toBeNull();

      const links = document.querySelectorAll('.texyla-about__links a');
      expect(
        [...links].map((link) => link.getAttribute('href')),
      ).toEqual([
        `${base}editor.html`,
        `${base}api.html`,
        `${base}configuration.html`,
        `${base}json-contract.html`,
        `${base}security.html`,
      ]);

      const website = document.querySelector(
        '.texyla-about__website a',
      ) as HTMLAnchorElement;

      expect(website.getAttribute('href')).toBe('https://texyla.krteczek.cz');

      editor.destroy();
    },
  );

  it('anglický editor odkazuje na anglický serverový strop', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea([], 'classic', 'en'));

    editor.addError(
      'SERVER_RESTRICTED_HTML_POLICY',
      'Server omezil HTML výstup.',
      'warning',
      'endpoint',
      undefined,
      { option: 'allowedTags' },
    );
    errorsButton().click();

    const link = document.querySelector('.texyla-errors__help a');

    expect(link?.getAttribute('href')).toBe(
      'https://texyla.krteczek.cz/en/docs/security.html#server-ceiling',
    );

    editor.destroy();
  });
});
