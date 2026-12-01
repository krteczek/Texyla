/**
 * Práce s výběrem textu a kurzorem v textarea.
 *
 * Všechny metody pracují s aktuálním výběrem v dané textarea.
 * Pokud textarea není zaměřená, metody vrátí prázdný výběr nebo
 * vloží text na konec (podle kontextu).
 */

export interface SelectionRange {
  start: number;
  end: number;
  text: string;
  isEmpty: boolean;
}

/**
 * Vrátí aktuální výběr v textarea.
 */
export function getSelection(textarea: HTMLTextAreaElement): SelectionRange {
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;
  return {
    start,
    end,
    text: textarea.value.substring(start, end),
    isEmpty: start === end,
  };
}

/**
 * Nahradí výběr (nebo vloží na pozici kurzoru) novým textem.
 * Po vložení nastaví kurzor za vložený text.
 */
export function replaceSelection(
  textarea: HTMLTextAreaElement,
  text: string,
): void {
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;

  textarea.value =
    textarea.value.substring(0, start) +
    text +
    textarea.value.substring(end);

  const newPos = start + text.length;
  textarea.selectionStart = newPos;
  textarea.selectionEnd = newPos;
  textarea.focus();
}

/**
 * Obalí výběr (nebo vloží zástupný text) předponou a příponou.
 *
 * Pokud je výběr prázdný, vloží `before + placeholder + after`
 * a označí placeholder, aby ho uživatel mohl přepsat.
 *
 * Pokud výběr není prázdný, obalí ho `before + výběr + after`
 * a ponechá výběr na původním textu (bez before/after).
 */
export function wrapSelection(
  textarea: HTMLTextAreaElement,
  before: string,
  after: string,
  placeholder: string,
): void {
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;
  const selected = textarea.value.substring(start, end);

  if (selected.length === 0) {
    // Prázdný výběr — vložíme before + placeholder + after
    // a označíme placeholder, aby ho uživatel mohl přepsat.
    const inserted = before + placeholder + after;
    textarea.value =
      textarea.value.substring(0, start) +
      inserted +
      textarea.value.substring(end);

    const placeholderStart = start + before.length;
    const placeholderEnd = placeholderStart + placeholder.length;
    textarea.selectionStart = placeholderStart;
    textarea.selectionEnd = placeholderEnd;
    textarea.focus();
    return;
  }

  // Ne-prázdný výběr — obalíme ho before + výběr + after
  // a ponecháme výběr na původním textu.
  const wrapped = before + selected + after;
  textarea.value =
    textarea.value.substring(0, start) +
    wrapped +
    textarea.value.substring(end);

  // Výběr zůstane na původním textu (bez before/after).
  textarea.selectionStart = start + before.length;
  textarea.selectionEnd = start + before.length + selected.length;
  textarea.focus();
}

/**
 * Vloží text na pozici kurzoru (nebo nahradí výběr).
 * Pokud je `cursorOffset` zadán, nastaví kurzor na tuto pozici
 * relativně vůči začátku vloženého textu.
 */
export function insertAtCursor(
  textarea: HTMLTextAreaElement,
  text: string,
  cursorOffset?: number,
): void {
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;

  textarea.value =
    textarea.value.substring(0, start) +
    text +
    textarea.value.substring(end);

  const newPos = cursorOffset !== undefined
    ? start + cursorOffset
    : start + text.length;
  textarea.selectionStart = newPos;
  textarea.selectionEnd = newPos;
  textarea.focus();
}

/**
 * Vrátí aktuální pozici kurzoru.
 */
export function getCursorPosition(textarea: HTMLTextAreaElement): number {
  return textarea.selectionStart ?? 0;
}

/**
 * Nastaví pozici kurzoru.
 */
export function setCursorPosition(
  textarea: HTMLTextAreaElement,
  position: number,
): void {
  textarea.selectionStart = position;
  textarea.selectionEnd = position;
  textarea.focus();
}