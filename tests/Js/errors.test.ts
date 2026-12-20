import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
let window: Window;
let document: Document;

const VALID_CONFIG = {
  allowedSyntax: [] as string[],
  warnings: [],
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

beforeEach(() => {
  dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'http://localhost/',
  });
  window = dom.window as unknown as Window;
  document = window.document;
  (globalThis as any).window = window;
  (globalThis as any).document = document;
  (globalThis as any).HTMLTextAreaElement = (window as any).HTMLTextAreaElement;
  vi.resetModules();
});

function makeTextarea(config: object = VALID_CONFIG, endpoint: string | null = 'http://localhost/endpoint'): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-texyla-config', JSON.stringify(config));
  if (endpoint !== null) {
    ta.setAttribute('data-endpoint', endpoint);
  }
  document.body.appendChild(ta);
  return ta;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

describe('chyby a varování', () => {
  it('instance má prázdný seznam chyb po inicializaci', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    expect(editor.getErrors()).toEqual([]);
  });

  it('warnings z PHP se převedou na chyby instance', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      warnings: [
        {
          code: 'unknown-syntax',
          message: 'Testovací varování.',
          syntax: 'blog/mention',
        },
      ],
    });
    const editor = Texyla.init(ta);

    const errors = editor.getErrors();
    expect(errors.length).toBe(1);
    expect(errors[0]!.code).toBe('unknown-syntax');
    expect(errors[0]!.severity).toBe('warning');
    expect(errors[0]!.message).toBe('Testovací varování.');
  });

  it('addError přidá chybu', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    editor.addError('TEST_ERROR', 'Testovací chyba.', 'error');

    const errors = editor.getErrors();
    expect(errors.length).toBe(1);
    expect(errors[0]!.code).toBe('TEST_ERROR');
    expect(errors[0]!.severity).toBe('error');
  });

  it('clearErrors vymaže chyby', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    editor.addError('TEST_ERROR', 'Testovací chyba.');
    editor.clearErrors();

    expect(editor.getErrors()).toEqual([]);
  });

  it('getErrors vrací kopii (nelze měnit interní seznam)', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    editor.addError('TEST_ERROR', 'Testovací chyba.');
    const errors = editor.getErrors();
    expect(() => (errors as any).push({})).toThrow();
  });

    it('initAll uloží chybu do globálního seznamu', async () => {
        const Texyla = await loadLibrary();

        // Neplatná textarea — má data-texyla-config, ale neplatný JSON.
        const bad = document.createElement('textarea');
        bad.setAttribute('data-texyla-config', '{not json');
        document.body.appendChild(bad);

        // Platná textarea.
        const good = makeTextarea();

        Texyla.initAll(document);

        const globalErrors = Texyla.getGlobalErrors();
        expect(globalErrors.length).toBe(1);
        expect(globalErrors[0]!.code).toBe('INIT_FAILED');
        expect(globalErrors[0]!.element).toBe(bad);
        expect(Texyla.getInstance(good)).not.toBeNull();
        expect(Texyla.getInstance(bad)).toBeNull();
    });

    it('clearGlobalErrors vymaže globální chyby', async () => {
        const Texyla = await loadLibrary();

        const bad = document.createElement('textarea');
        bad.setAttribute('data-texyla-config', '{not json');
        document.body.appendChild(bad);

        Texyla.initAll(document);
        expect(Texyla.getGlobalErrors().length).toBe(1);

        Texyla.clearGlobalErrors();
        expect(Texyla.getGlobalErrors().length).toBe(0);
    });
});