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

export interface EdgeWhitespaceSplit {
  leading: string;
  core: string;
  trailing: string;
}

/**
 * Splits whitespace at the edges of a selection from its content.
 *
 * A double click commonly selects the word together with the following
 * space. That space belongs between words, not inside formatting markers,
 * so wrap actions keep it outside. A whitespace-only selection has no core;
 * all of it counts as trailing whitespace, leaving room for a placeholder
 * or inserted syntax before it.
 */
export function splitEdgeWhitespace(text: string): EdgeWhitespaceSplit {
  let start = 0;
  while (start < text.length && /\s/.test(text[start] ?? '')) {
    start++;
  }

  let end = text.length;
  while (end > start && /\s/.test(text[end - 1] ?? '')) {
    end--;
  }

  if (start === end) {
    return { leading: '', core: '', trailing: text };
  }

  return {
    leading: text.substring(0, start),
    core: text.substring(start, end),
    trailing: text.substring(end),
  };
}

/**
 * Replaces the selection core with new text, keeping whitespace at the
 * selection edges outside the inserted syntax. The cursor ends after the
 * inserted text, before any trailing whitespace.
 */
export function replaceSelectionPreservingEdgeWhitespace(
  textarea: HTMLTextAreaElement,
  text: string,
): void {
  if (!isTextareaEditable(textarea)) {
    return;
  }

  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? 0;
  const { leading, trailing } = splitEdgeWhitespace(
    textarea.value.substring(start, end),
  );

  const inserted = leading + text + trailing;
  const insertedLength = replaceRange(textarea, start, end, inserted);

  const newPos = Math.min(
    start + leading.length + text.length,
    start + insertedLength,
  );
  textarea.selectionStart = newPos;
  textarea.selectionEnd = newPos;
  textarea.focus();
}

/**
 * Wraps the selection (or inserts placeholder text) with a prefix and suffix.
 *
 * Whitespace at the selection edges stays outside the markers:
 * selecting `word ` and applying italics gives `//word// `, not `//word //`.
 *
 * If the selection is empty or whitespace only, inserts
 * `before + placeholder + after` before any selected whitespace
 * and selects the placeholder so the user can overwrite it.
 *
 * Otherwise wraps the selection core as `before + core + after`
 * and keeps the selection on the core (without before/after).
 *
 * Prefix-only actions (`after` empty: lists, blockquote) put a block
 * marker that Texy only recognizes at the start of a line. When the
 * selection starts mid-line — a sentence inside a paragraph — a line
 * break is inserted before the marker and, if text continues on the
 * same line after the selection, also after the item, so the following
 * sentence does not become part of the item. The spaces that separated
 * the sentence from its neighbours are consumed by the breaks.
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
  const value = textarea.value;
  const { leading, core, trailing } = splitEdgeWhitespace(
    value.substring(start, end),
  );

  // Prefix-only actions (lists, blockquote) need the marker at the start
  // of a line. Mid-line, split the paragraph around the item instead of
  // dropping the marker inline, where Texy would not recognize it.
  let rangeStart = start;
  let rangeEnd = end;
  let prefixBreak = '';
  let suffixBreak = '';

  if (after === '') {
    const coreStart = start + leading.length;
    const lineStart = value.lastIndexOf('\n', coreStart - 1) + 1;

    if (value.substring(lineStart, coreStart).trim() !== '') {
      prefixBreak = '\n';

      // The spaces separating the sentence from the previous one are
      // replaced by the break, not kept in front of it.
      while (
        rangeStart > lineStart &&
        (value[rangeStart - 1] === ' ' || value[rangeStart - 1] === '\t')
      ) {
        rangeStart--;
      }

      // If text continues on the same line after the item, separate it
      // with a break too, or it would become part of the item.
      const coreEnd = coreStart + core.length;
      let next = coreEnd;
      while (value[next] === ' ' || value[next] === '\t') {
        next++;
      }
      if (next < value.length && value[next] !== '\n') {
        suffixBreak = '\n';
        rangeEnd = Math.max(rangeEnd, next);
      }
    }
  }

  const head = prefixBreak === '' ? leading : prefixBreak;
  const tail = suffixBreak === '' ? trailing : suffixBreak;

  if (core.length === 0) {
    // Empty or whitespace-only selection — insert before + placeholder + after
    // and select the placeholder so the user can overwrite it.
    // With maxlength truncation, the selection stays inside the inserted text.
    const inserted = head + before + placeholder + after + tail;
    const insertedLength = replaceRange(textarea, rangeStart, rangeEnd, inserted);

    const placeholderStart = Math.min(
      rangeStart + head.length + before.length,
      rangeStart + insertedLength,
    );
    const placeholderEnd = Math.min(
      placeholderStart + placeholder.length,
      rangeStart + insertedLength,
    );
    textarea.selectionStart = placeholderStart;
    textarea.selectionEnd = placeholderEnd;
    textarea.focus();
    return;
  }

  // Wrap the core tightly and keep the selection on it. The whole range is
  // replaced in one replaceRange call, so native undo sees a single edit.
  const wrapped = head + before + core + after + tail;
  const insertedLength = replaceRange(textarea, rangeStart, rangeEnd, wrapped);

  // With maxlength truncation, the selection stays inside the inserted text.
  const selectionStart = Math.min(
    rangeStart + head.length + before.length,
    rangeStart + insertedLength,
  );
  textarea.selectionStart = selectionStart;
  textarea.selectionEnd = Math.min(
    selectionStart + core.length,
    rangeStart + insertedLength,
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