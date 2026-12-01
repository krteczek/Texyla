import type { ButtonDefinition } from './button-registry.js';
import { wrapSelection, insertAtCursor } from './selection.js';

export interface ActionContext {
  textarea: HTMLTextAreaElement;
  button: ButtonDefinition;
}

/**
 * Provede akci tlačítka.
 *
 * Dialogy zatím nejsou implementované — vyhodí chybu.
 */
export function executeAction(context: ActionContext): void {
  const { textarea, button } = context;

  switch (button.type) {
    case 'wrap':
      executeWrap(textarea, button);
      break;
    case 'insert':
      executeInsert(textarea, button);
      break;
    case 'dialog':
      throw new Error(
        `Texyla: dialog "${button.id}" zatím není implementován.`,
      );
    default:
      throw new Error(
        `Texyla: neznámý typ akce "${(button as { type: string }).type}".`,
      );
  }
}

function executeWrap(textarea: HTMLTextAreaElement, button: ButtonDefinition): void {
  const insert = button.insert as
    | { before?: string; after?: string; placeholder?: string }
    | undefined;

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
  const insert = button.insert as
    | { before?: string; after?: string }
    | undefined;

  if (typeof insert?.before !== 'string') {
    throw new Error(
      `Texyla: tlačítko "${button.id}" nemá definováno before.`,
    );
  }

  insertAtCursor(textarea, insert.before);
}