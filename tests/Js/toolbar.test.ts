import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
let window: Window;
let document: Document;

const VALID_CONFIG = {
  allowedSyntax: ['phrase/strong', 'phrase/em'],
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
  (globalThis as any).DOMException = (window as any).DOMException;
  vi.resetModules();
});

function makeTextarea(config: object = VALID_CONFIG): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-texyla-config', JSON.stringify(config));
  ta.setAttribute('data-lang', 'cs');
  ta.setAttribute('data-endpoint', 'http://localhost/endpoint');
  document.body.appendChild(ta);
  return ta;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

describe('toolbar', () => {
  it('vytvoří toolbar s tlačítky', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    const toolbar = document.querySelector('.texyla-toolbar');
    expect(toolbar).not.toBeNull();

    const buttons = toolbar!.querySelectorAll('.texyla-toolbar__btn');
    expect(buttons.length).toBeGreaterThan(0);

    // Bold should be available (phrase/strong is allowed).
    const boldBtn = toolbar!.querySelector('[data-button-id="bold"]');
    expect(boldBtn).not.toBeNull();

    editor.destroy();
  });

  it('nedostupná tlačítka se nezobrazí', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: [],  // nothing is allowed
    });
    const editor = Texyla.init(ta);

    const toolbar = document.querySelector('.texyla-toolbar');
    expect(toolbar).not.toBeNull();

    // The status buttons (errors, about) are not actions from button-map.
    const buttons = toolbar!.querySelectorAll('.texyla-toolbar__btn[data-button-id]');
    expect(buttons.length).toBe(0);

    editor.destroy();
  });

  it('klik na tlačítko aplikuje akci', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);
    ta.value = 'hello';
    ta.selectionStart = 0;
    ta.selectionEnd = 5;

    const boldBtn = document.querySelector('[data-button-id="bold"]') as HTMLElement;
    expect(boldBtn).not.toBeNull();
    boldBtn.click();

    expect(ta.value).toBe('**hello**');

    editor.destroy();
  });

  it('destroy uklidí toolbar', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    expect(document.querySelector('.texyla-toolbar')).not.toBeNull();

    editor.destroy();

    expect(document.querySelector('.texyla-toolbar')).toBeNull();
    expect(document.querySelector('.texyla-wrap')).toBeNull();
  });

  it('textarea zůstane v DOM i po destroy', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    editor.destroy();

    expect(document.body.contains(ta)).toBe(true);
  });

  it('tlačítko kreslí výchozí znak z button-map', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    const glyph = document.querySelector(
      '[data-button-id="bold"] .texyla-toolbar__glyph',
    );

    expect(glyph).not.toBeNull();
    expect(glyph!.textContent).toBe('B');
    expect(glyph!.getAttribute('aria-hidden')).toBe('true');

    editor.destroy();
  });

  it('každé zapnuté tlačítko má ikonu nebo znak', async () => {
    const { getButtons } = await import('../../Texyla/Js/button-registry.js');

    const enabled = getButtons().filter((button) => button.enabled);

    expect(enabled.length).toBeGreaterThan(0);

    for (const button of enabled) {
      const hasIcon = typeof button.icon === 'string' && button.icon !== '';
      const hasGlyph = typeof button.glyph === 'string' && button.glyph !== '';

      expect(hasIcon || hasGlyph, `tlačítko ${button.id}`).toBe(true);
    }
  });

  it('když se ikona nenačte, tlačítko přepne na znak', async () => {    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    const btn = document.querySelector(
      '[data-button-id="bold"]',
    ) as HTMLElement;
    const img = btn.querySelector(
      'img.texyla-toolbar__icon',
    ) as HTMLImageElement;

    expect(img).not.toBeNull();

    img.dispatchEvent(new (window as any).Event('error'));

    expect(btn.dataset.noIcon).toBe('1');

    editor.destroy();
  });

  it('tlačítko bez ikony se označí, aby téma zobrazilo znak', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: ['phrase/strong+em'],
    });
    const editor = Texyla.init(ta);

    const btn = document.querySelector(
      '[data-button-id="bold-italic"]',
    ) as HTMLElement;

    expect(btn).not.toBeNull();
    expect(btn.dataset.noIcon).toBe('1');
    expect(btn.querySelector('.texyla-toolbar__glyph')).not.toBeNull();

    editor.destroy();
  });

  it('nadpisy jsou čtyři samostatné buňky v pořadí H1–H4', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: ['heading/underlined'],
    });
    const editor = Texyla.init(ta);

    const ids = [
      ...document.querySelectorAll(
        '.texyla-toolbar > [data-button-id]',
      ),
    ].map((element) => (element as HTMLElement).dataset.buttonId);

    expect(ids).toEqual(['h1', 'h2', 'h3', 'h4']);

    editor.destroy();
  });

  it('headingTop=2 posune nadpisy na H2–H5', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: ['heading/underlined'],
      config: { ...VALID_CONFIG.config, headingTop: 2 },
    });
    const editor = Texyla.init(ta);

    const buttons = [
      ...document.querySelectorAll('.texyla-toolbar > [data-button-id]'),
    ] as HTMLElement[];

    expect(buttons.map((button) => button.dataset.buttonId)).toEqual([
      'h1',
      'h2',
      'h3',
      'h4',
    ]);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Nadpis H2 (podtržený zápis)',
      'Nadpis H3 (podtržený zápis)',
      'Nadpis H4 (podtržený zápis)',
      'Nadpis H5 (podtržený zápis)',
    ]);
    expect(buttons[3]?.querySelector('img')?.getAttribute('src')).toContain(
      'Text heading 5.svg',
    );

    editor.destroy();
  });

  it('headingTop=3 posune nadpisy na H3–H6', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: ['heading/underlined'],
      config: { ...VALID_CONFIG.config, headingTop: 3 },
    });
    const editor = Texyla.init(ta);

    const labels = [
      ...document.querySelectorAll('.texyla-toolbar > [data-button-id]'),
    ].map((button) => button.getAttribute('aria-label'));

    expect(labels).toEqual([
      'Nadpis H3 (podtržený zápis)',
      'Nadpis H4 (podtržený zápis)',
      'Nadpis H5 (podtržený zápis)',
      'Nadpis H6 (podtržený zápis)',
    ]);

    editor.destroy();
  });

  it('headingTop=6 nechá jen H6', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: ['heading/underlined'],
      config: { ...VALID_CONFIG.config, headingTop: 6 },
    });
    const editor = Texyla.init(ta);

    const buttons = [
      ...document.querySelectorAll('.texyla-toolbar > [data-button-id]'),
    ];

    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.getAttribute('aria-label')).toBe(
      'Nadpis H6 (podtržený zápis)',
    );

    editor.destroy();
  });

  it('popisek sekce se zobrazí, když má obsah', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: ['phrase/span', 'phrase/link'],
    });
    const editor = Texyla.init(ta);

    expect(document.querySelector('.texyla-toolbar__label')?.textContent).toBe(
      'Vložit',
    );

    editor.destroy();
  });

  it('dvě instance nemají duplicitní ID panelů podnabídek', async () => {
    const Texyla = await loadLibrary();
    const config = {
      ...VALID_CONFIG,
      allowedSyntax: [
        'phrase/span',
        'list',
        'list/decimal',
        'list/alpha',
      ],
    };
    const first = Texyla.init(makeTextarea(config));
    const second = Texyla.init(makeTextarea(config));

    const ids = [
      ...document.querySelectorAll('.texyla-toolbar__menu-panel'),
    ].map((element) => element.id);

    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);

    first.destroy();
    second.destroy();
  });

  it('mapu z data-texyla-toolbar použije místo zabudované', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({ ...VALID_CONFIG, allowedSyntax: [] });
    ta.setAttribute(
      'data-texyla-toolbar',
      JSON.stringify({
        buttons: [
          {
            id: 'x',
            labelKey: 'button.bold',
            titleKey: 'button.bold.title',
            icon: null,
            glyph: 'X',
            type: 'insert',
            enabled: true,
            insert: { before: 'X' },
          },
        ],
        layout: [{ type: 'button', id: 'x' }],
      }),
    );
    const editor = Texyla.init(ta);

    const button = document.querySelector(
      '[data-button-id="x"]',
    ) as HTMLElement;
    expect(button).not.toBeNull();

    button.click();
    expect(ta.value).toBe('X');

    editor.destroy();
  });

  it('verze assetů se propíše do URL ikony i CSS tématu', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    ta.setAttribute('data-assets-version', '42');
    const editor = Texyla.init(ta);

    const img = document.querySelector(
      '[data-button-id="bold"] img.texyla-toolbar__icon',
    ) as HTMLImageElement;

    expect(img.src).toContain('?v=42');

    const link = document.querySelector(
      'link[data-texyla-theme]',
    ) as HTMLLinkElement;

    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toContain('?v=42');

    editor.destroy();
  });

  it('readonly textarea má deaktivovaná akční tlačítka, stavová ne', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    ta.value = 'hello';
    ta.readOnly = true;
    const editor = Texyla.init(ta);
    ta.selectionStart = 0;
    ta.selectionEnd = 5;

    const boldBtn = document.querySelector(
      '[data-button-id="bold"]',
    ) as HTMLButtonElement;
    expect(boldBtn.disabled).toBe(true);

    const aboutBtn = document.querySelector(
      '[data-action="about"]',
    ) as HTMLButtonElement;
    expect(aboutBtn.disabled).toBe(false);

    boldBtn.click();
    expect(ta.value).toBe('hello');

    editor.destroy();
  });

  it('odemčení readonly textarey tlačítka znovu aktivuje', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    ta.value = 'hello';
    ta.readOnly = true;
    const editor = Texyla.init(ta);

    const boldBtn = document.querySelector(
      '[data-button-id="bold"]',
    ) as HTMLButtonElement;
    expect(boldBtn.disabled).toBe(true);

    ta.readOnly = false;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(boldBtn.disabled).toBe(false);

    ta.selectionStart = 0;
    ta.selectionEnd = 5;
    boldBtn.click();
    expect(ta.value).toBe('**hello**');

    editor.destroy();
  });

  it('disabled fieldset deaktivuje tlačítka a jeho odemčení je vrátí', async () => {
    const Texyla = await loadLibrary();
    const fieldset = document.createElement('fieldset');
    fieldset.disabled = true;
    document.body.appendChild(fieldset);
    const ta = document.createElement('textarea');
    ta.setAttribute('data-texyla-config', JSON.stringify(VALID_CONFIG));
    ta.setAttribute('data-endpoint', 'http://localhost/endpoint');
    ta.value = 'hello';
    fieldset.appendChild(ta);
    const editor = Texyla.init(ta);

    const boldBtn = document.querySelector(
      '[data-button-id="bold"]',
    ) as HTMLButtonElement;
    expect(boldBtn.disabled).toBe(true);

    boldBtn.click();
    expect(ta.value).toBe('hello');

    fieldset.disabled = false;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(boldBtn.disabled).toBe(false);

    editor.destroy();
  });
});