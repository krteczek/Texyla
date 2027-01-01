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
  (globalThis as any).fetch = window.fetch;
  (globalThis as any).DOMException = (window as any).DOMException;
  vi.resetModules();
});

function makeTextarea(endpoint: string | null, config: object = VALID_CONFIG): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-texyla-config', JSON.stringify(config));
  ta.setAttribute('data-lang', 'cs');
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

function previewResponse(html: string | null) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({
      version: 2,
      success: true,
      html,
      messages: { error: [], warning: [] },
    }),
  };
}

function clickPreviewButton(): void {
  const button = document.querySelector('.texyla-preview-btn');
  expect(button).not.toBeNull();
  (button as HTMLButtonElement).click();
}

describe('refreshPreview', () => {
  it('chybějící data-endpoint → chyba v getErrors', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea(null);
    const editor = Texyla.init(ta);

    editor.clearErrors();
    editor.refreshPreview();

    const errors = editor.getErrors();
    const missing = errors.find((e: any) => e.code === 'MISSING_ENDPOINT');
    expect(missing).toBeDefined();
    expect(missing!.severity).toBe('error');
    expect(missing!.source).toBe('instance');
  });

  it('úspěšná odpověď nevyvolá chybu', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>hello</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);
    editor.setValue('hello');
    editor.refreshPreview();

    await new Promise((r) => setTimeout(r, 10));

    expect(editor.getErrors()).toEqual([]);
  });

  it('HTTP chyba → chyba v getErrors se source=endpoint', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);
    editor.refreshPreview();

    await new Promise((r) => setTimeout(r, 10));

    const errors = editor.getErrors();
    const err = errors.find((e: any) => e.code === 'ENDPOINT_HTTP_ERROR');
    expect(err).toBeDefined();
    expect(err!.source).toBe('endpoint');
    expect(err!.severity).toBe('error');
  });

  it('zastaralá odpověď se zahodí', async () => {
    const Texyla = await loadLibrary();
    let resolveFirst: any;
    let resolveSecond: any;

    globalThis.fetch = vi.fn()
      .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }))
      .mockImplementationOnce(() => new Promise((r) => { resolveSecond = r; })) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    editor.setValue('first');
    editor.refreshPreview();

    editor.setValue('second');
    editor.refreshPreview();

    resolveSecond(previewResponse('<p>second</p>'));
    await new Promise((r) => setTimeout(r, 10));

    resolveFirst(previewResponse('<p>first</p>'));
    await new Promise((r) => setTimeout(r, 10));

    expect(editor.getErrors()).toEqual([]);
    expect(document.querySelector('.texyla-preview-rendered')!.innerHTML)
      .toBe('<p>second</p>');
  });
});

describe('náhled – zobrazení', () => {
  it('tlačítko zobrazí náhled a vykreslí HTML', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);
    ta.value = 'Ahoj';

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    const panel = document.querySelector('.texyla-preview') as HTMLElement;
    const button = document.querySelector('.texyla-preview-btn') as HTMLButtonElement;

    expect(panel.hidden).toBe(false);
    expect(ta.hidden).toBe(true);
    expect(button.textContent).toBe('Editovat');
    expect(document.querySelector('.texyla-preview-rendered')!.innerHTML)
      .toBe('<p>Ahoj</p>');

    editor.destroy();
  });

  it('druhé kliknutí vrátí editor', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    const panel = document.querySelector('.texyla-preview') as HTMLElement;
    const button = document.querySelector('.texyla-preview-btn') as HTMLButtonElement;

    expect(panel.hidden).toBe(true);
    expect(ta.hidden).toBe(false);
    expect(button.textContent).toBe('Náhled');

    editor.destroy();
  });

  it('prázdné HTML zobrazí stav „žádný obsah“', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    const empty = document.querySelector('.texyla-preview .texyla-empty');
    expect(empty).not.toBeNull();
    expect(empty!.textContent).toBe('Žádný obsah');
  });

  it('vykreslený náhled nabídne zdrojové HTML', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    const details = document.querySelector('.texyla-preview-source-details');
    const source = document.querySelector('.texyla-preview-source');

    expect(details).not.toBeNull();
    expect(source).not.toBeNull();
    expect(source!.textContent).toBe('<p>Ahoj</p>');

    editor.destroy();
  });

  it('chyba serveru zobrazí hlášku v panelu a textarea zůstane', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);
    ta.value = 'Rozepsaný text';

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    const error = document.querySelector('.texyla-preview .texyla-error');
    expect(error).not.toBeNull();
    expect(ta.value).toBe('Rozepsaný text');

    editor.destroy();
  });

  it('success: false zobrazí zprávu z messages', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 400,
      text: async () => JSON.stringify({
        version: 2,
        success: false,
        html: null,
        messages: {
          error: [{ code: 'INVALID_JSON', message: 'Neplatný JSON.' }],
          warning: [],
        },
      }),
    }) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));

    const error = document.querySelector('.texyla-error');
    expect(error).not.toBeNull();
    expect(error!.textContent).toContain('Neplatný JSON.');

    expect(editor.getErrors().some((e: any) => e.code === 'INVALID_JSON')).toBe(true);
  });

  it('po destroy náhled nezasahuje do DOM', async () => {
    const Texyla = await loadLibrary();
    let resolveRequest: any;

    globalThis.fetch = vi.fn()
      .mockImplementationOnce(() => new Promise((r) => { resolveRequest = r; })) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    clickPreviewButton();
    editor.destroy();

    resolveRequest(previewResponse('<p>pozdě</p>'));
    await new Promise((r) => setTimeout(r, 10));

    expect(document.querySelector('.texyla-preview')).toBeNull();
    expect(document.body.contains(ta)).toBe(true);
    expect(ta.hidden).toBe(false);
    expect(ta.value).toBe('');
  });

  it('po destroy při náhledu obnoví původně skrytou textareu', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn()
      .mockResolvedValue(previewResponse('<p>náhled</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    ta.hidden = true;
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.hidden).toBe(true);

    editor.destroy();

    expect(document.body.contains(ta)).toBe(true);
    expect(ta.hidden).toBe(true);
  });
});

describe('náhled – required textarea', () => {
  it('náhled required dočasně odebere a návrat ho vrátí', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    ta.required = true;
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.hidden).toBe(true);
    expect(ta.required).toBe(false);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.hidden).toBe(false);
    expect(ta.required).toBe(true);

    // Opakované přepnutí se chová stejně.
    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(false);
    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(true);

    editor.destroy();
  });

  it('textarea bez required zůstane bez required', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(false);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(false);

    editor.destroy();
    expect(ta.required).toBe(false);
  });

  it('destroy během náhledu required vrátí', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    ta.required = true;
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(false);

    editor.destroy();
    expect(ta.hidden).toBe(false);
    expect(ta.required).toBe(true);
  });

  it('hostitelské vrácení required během náhledu zůstane', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue(previewResponse('<p>Ahoj</p>')) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    ta.required = true;
    const editor = Texyla.init(ta);

    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(false);

    ta.required = true;
    clickPreviewButton();
    await new Promise((r) => setTimeout(r, 10));
    expect(ta.required).toBe(true);

    editor.destroy();
  });
});

describe('náhled – načítání a zprávy', () => {
  it('během načítání jde tlačítkem zpět do editoru a požadavek se zruší', async () => {
    const Texyla = await loadLibrary();
    let fetchSignal: AbortSignal | undefined;

    globalThis.fetch = vi.fn(
      (_url: string, init: { signal: AbortSignal }) => {
        fetchSignal = init.signal;
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      },
    ) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    Texyla.init(ta);
    ta.value = 'text';

    clickPreviewButton();

    const button = document.querySelector('.texyla-preview-btn') as HTMLButtonElement;
    expect(ta.hidden).toBe(true);
    expect(button.disabled).toBe(false);

    button.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(fetchSignal?.aborted).toBe(true);
    expect(ta.hidden).toBe(false);
    const panel = document.querySelector('.texyla-preview') as HTMLElement;
    expect(panel.hidden).toBe(true);
  });

  it('opakovaný náhled neduplikuje stejné zprávy endpointu', async () => {
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        version: 2,
        success: true,
        html: '<p>hello</p>',
        messages: {
          error: [],
          warning: [{ code: 'UNKNOWN_SYNTAX', message: 'x', params: { syntax: 'a/b' } }],
        },
      }),
    }) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);

    editor.refreshPreview();
    await new Promise((r) => setTimeout(r, 10));
    editor.refreshPreview();
    await new Promise((r) => setTimeout(r, 10));

    const warnings = editor.getErrors()
      .filter((e: any) => e.code === 'UNKNOWN_SYNTAX');
    expect(warnings.length).toBe(1);
  });
});

describe('integrační tok lokalizované zprávy', () => {
  it('zpráva z endpointu (fixtura) se zobrazí lokalizovaně cs i en', async () => {
    const fixture = (await import('../fixtures/localized-message-flow.json')).default;
    const Texyla = await loadLibrary();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        version: 2,
        success: true,
        html: '<p>tucne</p>',
        messages: { error: [], warning: [fixture.expectedMessage] },
      }),
    }) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);
    editor.setValue(fixture.request.text);
    editor.refreshPreview();
    await new Promise((r) => setTimeout(r, 10));

    const errorsButton = document.querySelector(
      '[data-action="errors"]',
    ) as HTMLButtonElement;
    expect(errorsButton.hidden).toBe(false);

    errorsButton.click();
    let items = document.querySelectorAll('.texyla-errors__item');
    expect(items.length).toBe(1);
    expect(items[0]!.textContent).toContain(fixture.expectedDisplay.cs);

    // Close the dialog and switch the language; the same message is shown in English.
    (document.querySelector('.texyla-dialog__button--submit') as HTMLButtonElement).click();
    editor.setLanguage('en');
    (document.querySelector('[data-action="errors"]') as HTMLButtonElement).click();
    items = document.querySelectorAll('.texyla-errors__item');
    expect(items.length).toBe(1);
    expect(items[0]!.textContent).toContain(fixture.expectedDisplay.en);

    editor.destroy();
  });
});
