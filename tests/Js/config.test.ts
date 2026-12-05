import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Testy validace konfigurace z data-texyla-config.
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
  vi.resetModules();
});

function makeTextarea(raw: string | null): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  if (raw !== null) {
    ta.setAttribute('data-texyla-config', raw);
  }
  document.body.appendChild(ta);
  return ta;
}

import { readConfigFromTextarea } from '../../Texyla/Js/config.js';

describe('readConfigFromTextarea', () => {
  it('platná konfigurace projde', () => {
    const cfg = readConfigFromTextarea(makeTextarea(JSON.stringify(VALID_CONFIG)));
    expect(cfg.allowedSyntax).toEqual([]);
    expect(cfg.warnings).toEqual([]);
    expect(cfg.config.locale).toBe('cs');
  });

  it('vlastnosti navíc se ignorují', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      budouciVlastnost: true,
      config: { ...VALID_CONFIG.config, budouciNastaveni: 1 },
    });

    const cfg = readConfigFromTextarea(makeTextarea(raw));

    expect(cfg.config.locale).toBe('cs');
    expect(cfg.allowedSyntax).toEqual([]);
  });

  it('chybějící atribut → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea(null)))
      .toThrow(/chybí atribut/);
  });

  it('neplatný JSON → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea('{not json')))
      .toThrow(/neplatný JSON/);
  });

  it('kořen není objekt → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea('[]')))
      .toThrow(/musí být objekt/);
  });

  it('allowedSyntax chybí → throw', () => {
    const raw = JSON.stringify({
      warnings: [],
      config: VALID_CONFIG.config,
      htmlPolicy: VALID_CONFIG.htmlPolicy,
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedSyntax/);
  });

  it('allowedSyntax není pole → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      allowedSyntax: 'x',
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedSyntax/);
  });

  it('allowedSyntax obsahuje ne-string → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      allowedSyntax: ['phrase/strong', 42],
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedSyntax\[1\]/);
  });

  it('allowedSyntax obsahuje neznámou syntaxi → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      allowedSyntax: ['phrase/neexistuje'],
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/neznámou syntaxi/);
  });

  it('allowedSyntax obsahuje duplicitní syntaxi → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      allowedSyntax: ['phrase/strong', 'phrase/strong'],
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/duplicitní/);
  });

  it('warnings chybí → throw', () => {
    const raw = JSON.stringify({
      allowedSyntax: [],
      config: VALID_CONFIG.config,
      htmlPolicy: VALID_CONFIG.htmlPolicy,
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/warnings/);
  });

  it('warnings neplatný code → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      warnings: [{ code: 'wrong', message: 'x', syntax: 'y' }],
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/warnings\[0\]\.code/);
  });

  it('warnings prázdné → projde', () => {
    const cfg = readConfigFromTextarea(makeTextarea(JSON.stringify(VALID_CONFIG)));
    expect(cfg.warnings).toEqual([]);
  });

  it('config chybí → throw', () => {
    const raw = JSON.stringify({
      allowedSyntax: [],
      warnings: [],
      htmlPolicy: VALID_CONFIG.htmlPolicy,
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/config/);
  });

  it('config.typography není boolean → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, typography: 'yes' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/typography/);
  });

  it('htmlPolicy chybí → throw', () => {
    const raw = JSON.stringify({
      allowedSyntax: [],
      warnings: [],
      config: VALID_CONFIG.config,
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/htmlPolicy/);
  });

  it('allowedTags: [] se převede na {}', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlPolicy: {
        allowedTags: [],
        allowedClasses: false,
        allowedStyles: false,
      },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.htmlPolicy.allowedTags).toEqual({});
  });
});