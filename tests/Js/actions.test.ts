import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Testy provádění akcí (wrap, insert, dialog).
 */

let dom: JSDOM;
let window: Window;
let document: Document;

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

function makeTextarea(value: string = '', start: number = 0, end: number = 0): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.value = value;
  document.body.appendChild(ta);
  ta.selectionStart = start;
  ta.selectionEnd = end;
  return ta;
}

import { executeAction } from '../../Texyla/Js/actions.js';
import type { ButtonDefinition } from '../../Texyla/Js/button-registry.js';

function makeButton(overrides: Partial<ButtonDefinition>): ButtonDefinition {
  return {
    id: 'test',
    labelKey: 'test',
    titleKey: 'test',
    icon: null,
    group: 'format',
    menu: null,
    type: 'wrap',
    enabled: true,
    ...overrides,
  };
}

describe('executeAction', () => {
  describe('wrap', () => {
    it('obalí neprázdný výběr', () => {
      const ta = makeTextarea('hello world', 0, 5);
      const button = makeButton({
        type: 'wrap',
        insert: { before: '**', after: '**', placeholder: 'text' },
      });

      executeAction({ textarea: ta, button });

      expect(ta.value).toBe('**hello** world');
      expect(ta.selectionStart).toBe(2);
      expect(ta.selectionEnd).toBe(7);
    });

    it('vloží placeholder při prázdném výběru', () => {
      const ta = makeTextarea('', 0, 0);
      const button = makeButton({
        type: 'wrap',
        insert: { before: '**', after: '**', placeholder: 'text' },
      });

      executeAction({ textarea: ta, button });

      expect(ta.value).toBe('**text**');
      expect(ta.selectionStart).toBe(2);
      expect(ta.selectionEnd).toBe(6);
    });

    it('vyhodí chybu, když chybí before/after', () => {
      const ta = makeTextarea('hello', 0, 5);
      const button = makeButton({
        type: 'wrap',
        insert: { before: '**' }, // chybí after
      });

      expect(() => executeAction({ textarea: ta, button })).toThrow(/before\/after/);
    });
  });

  describe('insert', () => {
    it('vloží text na pozici kurzoru', () => {
      const ta = makeTextarea('hello', 5, 5);
      const button = makeButton({
        type: 'insert',
        insert: { before: '\n---\n' },
      });

      executeAction({ textarea: ta, button });

      expect(ta.value).toBe('hello\n---\n');
      expect(ta.selectionStart).toBe(10);
    });

    it('vyhodí chybu, když chybí before', () => {
      const ta = makeTextarea('hello', 0, 0);
      const button = makeButton({
        type: 'insert',
        insert: {},
      });

      expect(() => executeAction({ textarea: ta, button })).toThrow(/before/);
    });
  });

  describe('dialog', () => {
    it('vyhodí chybu (zatím neimplementováno)', () => {
      const ta = makeTextarea('hello', 0, 5);
      const button = makeButton({
        type: 'dialog',
        insert: { template: '"{text}":{url}' },
      });

      expect(() => executeAction({ textarea: ta, button })).toThrow(/dialog/);
    });
  });

  describe('neznámý typ', () => {
    it('vyhodí chybu', () => {
      const ta = makeTextarea('hello', 0, 5);
      const button = makeButton({
        type: 'unknown' as any,
      });

      expect(() => executeAction({ textarea: ta, button })).toThrow(/neznámý typ/);
    });
  });
});