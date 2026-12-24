import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Tests for working with the text selection.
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
  isTextareaEditable,
  replaceRange,
  replaceSelection,
  replaceSelectionPreservingEdgeWhitespace,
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

    it('mezera na konci výběru zůstane za uzavírací značkou', () => {
      // Double-clicking a word commonly selects the following space too.
      const text = 'Sed ut perspiciatis unde omnis iste natus error';
      const start = text.indexOf('omnis');
      const ta = makeTextarea(text, start, start + 'omnis '.length);

      wrapSelection(ta, '//', '//', 'text');

      expect(ta.value).toBe(
        'Sed ut perspiciatis unde //omnis// iste natus error',
      );
      expect(ta.selectionStart).toBe(start + 2);
      expect(ta.selectionEnd).toBe(start + 2 + 'omnis'.length);
    });

    it('bez mezery za výběrem žádnou nepřidá (konec textu i řádku)', () => {
      const atEnd = makeTextarea('unde omnis', 5, 10);
      wrapSelection(atEnd, '//', '//', 'text');
      expect(atEnd.value).toBe('unde //omnis//');

      const atLineEnd = makeTextarea('unde omnis\niste', 5, 10);
      wrapSelection(atLineEnd, '//', '//', 'text');
      expect(atLineEnd.value).toBe('unde //omnis//\niste');
    });

    it('bílé znaky na začátku výběru zůstanou před značkou', () => {
      const ta = makeTextarea('unde  omnis iste', 4, 11);
      wrapSelection(ta, '**', '**', 'text');
      expect(ta.value).toBe('unde  **omnis** iste');
      expect(ta.selectionStart).toBe(8);
      expect(ta.selectionEnd).toBe(13);
    });

    it('bílé znaky na obou krajích zůstanou vně značek', () => {
      const ta = makeTextarea('unde \t omnis \t iste', 4, 14);
      wrapSelection(ta, '**', '**', 'text');
      expect(ta.value).toBe('unde \t **omnis** \t iste');
      expect(ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0))
        .toBe('omnis');
    });

    it('výběr jen z bílých znaků vloží placeholder před ně', () => {
      const ta = makeTextarea('unde   iste', 4, 7);
      wrapSelection(ta, '**', '**', 'text');
      expect(ta.value).toBe('unde**text**   iste');
      expect(ta.selectionStart).toBe(6);
      expect(ta.selectionEnd).toBe(10);
    });

    it('víceřádkový výběr: krajní zalomení vně, vnitřní uvnitř', () => {
      const text = 'before\n\nfoo\nbar\n\nafter';
      const start = text.indexOf('\n\nfoo');
      const end = text.indexOf('after');
      const ta = makeTextarea(text, start, end);

      wrapSelection(ta, '**', '**', 'text');

      expect(ta.value).toBe('before\n\n**foo\nbar**\n\nafter');
      expect(ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0))
        .toBe('foo\nbar');
    });

    it('předponová akce zachová odsazení i koncovou mezeru', () => {
      const ta = makeTextarea('  item next', 0, 7);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('  - item next');
      expect(ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0))
        .toBe('item');
    });

    it('seznam z první věty bloku: odrážka bez zalomení navíc', () => {
      const text = 'První věta. Druhá věta.';
      const ta = makeTextarea(text, 0, 'První věta.'.length);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('- První věta. Druhá věta.');
      expect(ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0))
        .toBe('První věta.');
    });

    it('seznam z věty uvnitř bloku: enter před odrážku i za položku', () => {
      const text = 'První věta. Druhá věta. Třetí věta.';
      const start = text.indexOf('Druhá');
      const ta = makeTextarea(text, start, start + 'Druhá věta.'.length);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('První věta.\n- Druhá věta.\nTřetí věta.');
      expect(ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0))
        .toBe('Druhá věta.');
    });

    it('seznam z poslední věty bloku: enter jen před odrážku', () => {
      const text = 'První věta. Druhá věta.';
      const start = text.indexOf('Druhá');
      const ta = makeTextarea(text, start, text.length);
      wrapSelection(ta, '1. ', '', 'item');
      expect(ta.value).toBe('První věta.\n1. Druhá věta.');
    });

    it('seznam z věty uvnitř bloku s mezerami ve výběru', () => {
      const text = 'První věta. Druhá věta. Třetí věta.';
      const start = text.indexOf(' Druhá');
      const end = text.indexOf('Třetí');
      const ta = makeTextarea(text, start, end);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('První věta.\n- Druhá věta.\nTřetí věta.');
    });

    it('seznam bez výběru uprostřed bloku vloží položku na vlastní řádek', () => {
      const text = 'První věta. Druhá věta.';
      const cursor = text.indexOf('Druhá');
      const ta = makeTextarea(text, cursor, cursor);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('První věta.\n- item\nDruhá věta.');
      expect(ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0))
        .toBe('item');
    });

    it('seznam z víceřádkového výběru uvnitř bloku', () => {
      const text = 'Úvod. První řádek\ndruhý řádek. Závěr.';
      const start = text.indexOf('První');
      const end = text.indexOf(' Závěr');
      const ta = makeTextarea(text, start, end);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('Úvod.\n- První řádek\ndruhý řádek.\nZávěr.');
    });

    it('seznam na začátku řádku uvnitř textu zalomení nepřidává', () => {
      const text = 'První odstavec.\n\nDruhá věta. Třetí věta.';
      const start = text.indexOf('Druhá');
      const ta = makeTextarea(text, start, start + 'Druhá věta.'.length);
      wrapSelection(ta, '- ', '', 'item');
      expect(ta.value).toBe('První odstavec.\n\n- Druhá věta. Třetí věta.');
    });
  });

  describe('replaceSelectionPreservingEdgeWhitespace', () => {
    it('krajní mezery zůstanou kolem vložené syntaxe', () => {
      const ta = makeTextarea('unde omnis iste', 4, 11);
      replaceSelectionPreservingEdgeWhitespace(ta, '"omnis":https://example.com');
      expect(ta.value).toBe('unde "omnis":https://example.com iste');
      // Cursor after the inserted syntax, before the trailing space.
      expect(ta.selectionStart).toBe(4 + 1 + '"omnis":https://example.com'.length);
      expect(ta.selectionEnd).toBe(ta.selectionStart);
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

  describe('událost input', () => {
    it('replaceSelection vyšle právě jednu událost input (fallback)', () => {
      const ta = makeTextarea('hello world', 0, 5);
      const events: Event[] = [];
      document.addEventListener('input', (e) => events.push(e));

      replaceSelection(ta, 'ahoj');

      expect(ta.value).toBe('ahoj world');
      expect(events.length).toBe(1);
      expect(events[0]!.target).toBe(ta);
    });

    it('wrapSelection a insertAtCursor vyšlou událost input', () => {
      const ta = makeTextarea('hello', 0, 5);
      let count = 0;
      ta.addEventListener('input', () => count++);

      wrapSelection(ta, '**', '**', 'text');
      insertAtCursor(ta, '!');

      expect(count).toBe(2);
    });

    it('execCommand cesta událost input neduplikuje', () => {
      const ta = makeTextarea('hello world', 0, 5);
      let count = 0;
      ta.addEventListener('input', () => count++);

      // Browser simulation: insertText replaces the selection and fires input.
      (document as any).execCommand = vi.fn(
        (command: string, _ui: boolean, text: string) => {
          expect(command).toBe('insertText');
          ta.setRangeText(
            text,
            ta.selectionStart ?? 0,
            ta.selectionEnd ?? 0,
            'end',
          );
          ta.dispatchEvent(new (window as any).Event('input', { bubbles: true }));
          return true;
        },
      );

      replaceSelection(ta, 'ahoj');

      expect((document as any).execCommand).toHaveBeenCalledTimes(1);
      expect(ta.value).toBe('ahoj world');
      expect(count).toBe(1);
    });

    it('selhání execCommand spadne na fallback s jednou událostí', () => {
      const ta = makeTextarea('hello world', 0, 5);
      let count = 0;
      ta.addEventListener('input', () => count++);
      (document as any).execCommand = vi.fn(() => false);

      replaceSelection(ta, 'ahoj');

      expect(ta.value).toBe('ahoj world');
      expect(count).toBe(1);
    });
  });

  describe('readonly / disabled', () => {
    it('readonly textarea se neupravuje a nevyšle input', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.readOnly = true;
      let count = 0;
      ta.addEventListener('input', () => count++);

      expect(isTextareaEditable(ta)).toBe(false);
      replaceSelection(ta, 'ahoj');
      wrapSelection(ta, '**', '**', 'text');
      insertAtCursor(ta, '!');
      expect(replaceRange(ta, 0, 5, 'ahoj')).toBe(0);

      expect(ta.value).toBe('hello');
      expect(count).toBe(0);
    });

    it('readonly textarea ani nezkusí execCommand', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.readOnly = true;
      (document as any).execCommand = vi.fn(() => true);

      replaceSelection(ta, 'ahoj');

      expect((document as any).execCommand).not.toHaveBeenCalled();
      expect(ta.value).toBe('hello');
    });

    it('disabled textarea se neupravuje a nevyšle input', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.disabled = true;
      let count = 0;
      ta.addEventListener('input', () => count++);

      expect(isTextareaEditable(ta)).toBe(false);
      replaceSelection(ta, 'ahoj');

      expect(ta.value).toBe('hello');
      expect(count).toBe(0);
    });

    it('disabled fieldset deaktivuje textareu, legend je výjimka', () => {
      const fieldset = document.createElement('fieldset');
      fieldset.disabled = true;
      const legend = document.createElement('legend');
      const inLegend = document.createElement('textarea');
      inLegend.value = 'hello';
      legend.appendChild(inLegend);
      const inFieldset = document.createElement('textarea');
      inFieldset.value = 'hello';
      fieldset.appendChild(legend);
      fieldset.appendChild(inFieldset);
      document.body.appendChild(fieldset);
      inFieldset.selectionStart = 0;
      inFieldset.selectionEnd = 5;
      inLegend.selectionStart = 0;
      inLegend.selectionEnd = 5;

      expect(isTextareaEditable(inFieldset)).toBe(false);
      replaceSelection(inFieldset, 'ahoj');
      expect(inFieldset.value).toBe('hello');

      // A descendant of the first legend remains editable according to HTML.
      expect(isTextareaEditable(inLegend)).toBe(true);
      replaceSelection(inLegend, 'ahoj');
      expect(inLegend.value).toBe('ahoj');
    });
  });

  describe('maxlength', () => {
    it('vkládaný text ořízne na limit a vyšle jeden input', () => {
      const ta = makeTextarea('hello', 5, 5);
      ta.maxLength = 7;
      let count = 0;
      ta.addEventListener('input', () => count++);

      insertAtCursor(ta, ' world');

      expect(ta.value).toBe('hello w');
      expect(ta.selectionStart).toBe(7);
      expect(count).toBe(1);
    });

    it('na limitu nic nevloží a nevyšle input', () => {
      const ta = makeTextarea('hello', 5, 5);
      ta.maxLength = 5;
      let count = 0;
      ta.addEventListener('input', () => count++);

      insertAtCursor(ta, '!');

      expect(ta.value).toBe('hello');
      expect(count).toBe(0);
    });

    it('nahrazovaný výběr místo uvolňuje', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.maxLength = 5;

      replaceSelection(ta, 'ahoj!!');

      expect(ta.value).toBe('ahoj!');
      expect(ta.selectionStart).toBe(5);
    });

    it('wrap ořízne a výběr drží uvnitř vloženého textu', () => {
      const ta = makeTextarea('hello', 0, 5);
      ta.maxLength = 7;

      wrapSelection(ta, '**', '**', 'text');

      expect(ta.value).toBe('**hello');
      expect(ta.selectionStart).toBe(2);
      expect(ta.selectionEnd).toBe(7);
    });

    it('řez nerozdělí surrogate pár', () => {
      const ta = makeTextarea('', 0, 0);
      ta.maxLength = 1;
      let count = 0;
      ta.addEventListener('input', () => count++);

      insertAtCursor(ta, '😀');

      expect(ta.value).toBe('');
      expect(count).toBe(0);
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