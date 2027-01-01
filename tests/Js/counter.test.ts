import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Tests for the byte counter (data-texyla-max-bytes).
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
  dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'http://localhost/',
  });
  window = dom.window as unknown as Window;
  document = window.document;
  (globalThis as any).window = window;
  (globalThis as any).document = document;
  (globalThis as any).HTMLTextAreaElement = (window as any).HTMLTextAreaElement;
  (globalThis as any).Event = (window as any).Event;
  vi.resetModules();
});

function makeTextarea(maxBytes: string | null, value = ''): HTMLTextAreaElement {
  const textarea = document.createElement('textarea');
  textarea.setAttribute('data-texyla-config', JSON.stringify(VALID_CONFIG));
  textarea.setAttribute('data-endpoint', 'http://localhost/endpoint');
  if (maxBytes !== null) {
    textarea.setAttribute('data-texyla-max-bytes', maxBytes);
  }
  textarea.value = value;
  document.body.appendChild(textarea);
  return textarea;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

function counter(): HTMLElement | null {
  return document.querySelector('.texyla-byte-counter');
}

describe('počítadlo bajtů', () => {
  it('bez limitu se nezobrazuje', async () => {
    const Texyla = await loadLibrary();
    Texyla.init(makeTextarea(null, 'text'));
    expect(counter()).toBeNull();
  });

  it('neplatný limit počítadlo nezapne', async () => {
    const Texyla = await loadLibrary();
    Texyla.init(makeTextarea('abc', 'text'));
    expect(counter()).toBeNull();
  });

  it('počítá skutečné UTF-8 bajty a zbývající místo', async () => {
    const Texyla = await loadLibrary();
    // á = 2 B, a Chinese character = 3 B, an emoji = 4 B, a = 1 B → 10 B in total.
    Texyla.init(makeTextarea('100', 'á漢🙂a'));

    const el = counter();
    expect(el).not.toBeNull();
    expect(el?.dataset.used).toBe('10');
    expect(el?.dataset.remaining).toBe('90');
    expect(el?.classList.contains('texyla-byte-counter--over')).toBe(false);
  });

  it('kombinované znaky počítá po bajtech, ne po grafémech', async () => {
    const Texyla = await loadLibrary();
    // e (1 B) + U+0301 combining acute accent (2 B) = 3 B, one grapheme.
    Texyla.init(makeTextarea('100', 'e\u0301'));

    const el = counter();
    expect(el?.dataset.used).toBe('3');
    expect(el?.dataset.remaining).toBe('97');
  });

  it('překročení limitu varuje, ale neblokuje', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea('5', 'ááá'));

    const el = counter();
    expect(el?.dataset.used).toBe('6');
    expect(el?.dataset.remaining).toBe('-1');
    expect(el?.classList.contains('texyla-byte-counter--over')).toBe(true);
    expect(editor.getValue()).toBe('ááá');
  });

  it('aktualizuje se při psaní i přes setValue', async () => {
    const Texyla = await loadLibrary();
    const textarea = makeTextarea('100', '');
    const editor = Texyla.init(textarea);

    textarea.value = 'čau';
    textarea.dispatchEvent(new (window as any).Event('input'));
    expect(counter()?.dataset.used).toBe('4');

    editor.setValue('a');
    expect(counter()?.dataset.used).toBe('1');
  });

  it('maxBytes se neposílá do požadavku na endpoint', async () => {
    const Texyla = await loadLibrary();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        version: 2,
        success: true,
        html: '<p>text</p>',
        messages: { error: [], warning: [] },
      }),
    });
    (globalThis as any).fetch = fetchMock;

    const editor = Texyla.init(makeTextarea('100', 'text'));
    editor.refreshPreview();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const body = JSON.parse(fetchMock.mock.calls[0]?.[1].body);
    expect(body.version).toBe(2);
    expect(body.texyConfig.urlPolicy).toEqual({
      linkSchemes: [],
      imageSchemes: [],
    });
    expect(body.texyConfig.htmlOutput).toBeDefined();
    expect(JSON.stringify(body)).not.toContain('maxBytes');
    expect(JSON.stringify(body)).not.toContain('100');
  });

  it('destroy počítadlo odstraní', async () => {
    const Texyla = await loadLibrary();
    const editor = Texyla.init(makeTextarea('100', 'text'));
    expect(counter()).not.toBeNull();

    editor.destroy();
    expect(counter()).toBeNull();
  });
});
