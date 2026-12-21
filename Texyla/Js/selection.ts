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
 * Může uživatel textarea upravovat?
 *
 * Readonly ani disabled textarea se přes toolbar upravovat nesmí.
 * `:disabled` (na rozdíl od vlastnosti `disabled`) postihuje i
 * deaktivaci přes předka `<fieldset disabled>`, včetně výjimky pro
 * potomky prvního `<legend>`.
 */
export function isTextareaEditable(textarea: HTMLTextAreaElement): boolean {
  return !textarea.readOnly && !textarea.matches(':disabled');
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
 * Nahradí rozsah textu novým textem tak, aby změna šla vrátit
 * přes nativní undo historii a hostitelská aplikace o ní věděla.
 *
 * `document.execCommand('insertText')` je sice deprecated, ale je to
 * jediný způsob, jak programovou úpravu textarey dostat do undo
 * historie prohlížeče; zároveň sám vysílá událost `input`.
 * Když není k dispozici nebo selže, náhrada proběhne přes
 * `setRangeText` a událost `input` se vyšle ručně — právě jednou.
 *
 * Readonly/disabled textarea se neupravuje vůbec: execCommand na ní
 * selže a fallback by zákaz obešel. `maxlength` se respektuje
 * oříznutím vkládaného textu, stejně jako při nativním psaní či
 * vkládání ze schránky (a stejně, jako by text ořízl execCommand) –
 * chování tak nezávisí na tom, která cesta zrovna proběhne.
 *
 * Vrací délku skutečně vloženého textu (po případném oříznutí),
 * aby volající mohl správně umístit kurzor či výběr.
 */
export function replaceRange(
  textarea: HTMLTextAreaElement,
  start: number,
  end: number,
  text: string,
): number {
  if (!isTextareaEditable(textarea)) {
    return 0;
  }

  const effectiveText = truncateToMaxLength(textarea, start, end, text);

  if (effectiveText === '' && text !== '' && start === end) {
    // Na limitu maxlength není co vložit; nativní psaní v tom stavu
    // také nic nevloží a nevyšle input.
    return 0;
  }

  const lengthBefore = textarea.value.length;

  // Fokus může být po dialogu jinde; execCommand pracuje
  // s zaměřeným prvkem a jeho výběrem.
  textarea.focus();
  textarea.selectionStart = start;
  textarea.selectionEnd = end;

  let inputFired = false;
  const markInputFired = (): void => {
    inputFired = true;
  };
  textarea.addEventListener('input', markInputFired);

  let inserted = false;
  const doc = textarea.ownerDocument;

  if (effectiveText !== '' && typeof doc.execCommand === 'function') {
    try {
      inserted = doc.execCommand('insertText', false, effectiveText);
    } catch {
      inserted = false;
    }
  }

  if (!inserted) {
    if (typeof textarea.setRangeText === 'function') {
      textarea.setRangeText(effectiveText, start, end, 'end');
    } else {
      textarea.value =
        textarea.value.substring(0, start) +
        effectiveText +
        textarea.value.substring(end);
    }
  }

  textarea.removeEventListener('input', markInputFired);

  if (!inputFired) {
    const view = doc.defaultView;
    const InputEventCtor = view?.InputEvent;

    textarea.dispatchEvent(
      InputEventCtor !== undefined
        ? new InputEventCtor('input', {
            bubbles: true,
            inputType: 'insertText',
            data: effectiveText,
          })
        : new Event('input', { bubbles: true }),
    );
  }

  return textarea.value.length - (lengthBefore - (end - start));
}

/**
 * Ořízne vkládaný text tak, aby výsledná hodnota nepřekročila
 * maxlength. Nahrazovaný rozsah místo uvolňuje, takže se počítá
 * s délkou hodnoty po jeho odstranění.
 */
function truncateToMaxLength(
  textarea: HTMLTextAreaElement,
  start: number,
  end: number,
  text: string,
): string {
  const maxLength = textarea.maxLength;

  if (maxLength < 0) {
    return text;
  }

  const room = maxLength - (textarea.value.length - (end - start));

  if (room >= text.length) {
    return text;
  }

  if (room <= 0) {
    return '';
  }

  let truncated = text.slice(0, room);

  // maxlength počítá jednotky UTF-16; řez nesmí rozdělit surrogate pár.
  const lastUnit = truncated.charCodeAt(truncated.length - 1);

  if (lastUnit >= 0xd800 && lastUnit <= 0xdbff) {
    truncated = truncated.slice(0, -1);
  }

  return truncated;
}

/**
 * Nahradí výběr (nebo vloží na pozici kurzoru) novým textem.
 * Po vložení nastaví kurzor za vložený text.
 */
export function replaceSelection(
  textarea: HTMLTextAreaElement,
  text: string,
): void {
  if (!isTextareaEditable(textarea)) {
    return;
  }

  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;

  const insertedLength = replaceRange(textarea, start, end, text);

  const newPos = start + insertedLength;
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
  if (!isTextareaEditable(textarea)) {
    return;
  }

  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;
  const selected = textarea.value.substring(start, end);

  if (selected.length === 0) {
    // Prázdný výběr — vložíme before + placeholder + after
    // a označíme placeholder, aby ho uživatel mohl přepsat.
    // Při oříznutí maxlength se výběr drží uvnitř vloženého textu.
    const inserted = before + placeholder + after;
    const insertedLength = replaceRange(textarea, start, end, inserted);

    const placeholderStart = Math.min(
      start + before.length,
      start + insertedLength,
    );
    const placeholderEnd = Math.min(
      placeholderStart + placeholder.length,
      start + insertedLength,
    );
    textarea.selectionStart = placeholderStart;
    textarea.selectionEnd = placeholderEnd;
    textarea.focus();
    return;
  }

  // Ne-prázdný výběr — obalíme ho before + výběr + after
  // a ponecháme výběr na původním textu.
  const wrapped = before + selected + after;
  const insertedLength = replaceRange(textarea, start, end, wrapped);

  // Výběr zůstane na původním textu (bez before/after), při oříznutí
  // maxlength uvnitř skutečně vloženého textu.
  const selectionStart = Math.min(
    start + before.length,
    start + insertedLength,
  );
  textarea.selectionStart = selectionStart;
  textarea.selectionEnd = Math.min(
    selectionStart + selected.length,
    start + insertedLength,
  );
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
  if (!isTextareaEditable(textarea)) {
    return;
  }

  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;

  const insertedLength = replaceRange(textarea, start, end, text);

  const offset = Math.min(cursorOffset ?? insertedLength, insertedLength);
  const newPos = start + offset;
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