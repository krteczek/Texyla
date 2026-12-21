import type { ButtonDefinition } from './button-registry.js';
import {
  getSelection,
  insertAtCursor,
  isTextareaEditable,
  replaceRange,
  replaceSelection,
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
      },
      translate: (key) => translations[key] ?? null,
      initial: initialDialogValues(button, selection),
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

  const replacesSelection = dialogWrapsSelection(button);

  if (isBlockDialog(button)) {
    insertBlock(textarea, insertion, replacesSelection);
  } else if (replacesSelection) {
    replaceSelection(textarea, insertion);
  } else {
    insertAtCursor(textarea, insertion);
  }
}

/**
 * Inserts text as a standalone block. When the dialog wraps existing text,
 * it replaces the selection; otherwise inserts at the cursor, leaving it be.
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

  const prefix = before === '' || before.endsWith('\n') ? '' : '\n\n';
  const suffix = after === '' || after.startsWith('\n') ? '' : '\n';

  const inserted = prefix + text + suffix;

  const insertedLength = replaceRange(textarea, start, end, inserted);

  const caret = start + insertedLength;
  textarea.selectionStart = caret;
  textarea.selectionEnd = caret;
  textarea.focus();
}
