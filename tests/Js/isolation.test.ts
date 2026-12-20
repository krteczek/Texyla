import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Testy izolace — dvě instance nesmí ovlivnit jedna druhou.
 */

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

function makeTextarea(config: object = VALID_CONFIG): HTMLTextAreaElement {
  const textarea = document.createElement('textarea');
  textarea.setAttribute('data-texyla-config', JSON.stringify(config));
  document.body.appendChild(textarea);
  return textarea;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

describe('izolace instancí', () => {
  it('dvě instance jsou nezávislé', async () => {
    const Texyla = await loadLibrary();
    const ta1 = makeTextarea();
    const ta2 = makeTextarea();

    const e1 = Texyla.init(ta1);
    const e2 = Texyla.init(ta2);

    expect(e1).not.toBe(e2);
    expect(Texyla.getInstances().length).toBe(2);

    e1.setValue('první');
    e2.setValue('druhý');

    expect(e1.getValue()).toBe('první');
    expect(e2.getValue()).toBe('druhý');
  });

  it('destroy jedné instance neovlivní druhou', async () => {
    const Texyla = await loadLibrary();
    const ta1 = makeTextarea();
    const ta2 = makeTextarea();

    const e1 = Texyla.init(ta1);
    const e2 = Texyla.init(ta2);

    e1.destroy();

    expect(Texyla.getInstance(ta1)).toBeNull();
    expect(Texyla.getInstance(ta2)).toBe(e2);
  });

  it('getInstances vrací kopii (nelze měnit interní evidenci)', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    Texyla.init(ta);

    const list = Texyla.getInstances();
    expect(() => (list as any).push({})).toThrow();
  });

  it('destroyAll ukončí všechny instance', async () => {
    const Texyla = await loadLibrary();
    const ta1 = makeTextarea();
    const ta2 = makeTextarea();

    Texyla.init(ta1);
    Texyla.init(ta2);

    Texyla.destroyAll();

    expect(Texyla.getInstances().length).toBe(0);
  });
});