import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let window: Window;
let document: Document;

beforeEach(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
  window = dom.window as unknown as Window;
  document = window.document;
  (globalThis as any).window = window;
  (globalThis as any).document = document;
  (globalThis as any).HTMLTextAreaElement = (window as any).HTMLTextAreaElement;
  vi.resetModules();
});

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

const VALID_CONFIG = JSON.stringify({
  allowedSyntax: ['phrase/strong'],
  warnings: [],
  config: {
    locale: 'cs', typography: true, hyphenation: false,
    hyphenationWordLimit: 0, headingTop: 1, headingIds: true,
    headingIdPrefix: '', mergeLines: true,
    headingBalancing: 'dynamic',
    headingMoreMeansHigher: true,
    locales: { cs: { quotes: ['„', '“', '‚', '‘'] } },
    emoticons: {},
  },
  htmlPolicy: { allowedTags: false, allowedClasses: false, allowedStyles: false },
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
});

function makeTextarea(config: string | null): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  if (config !== null) {
    ta.setAttribute('data-texyla-config', config);
  }
  document.body.appendChild(ta);
  return ta;
}

describe('Library.init s konfigurací', () => {
  it('platná konfigurace → instance vznikne', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea(VALID_CONFIG);
    const editor = Texyla.init(ta);
    expect(editor).toBeDefined();
    expect(Texyla.getInstance(ta)).toBe(editor);
  });

  it('chybějící konfigurace → throw, evidence prázdná', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea(null);
    expect(() => Texyla.init(ta)).toThrow(/data-texyla-config/);
    expect(Texyla.getInstance(ta)).toBeNull();
    expect(Texyla.getInstances().length).toBe(0);
  });

  it('neplatný JSON → throw, evidence prázdná', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea('{not json');
    expect(() => Texyla.init(ta)).toThrow(/JSON/);
    expect(Texyla.getInstance(ta)).toBeNull();
    expect(Texyla.getInstances().length).toBe(0);
  });

  it('initAll: jedna neplatná, druhá platná → druhá vznikne', async () => {
    const Texyla = await loadLibrary();
    makeTextarea(null);                    // neplatná
    const ok = makeTextarea(VALID_CONFIG); // platná
    const created = Texyla.initAll(document);
    expect(created.length).toBe(1);
    expect(Texyla.getInstance(ok)).not.toBeNull();
  });
});