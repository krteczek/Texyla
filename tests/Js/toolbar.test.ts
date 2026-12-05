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
  (globalThis as any).DOMException = (window as any).DOMException;
  vi.resetModules();
});

function makeTextarea(config: object = VALID_CONFIG): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-texyla-config', JSON.stringify(config));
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

    // Bold by měl být dostupný (phrase/strong je povoleno).
    const boldBtn = toolbar!.querySelector('[data-button-id="bold"]');
    expect(boldBtn).not.toBeNull();

    editor.destroy();
  });

  it('nedostupná tlačítka se nezobrazí', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea({
      ...VALID_CONFIG,
      allowedSyntax: [],  // nic není povoleno
    });
    const editor = Texyla.init(ta);

    const toolbar = document.querySelector('.texyla-toolbar');
    expect(toolbar).not.toBeNull();

    // Stavová tlačítka (chyby, o aplikaci) nejsou akce z button-map.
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
});