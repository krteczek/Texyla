import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { Lifecycle } from '../../Texyla/Js/lifecycle.js';

/**
 * Testy životního cyklu — idempotence init/destroy, izolace instancí.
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

describe('životní cyklus', () => {
  it('init vrátí instanci a getInstance ji najde', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();

    const editor = Texyla.init(ta);

    expect(editor).toBeDefined();
    expect(Texyla.getInstance(ta)).toBe(editor);
  });

  it('opakovaný init vrátí stejnou instanci', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();

    const first = Texyla.init(ta);
    const second = Texyla.init(ta);

    expect(second).toBe(first);
    expect(Texyla.getInstances().length).toBe(1);
  });

  it('destroy je idempotentní', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();

    const editor = Texyla.init(ta);
    editor.destroy();
    expect(() => editor.destroy()).not.toThrow();
  });

  it('init nad ne-textarea vyhodí TypeError', async () => {
    const Texyla = await loadLibrary();
    const div = document.createElement('div');

    expect(() => Texyla.init(div as any)).toThrow(TypeError);
  });

  it('setValue/getValue fungují', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();

    const editor = Texyla.init(ta);
    editor.setValue('Ahoj světe');

    expect(editor.getValue()).toBe('Ahoj světe');
    expect(ta.value).toBe('Ahoj světe');
  });

  it('destroy projde i po neúspěšné inicializaci', () => {
    const lifecycle = new Lifecycle();

    lifecycle.transitionTo('initializing');
    lifecycle.transitionTo('failed');

    expect(() => lifecycle.transitionTo('destroying')).not.toThrow();
    expect(lifecycle.is('destroying')).toBe(true);
  });
});