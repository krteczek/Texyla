import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Tests for performing actions (wrap, insert, dialog).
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
import { DialogManager } from '../../Texyla/Js/dialog.js';
import type { ButtonDefinition } from '../../Texyla/Js/button-registry.js';

function makeButton(overrides: Partial<ButtonDefinition>): ButtonDefinition {
  return {
    id: 'test',
    labelKey: 'test',
    titleKey: 'test',
    icon: null,
    type: 'wrap',
    enabled: true,
    ...overrides,
  };
}

function makeContext(
  textarea: HTMLTextAreaElement,
  button: ButtonDefinition,
): Parameters<typeof executeAction>[0] {
  return {
    textarea,
    button,
    dialogs: new DialogManager(document.createElement('div')),
    translations: {},
    onError: vi.fn(),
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

      executeAction(makeContext(ta, button));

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

      executeAction(makeContext(ta, button));

      expect(ta.value).toBe('**text**');
      expect(ta.selectionStart).toBe(2);
      expect(ta.selectionEnd).toBe(6);
    });

    it('vyhodí chybu, když chybí before/after', () => {
      const ta = makeTextarea('hello', 0, 5);
      const button = makeButton({
        type: 'wrap',
        insert: { before: '**' }, // after is missing
      });

      expect(() => executeAction(makeContext(ta, button))).toThrow(/before\/after/);
    });
  });

  describe('insert', () => {
    it('vloží text na pozici kurzoru', () => {
      const ta = makeTextarea('hello', 5, 5);
      const button = makeButton({
        type: 'insert',
        insert: { before: '\n---\n' },
      });

      executeAction(makeContext(ta, button));

      expect(ta.value).toBe('hello\n---\n');
      expect(ta.selectionStart).toBe(10);
    });

    it('vyhodí chybu, když chybí before', () => {
      const ta = makeTextarea('hello', 0, 0);
      const button = makeButton({
        type: 'insert',
        insert: {},
      });

      expect(() => executeAction(makeContext(ta, button))).toThrow(/before/);
    });
  });

  describe('dialog', () => {
    it('odkaz: mezera za slovem zůstane za syntaxí odkazu', async () => {
      const text = 'unde omnis iste';
      const start = text.indexOf('omnis');
      const ta = makeTextarea(text, start, start + 'omnis '.length);
      const button = makeButton({
        id: 'link',
        type: 'dialog',
        insert: { template: '"{text}":{url}' },
        dialog: {
          id: 'link',
          fields: [
            { name: 'text', type: 'text' as const },
            { name: 'url', type: 'url' as const },
          ],
        },
      });
      let initial: Record<string, string> | undefined;
      const context = {
        ...makeContext(ta, button),
        dialogs: {
          open: async (options: { initial: Record<string, string> }) => {
            initial = options.initial;
            return { text: 'omnis', url: 'https://example.com' };
          },
        } as unknown as DialogManager,
      };

      executeAction(context);
      await Promise.resolve();
      await Promise.resolve();

      // The dialog is prefilled without the trailing space, and the space
      // ends up after the link syntax, not inside the link text.
      expect(initial?.text).toBe('omnis');
      expect(ta.value).toBe('unde "omnis":https://example.com iste');
    });

    it('obrázek: mezery kolem výběru se neztratí', async () => {
      const ta = makeTextarea('unde omnis iste', 4, 11);
      const button = makeButton({
        id: 'image',
        type: 'dialog',
        dialog: {
          id: 'image',
          fields: [
            { name: 'url', type: 'url' as const },
            { name: 'alt', type: 'text' as const },
            { name: 'align', type: 'select' as const },
          ],
        },
      });
      const context = {
        ...makeContext(ta, button),
        dialogs: {
          open: async () => ({
            url: 'https://example.com/i.png',
            alt: '',
            align: '',
          }),
        } as unknown as DialogManager,
      };

      executeAction(context);
      await Promise.resolve();
      await Promise.resolve();

      expect(ta.value).toBe('unde [* https://example.com/i.png *] iste');
    });

    it('tlačítko bez definice dialogu ohlásí chybu', () => {
      const ta = makeTextarea('hello', 0, 5);
      const button = makeButton({ type: 'dialog' });
      const onError = vi.fn();
      const context = { ...makeContext(ta, button), onError };

      executeAction(context);

      expect(onError).toHaveBeenCalledWith(
        'DIALOG_INVALID',
        expect.any(String),
      );
      expect(ta.value).toBe('hello');
    });
  });

  describe('readonly / disabled', () => {
    it('readonly textarea wrap ani insert neupraví', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.readOnly = true;
      let count = 0;
      ta.addEventListener('input', () => count++);

      executeAction(makeContext(ta, makeButton({
        type: 'wrap',
        insert: { before: '**', after: '**', placeholder: 'text' },
      })));
      executeAction(makeContext(ta, makeButton({
        type: 'insert',
        insert: { before: '!' },
      })));

      expect(ta.value).toBe('hello');
      expect(count).toBe(0);
    });

    it('disabled textarea (i přes fieldset) se neupraví', () => {
      const fieldset = document.createElement('fieldset');
      fieldset.disabled = true;
      document.body.appendChild(fieldset);
      const ta = document.createElement('textarea');
      ta.value = 'hello';
      fieldset.appendChild(ta);
      ta.selectionStart = 0;
      ta.selectionEnd = 5;

      executeAction(makeContext(ta, makeButton({
        type: 'wrap',
        insert: { before: '**', after: '**', placeholder: 'text' },
      })));

      expect(ta.value).toBe('hello');
    });

    it('pro readonly textareu se dialog ani neotevře', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.readOnly = true;
      const container = document.createElement('div');
      document.body.appendChild(container);
      const context = {
        ...makeContext(ta, makeButton({
          type: 'dialog',
          dialog: {
            id: 'test',
            fields: [{ name: 'text', type: 'text' as const }],
          },
        })),
        dialogs: new DialogManager(container),
      };

      executeAction(context);

      expect(context.dialogs.isOpen()).toBe(false);
      expect(container.querySelector('.texyla-dialog')).toBeNull();
      expect(ta.value).toBe('hello');
    });
  });

  describe('neznámý typ', () => {
    it('vyhodí chybu', () => {
      const ta = makeTextarea('hello', 0, 5);
      const button = makeButton({
        type: 'unknown' as any,
      });

      expect(() => executeAction(makeContext(ta, button))).toThrow(/neznámý typ/);
    });
  });
});