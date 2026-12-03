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
  },
  htmlPolicy: {
    allowedTags: false,
    allowedClasses: false,
    allowedStyles: false,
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
  (globalThis as any).fetch = window.fetch;
  vi.resetModules();
});

function makeTextarea(endpoint: string | null, config: object = VALID_CONFIG): HTMLTextAreaElement {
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
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        version: 1,
        success: true,
        html: '<p>hello</p>',
        errors: [],
        warnings: [],
      }),
    }) as any;

    const ta = makeTextarea('http://localhost/endpoint');
    const editor = Texyla.init(ta);
    editor.setValue('hello');
    editor.refreshPreview();

    // Počkat na dokončení async operace.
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

    // Dokončíme druhý požadavek jako první.
    resolveSecond({
      ok: true,
      json: async () => ({ version: 1, success: true, html: '<p>second</p>', errors: [], warnings: [] }),
    });
    await new Promise((r) => setTimeout(r, 10));

    // Dokončíme první požadavek jako druhý — měl by se zahodit.
    resolveFirst({
      ok: true,
      json: async () => ({ version: 1, success: true, html: '<p>first</p>', errors: [], warnings: [] }),
    });
    await new Promise((r) => setTimeout(r, 10));

    expect(editor.getErrors()).toEqual([]);
  });
});