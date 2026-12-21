/**
 * Working with the text selection and cursor in the textarea.
 *
 * All methods work with the current selection in the given textarea.
 * If the textarea is not focused, the methods return an empty selection or
 * insert the text at the end (depending on context).
 */

export interface SelectionRange {
  start: number;
  end: number;
  text: string;
  isEmpty: boolean;
}

/**
 * Can the user edit the textarea?
 *
 * Neither a readonly nor a disabled textarea may be edited via the toolbar.
 * `:disabled` (unlike the `disabled` property) also covers
 * disabling via an ancestor `<fieldset disabled>`, including the exception for
 * descendants of the first `<legend>`.
 */
export function isTextareaEditable(textarea: HTMLTextAreaElement): boolean {
  return !textarea.readOnly && !textarea.matches(':disabled');
}

/**
 * Returns the current selection in the textarea.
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
 * Replaces a range of text with new text so that the change can be undone
 * via the native undo history and the host application knows about it.
 *
 * `document.execCommand('insertText')` is deprecated, but it is the
 * only way to get a programmatic textarea edit into the browser's undo
 * history; it also fires the `input` event itself.
 * When it is unavailable or fails, the replacement happens via
 * `setRangeText` and the `input` event is fired manually — exactly once.
 *
 * A readonly/disabled textarea is not edited at all: execCommand fails on it
 * and the fallback would bypass the ban. `maxlength` is respected by
 * truncating the inserted text, just as with native typing or
 * pasting from the clipboard (and just as execCommand would truncate the text) –
 * so the behavior does not depend on which path happens to run.
 *
 * Returns the length of the text actually inserted (after any truncation)
 * so the caller can place the cursor or selection correctly.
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
    // At the maxlength limit there is nothing to insert; native typing in that
    // state also inserts nothing and fires no input.
    return 0;
  }

  const lengthBefore = textarea.value.length;

  // Focus may be elsewhere after a dialog; execCommand works with the
  // focused element and its selection.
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
 * Truncates the inserted text so that the resulting value does not exceed
 * maxlength. The replaced range frees up space, so the calculation uses
 * the value length after its removal.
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

  // maxlength counts UTF-16 units; the cut must not split a surrogate pair.
  const lastUnit = truncated.charCodeAt(truncated.length - 1);

  if (lastUnit >= 0xd800 && lastUnit <= 0xdbff) {
    truncated = truncated.slice(0, -1);
  }

  return truncated;
}

/**
 * Replaces the selection (or inserts at the cursor position) with new text.
 * After insertion, places the cursor after the inserted text.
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
 * Wraps the selection (or inserts placeholder text) with a prefix and suffix.
 *
 * If the selection is empty, inserts `before + placeholder + after`
 * and selects the placeholder so the user can overwrite it.
 *
 * If the selection is not empty, wraps it as `before + selection + after`
 * and keeps the selection on the original text (without before/after).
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
    // Empty selection — insert before + placeholder + after
    // and select the placeholder so the user can overwrite it.
    // With maxlength truncation, the selection stays inside the inserted text.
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

  // Non-empty selection — wrap it as before + selection + after
  // and keep the selection on the original text.
  const wrapped = before + selected + after;
  const insertedLength = replaceRange(textarea, start, end, wrapped);

  // The selection stays on the original text (without before/after); with
  // maxlength truncation, inside the text actually inserted.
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
 * Inserts text at the cursor position (or replaces the selection).
 * If `cursorOffset` is given, places the cursor at that position
 * relative to the start of the inserted text.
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
 * Returns the current cursor position.
 */
export function getCursorPosition(textarea: HTMLTextAreaElement): number {
  return textarea.selectionStart ?? 0;
}

/**
 * Sets the cursor position.
 */
export function setCursorPosition(
  textarea: HTMLTextAreaElement,
  position: number,
): void {
  textarea.selectionStart = position;
  textarea.selectionEnd = position;
  textarea.focus();
}