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

    const buttons = toolbar!.querySelectorAll('.texyla-button');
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

    const buttons = toolbar!.querySelectorAll('.texyla-button');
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
    expect(document.querySelector('.texyla-wrapper')).toBeNull();
  });

  it('textarea zůstane v DOM i po destroy', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    editor.destroy();

    expect(document.body.contains(ta)).toBe(true);
  });
});