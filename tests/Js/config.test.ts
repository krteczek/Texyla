import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Tests for validation of the configuration from data-texyla-config.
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
describe('readConfigFromTextarea – nové bloky kontraktu V2', () => {
  it('urlPolicy a htmlOutput se načtou', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      urlPolicy: { linkSchemes: ['http', 'https'], imageSchemes: [] },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.urlPolicy.linkSchemes).toEqual(['http', 'https']);
    expect(cfg.urlPolicy.imageSchemes).toEqual([]);
    expect(cfg.htmlOutput.figureTag).toBe('figure');
    expect(cfg.config.headingBalancing).toBe('dynamic');
  });

  it('urlPolicy: prázdný seznam znamená žádné schéma, duplicity se deduplikují', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      urlPolicy: { linkSchemes: [], imageSchemes: ['https', 'http', 'https'] },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.urlPolicy.linkSchemes).toEqual([]);
    expect(cfg.urlPolicy.imageSchemes).toEqual(['http', 'https']);
  });

  it('urlPolicy: schéma mimo registr → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      urlPolicy: { linkSchemes: ['javascript', 'https'], imageSchemes: [] },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /urlPolicy\.linkSchemes/,
    );
  });

  it('urlPolicy: vzor místo seznamu → throw', () => {
    for (const linkSchemes of ['~(https?:)+$~A', '~https?:~A', null, 42]) {
      const raw = JSON.stringify({
        ...VALID_CONFIG,
        urlPolicy: { linkSchemes, imageSchemes: [] },
      });
      expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
        /urlPolicy\.linkSchemes/,
      );
    }
  });

  it('urlPolicy: tel pro obrázky není v registru → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      urlPolicy: { linkSchemes: ['tel'], imageSchemes: ['tel'] },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /urlPolicy\.imageSchemes/,
    );
  });

  it('warnings: unsupported-url-policy se načte', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      warnings: [
        {
          code: 'unsupported-url-policy',
          message: 'server text',
          option: 'linkSchemes',
          params: { option: 'linkSchemes' },
        },
      ],
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.warnings).toEqual([
      {
        code: 'unsupported-url-policy',
        message: 'server text',
        option: 'linkSchemes',
        params: { option: 'linkSchemes' },
      },
    ]);
  });

  it('urlPolicy chybí → throw', () => {
    const { urlPolicy: _ignored, ...rest } = VALID_CONFIG;
    expect(() =>
      readConfigFromTextarea(makeTextarea(JSON.stringify(rest))),
    ).toThrow(/urlPolicy/);
  });

  it('htmlOutput chybí → throw', () => {
    const { htmlOutput: _ignored, ...rest } = VALID_CONFIG;
    expect(() =>
      readConfigFromTextarea(makeTextarea(JSON.stringify(rest))),
    ).toThrow(/htmlOutput/);
  });

  it('neplatný název značky v htmlOutput → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, figureTag: 'div><script' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /figureTag/,
    );
  });

  it('neplatné headingBalancing → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, headingBalancing: 'sideways' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /headingBalancing/,
    );
  });

  it('neplatný tvar locales → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: {
        ...VALID_CONFIG.config,
        locales: { cs: { quotes: ['„', '“'] } },
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /locales/,
    );
  });

  it('prázdné mapy jako [] projdou', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, phraseTags: [] },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.htmlOutput.phraseTags).toEqual({});
  });
  it('headingTop mimo 1–6 → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, headingTop: 9 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/headingTop/);
  });

  it('locale mimo mapu locales → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, locale: 'xx' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/locale/);
  });

  it('záporné hyphenationWordLimit a baseIndent → throw (jako PHP)', () => {
    const raw1 = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, hyphenationWordLimit: -1 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw1)))
      .toThrow(/hyphenationWordLimit/);

    const raw2 = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, baseIndent: -1 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw2)))
      .toThrow(/baseIndent/);
  });

  it('baseIndent nad 100 → throw, 100 projde (jako PHP)', () => {
    const tooBig = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, baseIndent: 101 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(tooBig)))
      .toThrow(/baseIndent/);

    const atMax = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, baseIndent: 100 },
    });
    expect(readConfigFromTextarea(makeTextarea(atMax)).htmlOutput.baseIndent)
      .toBe(100);
  });

  it('hyphenationWordLimit nad 65535 → throw, 65535 projde (jako PHP)', () => {
    const tooBig = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, hyphenationWordLimit: 65536 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(tooBig)))
      .toThrow(/hyphenationWordLimit/);

    const atMax = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, hyphenationWordLimit: 65535 },
    });
    expect(
      readConfigFromTextarea(makeTextarea(atMax)).config.hyphenationWordLimit,
    ).toBe(65535);
  });

  it('lineWrap nad bezpečným celým číslem → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: {
        ...VALID_CONFIG.htmlOutput,
        lineWrap: Number.MAX_SAFE_INTEGER + 1,
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/lineWrap/);
  });

  it('objekt s číselným klíčem není seznam → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlPolicy: {
        ...VALID_CONFIG.htmlPolicy,
        allowedClasses: { 0: 'notice' },
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedClasses/);
  });

  it('emoticons v configu se ignoruje (mapa je serverová)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, emoticons: { ':-)': '★' } },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.config).not.toHaveProperty('emoticons');
  });

  it('neplatný název značky v htmlOutput → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, figureTag: 'div><script' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /figureTag/,
    );
  });

  it('neplatné headingBalancing → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, headingBalancing: 'sideways' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /headingBalancing/,
    );
  });

  it('neplatný tvar locales → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: {
        ...VALID_CONFIG.config,
        locales: { cs: { quotes: ['„', '“'] } },
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw))).toThrow(
      /locales/,
    );
  });

  it('prázdné mapy jako [] projdou', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, phraseTags: [] },
    });
    const cfg = readConfigFromTextarea(makeTextarea(raw));
    expect(cfg.htmlOutput.phraseTags).toEqual({});
  });
  it('headingTop mimo 1–6 → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, headingTop: 9 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/headingTop/);
  });

  it('locale mimo mapu locales → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, locale: 'xx' },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/locale/);
  });

  it('záporné hyphenationWordLimit a baseIndent → throw (jako PHP)', () => {
    const raw1 = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, hyphenationWordLimit: -1 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw1)))
      .toThrow(/hyphenationWordLimit/);

    const raw2 = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, baseIndent: -1 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw2)))
      .toThrow(/baseIndent/);
  });

  it('baseIndent nad 100 → throw, 100 projde (jako PHP)', () => {
    const tooBig = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, baseIndent: 101 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(tooBig)))
      .toThrow(/baseIndent/);

    const atMax = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: { ...VALID_CONFIG.htmlOutput, baseIndent: 100 },
    });
    expect(readConfigFromTextarea(makeTextarea(atMax)).htmlOutput.baseIndent)
      .toBe(100);
  });

  it('hyphenationWordLimit nad 65535 → throw, 65535 projde (jako PHP)', () => {
    const tooBig = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, hyphenationWordLimit: 65536 },
    });
    expect(() => readConfigFromTextarea(makeTextarea(tooBig)))
      .toThrow(/hyphenationWordLimit/);

    const atMax = JSON.stringify({
      ...VALID_CONFIG,
      config: { ...VALID_CONFIG.config, hyphenationWordLimit: 65535 },
    });
    expect(
      readConfigFromTextarea(makeTextarea(atMax)).config.hyphenationWordLimit,
    ).toBe(65535);
  });

  it('lineWrap nad bezpečným celým číslem → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlOutput: {
        ...VALID_CONFIG.htmlOutput,
        lineWrap: Number.MAX_SAFE_INTEGER + 1,
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/lineWrap/);
  });

  it('objekt s číselným klíčem není seznam → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlPolicy: {
        ...VALID_CONFIG.htmlPolicy,
        allowedClasses: { 0: 'notice' },
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedClasses/);
  });

  it('neplatný název značky v allowedTags → throw (jako PHP)', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlPolicy: {
        ...VALID_CONFIG.htmlPolicy,
        allowedTags: { 'div><script': true },
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedTags/);
  });

  it('atributy allowedTags jako mapa místo seznamu → throw', () => {
    const raw = JSON.stringify({
      ...VALID_CONFIG,
      htmlPolicy: {
        ...VALID_CONFIG.htmlPolicy,
        allowedTags: { a: { href: 'x' } },
      },
    });
    expect(() => readConfigFromTextarea(makeTextarea(raw)))
      .toThrow(/allowedTags/);
  });

});
