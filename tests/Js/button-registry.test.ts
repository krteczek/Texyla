import { describe, it, expect } from 'vitest';
import {
  getButtons,
  getGroups,
  getMenus,
  getTranslations,
  getAvailableButtons,
} from '../../Texyla/Js/button-registry.js';

describe('button-registry', () => {
  it('načte tlačítka', () => {
    const buttons = getButtons();
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.find((b) => b.id === 'bold')).toBeDefined();
  });

  it('načte skupiny', () => {
    const groups = getGroups();
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.find((g) => g.id === 'format')).toBeDefined();
  });

  it('načte menu', () => {
    const menus = getMenus();
    expect(menus.length).toBeGreaterThan(0);
    expect(menus.find((m) => m.id === 'more-format')).toBeDefined();
  });

  it('načte překlady pro cs', () => {
    const t = getTranslations('cs');
    expect(t['button.bold']).toBe('Tučně');
  });

  it('neznámý jazyk vrátí prázdný objekt', () => {
    const t = getTranslations('xx');
    expect(t).toEqual({});
  });

  it('getAvailableButtons filtruje podle enabled a syntaxe', () => {
    const available = getAvailableButtons(['phrase/strong', 'phrase/em']);
    const ids = available.map((b) => b.id);
    expect(ids).toContain('bold');
    expect(ids).toContain('italic');
    expect(ids).not.toContain('inserted'); // phrase/ins není povoleno
    expect(ids).not.toContain('span');     // phrase/span není povoleno
  });

  it('getAvailableButtons nabídne span a seznamy, když jsou syntaxe povolené', () => {
    const available = getAvailableButtons([
      'phrase/span',
      'list/roman',
      'list/alpha',
      'list/definition',
    ]);
    const ids = available.map((b) => b.id);
    expect(ids).toContain('span');
    expect(ids).toContain('list-roman');
    expect(ids).toContain('list-alpha');
    expect(ids).toContain('list-definition');
  });

  it('getAvailableButtons s enabledOnly=false vrátí i vypnutá', () => {
    const available = getAvailableButtons(['block/html'], false);
    const ids = available.map((b) => b.id);
    expect(ids).toContain('block-html'); // enabled: false, ale syntaxe povolená
  });
});