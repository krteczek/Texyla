import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/** Testy podnabídek v toolbaru. */

let dom: JSDOM;
let window: Window;
let document: Document;

const VALID_CONFIG = {
  allowedSyntax: [
    'phrase/strong',
    'list',
    'list/decimal',
    'list/roman',
    'list/alpha',
    'list/definition',
  ],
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
  (globalThis as any).MouseEvent = (window as any).MouseEvent;
  vi.resetModules();
});

function makeTextarea(): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-texyla-config', JSON.stringify(VALID_CONFIG));
  ta.setAttribute('data-endpoint', 'http://localhost/endpoint');
  document.body.appendChild(ta);
  return ta;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

function trigger(): HTMLElement {
  return document.querySelector(
    '[data-submenu="submenu.lists"]',
  ) as HTMLElement;
}

function wrapper(): HTMLElement {
  return trigger().closest('.texyla-toolbar__submenu') as HTMLElement;
}

function panel(): HTMLElement {
  return wrapper().querySelector('.texyla-toolbar__menu-panel') as HTMLElement;
}

describe('podnabídka v toolbaru', () => {
  it('položky se nesypou naplocho, ale do panelu', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    expect(trigger()).not.toBeNull();
    expect(panel().hidden).toBe(true);

    const flat = document.querySelector(
      '.texyla-toolbar > [data-button-id="list-alpha"]',
    );
    expect(flat).toBeNull();

    editor.destroy();
  });

  it('klik na šipku panel otevře', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    trigger().click();

    expect(panel().hidden).toBe(false);
    expect(trigger().getAttribute('aria-expanded')).toBe('true');

    editor.destroy();
  });

  it('výběr položky vloží syntaxi a panel zavře', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    ta.value = 'text';
    ta.selectionStart = 0;
    ta.selectionEnd = 4;

    trigger().click();
    (
      document.querySelector(
        '.texyla-toolbar__menu-item[data-button-id="list-alpha"]',
      ) as HTMLElement
    ).click();

    expect(ta.value).toBe('a) text');
    expect(panel().hidden).toBe(true);

    editor.destroy();
  });

  it('římský, abecední a definiční seznam vloží správnou syntaxi', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    const cases = [
      ['list-roman', 'I. text'],
      ['list-alpha', 'a) text'],
      ['list-definition', 'term:\n  - text'],
    ] as const;

    for (const [id, expected] of cases) {
      ta.value = 'text';
      ta.selectionStart = 0;
      ta.selectionEnd = 4;

      trigger().click();
      (
        document.querySelector(
          `.texyla-toolbar__menu-item[data-button-id="${id}"]`,
        ) as HTMLElement
      ).click();

      expect(ta.value).toBe(expected);
    }

    editor.destroy();
  });

  it('najetí myší panel otevře, odjetí ho po chvíli zavře', async () => {
    vi.useFakeTimers();
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    wrapper().dispatchEvent(new (window as any).MouseEvent('mouseenter'));
    expect(panel().hidden).toBe(false);

    wrapper().dispatchEvent(new (window as any).MouseEvent('mouseleave'));
    vi.advanceTimersByTime(300);
    expect(panel().hidden).toBe(true);

    vi.useRealTimers();
    editor.destroy();
  });

  it('ArrowDown otevře panel a přesune fokus na první položku', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    trigger().dispatchEvent(
      new (window as any).KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
      }),
    );

    expect(panel().hidden).toBe(false);
    expect(document.activeElement).toBe(
      panel().querySelector('.texyla-toolbar__menu-item'),
    );

    editor.destroy();
  });

  it('Escape panel zavře a vrátí fokus na šipku', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    trigger().click();
    panel().dispatchEvent(
      new (window as any).KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
      }),
    );

    expect(panel().hidden).toBe(true);
    expect(document.activeElement).toBe(trigger());

    editor.destroy();
  });

  it('položky s ikonou ji vykreslí', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    trigger().click();

    for (const id of ['list-alpha', 'list-definition']) {
      const item = document.querySelector(
        `.texyla-toolbar__menu-item[data-button-id="${id}"]`,
      ) as HTMLElement;

      expect(item.querySelector('img.texyla-toolbar__menu-icon'), id).not.toBeNull();
    }

    editor.destroy();
  });
});
