import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Testy práce s výběrem textu.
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

import {
  getSelection,
  replaceSelection,
  wrapSelection,
  insertAtCursor,
  getCursorPosition,
  setCursorPosition,
} from '../../Texyla/Js/selection.js';

describe('selection', () => {
  describe('getSelection', () => {
    it('vrátí prázdný výběr', () => {
      const ta = makeTextarea('hello', 2, 2);
      const sel = getSelection(ta);
      expect(sel.start).toBe(2);
      expect(sel.end).toBe(2);
      expect(sel.text).toBe('');
      expect(sel.isEmpty).toBe(true);
    });

    it('vrátí neprázdný výběr', () => {
      const ta = makeTextarea('hello world', 0, 5);
      const sel = getSelection(ta);
      expect(sel.text).toBe('hello');
      expect(sel.isEmpty).toBe(false);
    });
  });

  describe('replaceSelection', () => {
    it('nahradí výběr', () => {
      const ta = makeTextarea('hello world', 0, 5);
      replaceSelection(ta, 'ahoj');
      expect(ta.value).toBe('ahoj world');
      expect(ta.selectionStart).toBe(4);
      expect(ta.selectionEnd).toBe(4);
    });

    it('vloží na pozici kurzoru', () => {
      const ta = makeTextarea('hello', 5, 5);
      replaceSelection(ta, ' world');
      expect(ta.value).toBe('hello world');
      expect(ta.selectionStart).toBe(11);
    });
  });

  describe('wrapSelection', () => {
    it('obalí neprázdný výběr', () => {
      const ta = makeTextarea('hello world', 0, 5);
      wrapSelection(ta, '**', '**', 'text');
      expect(ta.value).toBe('**hello** world');
      expect(ta.selectionStart).toBe(2);
      expect(ta.selectionEnd).toBe(7);
    });

    it('vloží placeholder při prázdném výběru', () => {
      const ta = makeTextarea('', 0, 0);
      wrapSelection(ta, '**', '**', 'text');
      expect(ta.value).toBe('**text**');
      expect(ta.selectionStart).toBe(2);
      expect(ta.selectionEnd).toBe(6);
    });
  });

  describe('insertAtCursor', () => {
    it('vloží text na pozici kurzoru', () => {
      const ta = makeTextarea('hello', 5, 5);
      insertAtCursor(ta, ' world');
      expect(ta.value).toBe('hello world');
      expect(ta.selectionStart).toBe(11);
    });

    it('vloží text s cursorOffset', () => {
      const ta = makeTextarea('', 0, 0);
      insertAtCursor(ta, '**text**', 2);
      expect(ta.value).toBe('**text**');
      expect(ta.selectionStart).toBe(2);
    });
  });

  describe('getCursorPosition / setCursorPosition', () => {
    it('vrátí a nastaví pozici kurzoru', () => {
      const ta = makeTextarea('hello', 0, 0);
      expect(getCursorPosition(ta)).toBe(0);
      setCursorPosition(ta, 3);
      expect(getCursorPosition(ta)).toBe(3);
    });
  });
});