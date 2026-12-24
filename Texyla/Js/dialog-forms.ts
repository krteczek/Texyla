import type { ButtonDefinition, DialogFieldDefinition } from './button-registry.js';
import type { SelectionRange } from './selection.js';

/**
 * Building Texy syntax from the values filled in in a dialog.
 *
 * Most dialogs have a template in toolbar.json (`insert.template`)
 * that is simply filled in. The table and the image are built in code, because
 * they need to count rows/columns, or close the image alignment
 * correctly, respectively.
 */

/** A dialog after whose insertion the text should remain a standalone block. */
export function isBlockDialog(button: ButtonDefinition): boolean {
  return button.block === true;
}

/**
 * Fields that wrap existing text: they are prefilled with the selection
 * and replace the selection when the dialog is confirmed.
 */
const SELECTION_FIELD_NAMES = new Set(['text', 'content']);

/** Does the dialog wrap existing text, so it should replace the selection? */
export function dialogWrapsSelection(button: ButtonDefinition): boolean {
  return (
    button.dialog?.fields.some((field) =>
      SELECTION_FIELD_NAMES.has(field.name),
    ) ?? false
  );
}

/** Initial field values – the text field is prefilled with the selection. */
export function initialDialogValues(
  button: ButtonDefinition,
  selection: SelectionRange,
): Record<string, string> {
  const values: Record<string, string> = {};

  for (const field of button.dialog?.fields ?? []) {
    values[field.name] = initialValue(field, selection);
  }

  return values;
}

function initialValue(
  field: DialogFieldDefinition,
  selection: SelectionRange,
): string {
  switch (field.type) {
    case 'select':
      return field.options?.[0]?.value ?? '';

    case 'number':
      return '3';

    case 'checkbox':
      return '1';

    default:
      // For dialogs that wrap existing text, offer the selection.
      if (SELECTION_FIELD_NAMES.has(field.name)) {
        return selection.text;
      }

      return '';
  }
}

/**
 * Creates the text to insert into the textarea, or null when the dialog cannot be built.
 */
export function buildDialogInsertion(
  button: ButtonDefinition,
  values: Record<string, string>,
): string | null {
  switch (button.id) {
    case 'table':
      return buildTable(values);

    case 'image':
      return buildImage(values);

    case 'span':
      return buildSpan(values);

    default:
      return renderTemplate(button.insert?.template, values);
  }
}

function buildTable(values: Record<string, string>): string {
  const rows = clampInteger(values.rows, 1, 50, 3);
  const cols = clampInteger(values.cols, 1, 20, 3);
  const header = values.header === '1';

  const emptyCells = Array.from({ length: cols }, () => '  ');
  const line = (cells: string[]): string => `| ${cells.join(' | ')} |`;

  const lines: string[] = [];
  let bodyRows = rows;

  if (header) {
    lines.push(line(emptyCells));
    lines.push(
      `|${Array.from({ length: cols }, () => '----').join('|')}|`,
    );
    bodyRows = Math.max(0, rows - 1);
  }

  for (let i = 0; i < bodyRows; i++) {
    lines.push(line(emptyCells));
  }

  return lines.join('\n');
}

function buildImage(values: Record<string, string>): string | null {
  const url = (values.url ?? '').trim();

  if (url === '') {
    return null;
  }

  const alt = (values.alt ?? '').trim();
  const align = values.align ?? '';

  const altPart = alt === '' ? '' : ` .(${alt})`;
  // The alignment closes the image instead of the asterisk: [* url .(caption) <]
  const closing = align === '' ? ' *' : align;

  return `[* ${url}${altPart}${closing}]`;
}

function buildSpan(values: Record<string, string>): string | null {
  const text = (values.text ?? '').trim();
  const style = (values.style ?? '').trim();

  if (text === '' || style === '') {
    return null;
  }

  // Texy writes the style in curly braces (`"text .{color:red}"`),
  // so it cannot be inserted via a template – that would confuse the braces with placeholders.
  return `"${text} .{${style}}"`;
}

function renderTemplate(
  template: string | undefined,
  values: Record<string, string>,
): string | null {
  if (template === undefined || template === '') {
    return null;
  }

  const rendered = template.replace(
    /\{([a-zA-Z0-9_-]+)\}/g,
    (_match: string, name: string): string => values[name] ?? '',
  );

  // Empty optional values must not leave spaces at the ends of lines.
  return rendered.replace(/[ \t]+$/gm, '').trim();
}

function clampInteger(
  value: string | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  const parsed = Number.parseInt(value ?? '', 10);

  if (Number.isNaN(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}
