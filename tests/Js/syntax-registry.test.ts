import { describe, it, expect, beforeEach } from 'vitest';
import {
  getValidSyntaxKeys,
  resetValidSyntaxKeysCache,
} from '../../Texyla/Js/syntax-registry.js';

describe('syntax-registry', () => {
  beforeEach(() => {
    resetValidSyntaxKeysCache();
  });

  it('vrátí seznam platných syntaxí', () => {
    const keys = getValidSyntaxKeys();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys).toContain('phrase/strong');
    expect(keys).toContain('phrase/em');
    expect(keys).toContain('phrase/code');
    expect(keys).toContain('heading/underlined');
    expect(keys).toContain('heading/surrounded');
  });

  it('výsledek je plochý seznam řetězců', () => {
    const keys = getValidSyntaxKeys();
    for (const k of keys) {
      expect(typeof k).toBe('string');
    }
  });

  it('cache vrací stejnou referenci', () => {
    const a = getValidSyntaxKeys();
    const b = getValidSyntaxKeys();
    expect(a).toBe(b);
  });
});