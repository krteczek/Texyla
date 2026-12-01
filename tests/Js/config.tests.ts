import { describe, it, expect } from 'vitest';
import { readConfigFromTextarea } from '../../Texyla/Js/config.js';

function makeTextarea(raw: string | null): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  if (raw !== null) {
    ta.setAttribute('data-texyla-config', raw);
  }
  return ta;
}

const VALID = JSON.stringify({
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
});

describe('readConfigFromTextarea', () => {
  it('platná konfigurace projde', () => {
    const cfg = readConfigFromTextarea(makeTextarea(VALID));
    expect(cfg.allowedSyntax).toEqual(['phrase/strong', 'phrase/em']);
    expect(cfg.warnings).toEqual([]);
    expect(cfg.config.locale).toBe('cs');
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
    expect(() => readConfigFromTextarea(makeTextarea(JSON.stringify({}))))
      .toThrow(/allowedSyntax/);
  });

  it('allowedSyntax není pole → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea(JSON.stringify({
      allowedSyntax: 'x',
      config: {},
      htmlPolicy: {},
    }))))
      .toThrow(/allowedSyntax/);
  });

  it('allowedSyntax obsahuje ne-string → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea(JSON.stringify({
      allowedSyntax: ['ok', 42],
      config: {},
      htmlPolicy: {},
    }))))
      .toThrow(/allowedSyntax\[1\]/);
  });

  it('warnings chybí → []', () => {
    const raw = JSON.stringify({
      allowedSyntax: [],
      config: {
        locale: 'cs', typography: true, hyphenation: false,
        hyphenationWordLimit: 0, headingTop: 1, headingIds: true,
        headingIdPrefix: '', mergeLines: true,
      },
      htmlPolicy: { allowedTags: false, allowedClasses: false, allowedStyles: false },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.warnings).toEqual([]);
  });

  it('config chybí → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea(JSON.stringify({
      allowedSyntax: [],
      htmlPolicy: {},
    }))))
      .toThrow(/config/);
  });

  it('config.typography není boolean → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea(JSON.stringify({
      allowedSyntax: [],
      config: { locale: 'cs', typography: 'yes', hyphenation: false,
        hyphenationWordLimit: 0, headingTop: 1, headingIds: true,
        headingIdPrefix: '', mergeLines: true },
      htmlPolicy: { allowedTags: false, allowedClasses: false, allowedStyles: false },
    }))))
      .toThrow(/typography/);
  });

  it('htmlPolicy chybí → throw', () => {
    expect(() => readConfigFromTextarea(makeTextarea(JSON.stringify({
      allowedSyntax: [],
      config: { locale: 'cs', typography: true, hyphenation: false,
        hyphenationWordLimit: 0, headingTop: 1, headingIds: true,
        headingIdPrefix: '', mergeLines: true },
    }))))
      .toThrow(/htmlPolicy/);
  });
});