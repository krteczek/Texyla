import type { ButtonDefinition } from './button-registry.js';
import {
  getSelection,
  insertAtCursor,
  isTextareaEditable,
  replaceRange,
  replaceSelectionPreservingEdgeWhitespace,
  splitEdgeWhitespace,
  wrapSelection,
} from './selection.js';
import type { DialogManager } from './dialog.js';
import {
  buildDialogInsertion,
  dialogWrapsSelection,
  initialDialogValues,
  isBlockDialog,
} from './dialog-forms.js';

export interface ActionContext {
  textarea: HTMLTextAreaElement;
  button: ButtonDefinition;
  dialogs: DialogManager;
  translations: Record<string, string>;
  onError: (code: string, message: string) => void;
}

/**
 * Performs a button action.
 *
 * Dialogs open asynchronously; errors are reported via onError
 * so they do not end up as an unhandled exception.
 */
export function executeAction(context: ActionContext): void {
  const { textarea, button } = context;

  // A readonly/disabled textarea is not edited via the toolbar, and
  // opening a dialog to insert into it makes no sense either.
  // (The host's setValue() is unaffected – it bypasses actions.) If
  // the state changed mid-dialog, the replaceRange guard stops it.
  if (!isTextareaEditable(textarea)) {
    return;
  }

  switch (button.type) {
    case 'wrap':
      executeWrap(textarea, button);
      break;
    case 'insert':
      executeInsert(textarea, button);
      break;
    case 'dialog':
      void openDialog(context);
      break;
    default:
      throw new Error(
        `Texyla: neznámý typ akce "${(button as { type: string }).type}".`,
      );
  }
}

function executeWrap(textarea: HTMLTextAreaElement, button: ButtonDefinition): void {
  const insert = button.insert;

  if (typeof insert?.before !== 'string' || typeof insert?.after !== 'string') {
    throw new Error(
      `Texyla: tlačítko "${button.id}" nemá definováno before/after.`,
    );
  }

  wrapSelection(
    textarea,
    insert.before,
    insert.after,
    insert.placeholder ?? '',
  );
}

function executeInsert(textarea: HTMLTextAreaElement, button: ButtonDefinition): void {
  const insert = button.insert;

  if (typeof insert?.before !== 'string') {
    throw new Error(
      `Texyla: tlačítko "${button.id}" nemá definováno before.`,
    );
  }

  insertAtCursor(textarea, insert.before);
}

async function openDialog(context: ActionContext): Promise<void> {
  const { textarea, button, dialogs, translations, onError } = context;
  const definition = button.dialog;

  if (definition === undefined) {
    onError(
      'DIALOG_INVALID',
      `Texyla: tlačítko "${button.id}" nemá definici dialogu.`,
    );
    return;
  }

  const selection = getSelection(textarea);
  const block = isBlockDialog(button);
  const wrapsSelection = dialogWrapsSelection(button);

  // Inline dialogs that wrap the selection (link, acronym, span, ...) get
  // only its core: whitespace at the edges – e.g. the space a double click
  // selects after a word – stays outside the inserted syntax instead of
  // ending up inside the link text. Block dialogs keep the selection as is,
  // because leading whitespace can be significant content there.
  const initialSelection =
    wrapsSelection && !block
      ? { ...selection, text: splitEdgeWhitespace(selection.text).core }
      : selection;

  let values: Record<string, string> | null;

  try {
    values = await dialogs.open({
      title:
        translations[`dialog.${button.id}.title`] ??
        translations[button.labelKey] ??
        button.id,
      fields: definition.fields,
      labels: {
        submit: translations['dialog.submit'] ?? 'Insert',
        cancel: translations['dialog.cancel'] ?? 'Cancel',
        required: translations['dialog.required'] ?? 'Fill in the required fields.',
        singleWord:
          translations['dialog.singleWord'] ??
          'The simple link takes a single word only; for multi-word text use the wiki or Markdown link.',
      },
      translate: (key) => translations[key] ?? null,
      initial: initialDialogValues(button, initialSelection),
    });
  } catch (err) {
    onError(
      'DIALOG_ERROR',
      err instanceof Error ? err.message : String(err),
    );
    return;
  }

  if (values === null) {
    return;
  }

  const insertion = buildDialogInsertion(button, values);

  if (insertion === null) {
    onError(
      'DIALOG_INVALID',
      `Texyla: z dialogu "${button.id}" nešlo sestavit text.`,
    );
    return;
  }

  if (block) {
    insertBlock(textarea, insertion, wrapsSelection);
  } else if (wrapsSelection || button.id === 'image') {
    // The image dialog does not wrap the selection, but its syntax is
    // inline too: replacing a selection must not swallow the spaces
    // around it. Other non-wrapping dialogs keep the plain insertion.
    replaceSelectionPreservingEdgeWhitespace(textarea, insertion);
  } else {
    insertAtCursor(textarea, insertion);
  }
}

/**
 * Inserts text as a standalone block. When the dialog wraps existing text,
 * it replaces the selection; otherwise inserts at the cursor. The block is
 * always followed by a blank line and the caret lands on it, so the next
 * insertion (e.g. an image after a table) goes below the block instead of
 * into its last line. Up to two newlines already following the block are
 * consumed and re-added as that blank line, so no extra empty lines pile up.
 */
function insertBlock(
  textarea: HTMLTextAreaElement,
  text: string,
  replace: boolean,
): void {
  const start = textarea.selectionStart ?? 0;
  const end = replace ? (textarea.selectionEnd ?? start) : start;
  const value = textarea.value;

  const before = value.slice(0, start);
  const after = value.slice(end);

  const prefix =
    before === '' || before.endsWith('\n\n')
      ? ''
      : before.endsWith('\n')
        ? '\n'
        : '\n\n';
  const consumed = after.startsWith('\n\n') ? 2 : after.startsWith('\n') ? 1 : 0;

  const inserted = prefix + text + '\n\n';

  const insertedLength = replaceRange(textarea, start, end + consumed, inserted);

  const caret = start + insertedLength;
  textarea.selectionStart = caret;
  textarea.selectionEnd = caret;
  textarea.focus();
}
