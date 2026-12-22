import { describe, it, expect } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  getAvailableLanguages,
  getButtons,
  getLayout,
  getTranslations,
  getToolbarMap,
  getAvailableButtons,
  resolveLanguage,
} from '../../Texyla/Js/button-registry.js';

describe('button-registry', () => {
  it('načte tlačítka a layout', () => {
    const map = getToolbarMap();
    expect(map.buttons.length).toBeGreaterThan(0);
    expect(map.buttons.find((b) => b.id === 'h1')).toBeDefined();
    expect(map.buttons.find((b) => b.id === 'bold')).toBeDefined();
    expect(map.layout.some((item) => item.type === 'submenu')).toBe(true);
  });

  it('načte překlady pro cs', () => {
    const t = getTranslations('cs');
    expect(t['button.bold']).toBe('Tučně');
    expect(t['toolbar.insert']).toBe('Vložit');
  });

  it('neznámý jazyk vrátí anglický slovník', () => {
    const t = getTranslations('xx');
    expect(t).toEqual(getTranslations('en'));
    expect(t['button.bold']).toBe('Bold');
  });

  it('výchozí jazyk je en a zapečené jsou cs+en', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(getAvailableLanguages()).toEqual(['cs', 'en']);
  });

  it('resolveLanguage vrátí platný externí kód, neplatný nahradí en', () => {
    expect(resolveLanguage('de')).toBe('de');
    expect(resolveLanguage(' CS ')).toBe('cs');
    expect(resolveLanguage('../../etc')).toBe('en');
    expect(resolveLanguage('en-US')).toBe('en');
    expect(resolveLanguage(null)).toBe('en');
    expect(resolveLanguage(undefined)).toBe('en');
  });

  it('getAvailableButtons filtruje podle enabled a syntaxe', () => {
    const available = getAvailableButtons(['phrase/strong', 'phrase/em']);
    const ids = available.map((b) => b.id);
    expect(ids).toContain('bold');
    expect(ids).toContain('italic');
    expect(ids).not.toContain('inserted'); // phrase/ins is not allowed
    expect(ids).not.toContain('span'); // phrase/span is not allowed
  });

  it('seznamy vyžadují základní list i konkrétní typ', () => {
    const withoutBase = getAvailableButtons(['list/decimal']).map((b) => b.id);
    expect(withoutBase).not.toContain('list-decimal');

    const withBase = getAvailableButtons(['list', 'list/decimal']).map((b) => b.id);
    expect(withBase).toContain('list-decimal');
  });

  it('blokové /-- syntaxe vyžadují blocks i konkrétní blok', () => {
    const withoutBase = getAvailableButtons(['block/code']).map((b) => b.id);
    expect(withoutBase).not.toContain('block-code');

    const withBase = getAvailableButtons(['blocks', 'block/code']).map((b) => b.id);
    expect(withBase).toContain('block-code');
  });

  it('odkaz vyžaduje phrase/span, referenční odkaz a obrázek i základní syntaxi', () => {
    // The link button inserts "text":url, which Texy only parses
    // as a link when the quoted span syntax is enabled; without
    // phrase/span the button would be dead.
    expect(getAvailableButtons(['phrase/link']).map((b) => b.id)).not.toContain(
      'link',
    );
    expect(
      getAvailableButtons(['phrase/span', 'phrase/link']).map((b) => b.id),
    ).toContain('link');

    expect(
      getAvailableButtons(['link/reference']).map((b) => b.id),
    ).not.toContain('reference-link');
    expect(
      getAvailableButtons(['phrase/link', 'link/reference']).map((b) => b.id),
    ).not.toContain('reference-link');
    expect(
      getAvailableButtons(['phrase/span', 'phrase/link', 'link/reference']).map(
        (b) => b.id,
      ),
    ).toContain('reference-link');

    expect(
      getAvailableButtons(['image/definition']).map((b) => b.id),
    ).not.toContain('image-reference');
    expect(
      getAvailableButtons(['image', 'image/definition']).map((b) => b.id),
    ).toContain('image-reference');
  });

  it('getAvailableButtons s enabledOnly=false vrátí i vypnutá', () => {
    const available = getAvailableButtons(['blocks', 'block/html'], false);
    const ids = available.map((b) => b.id);
    expect(ids).toContain('block-html'); // enabled: false, but the syntax is allowed
  });

  it('layout odkazuje jen na existující tlačítka', () => {
    const ids = new Set(getButtons().map((button) => button.id));

    for (const item of getLayout()) {
      if (item.type === 'button') {
        expect(ids.has(item.id), item.id).toBe(true);
      } else if (item.type === 'submenu') {
        for (const id of item.items) {
          expect(ids.has(id), id).toBe(true);
        }
      }
    }
  });

  it('override mapa se zvaliduje a použije', () => {
    const map = getToolbarMap({
      buttons: [
        {
          id: 'only',
          labelKey: 'button.bold',
          titleKey: 'button.bold.title',
          icon: null,
          glyph: 'X',
          type: 'insert',
          enabled: true,
          insert: { before: 'x' },
        },
      ],
      layout: [{ type: 'button', id: 'only' }],
    });

    expect(map.buttons).toHaveLength(1);
    expect(map.layout).toEqual([{ type: 'button', id: 'only' }]);
  });

  it('override mapa s neznámým odkazem se odmítne', () => {
    expect(() =>
      getToolbarMap({
        buttons: [],
        layout: [{ type: 'button', id: 'missing' }],
      }),
    ).toThrow(/neznámé tlačítko/);
  });
});
