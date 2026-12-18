import type { ButtonDefinition, DialogFieldDefinition } from './button-registry.js';
import type { SelectionRange } from './selection.js';

/**
 * Skládání Texy syntaxe z hodnot vyplněných v dialogu.
 *
 * Většina dialogů má v toolbar.json šablonu (`insert.template`),
 * ta se jen doplní. Tabulka a obrázek se skládají v kódu, protože
 * potřebují počítat řádky/sloupce, respektive správně uzavřít
 * zarovnání obrázku.
 */

/** Dialog, po jehož vložení má text zůstat jako samostatný blok. */
export function isBlockDialog(button: ButtonDefinition): boolean {
  return button.block === true;
}

/**
 * Pole, která obalují existující text: předvyplní se výběrem
 * a po potvrzení dialogu výběr nahradí.
 */
const SELECTION_FIELD_NAMES = new Set(['text', 'content']);

/** Obaluje dialog existující text, takže má nahradit výběr? */
export function dialogWrapsSelection(button: ButtonDefinition): boolean {
  return (
    button.dialog?.fields.some((field) =>
      SELECTION_FIELD_NAMES.has(field.name),
    ) ?? false
  );
}

/** Počáteční hodnoty polí – textové pole se předvyplní výběrem. */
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
      // U dialogů, které obalují existující text, nabídni výběr.
      if (SELECTION_FIELD_NAMES.has(field.name)) {
        return selection.text;
      }

      return '';
  }
}

/**
 * Vytvoří text k vložení do textarea, nebo null když dialog nejde sestavit.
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
  // Zarovnání uzavírá obrázek místo hvězdičky: [* url .(popis) <]
  const closing = align === '' ? ' *' : align;

  return `[* ${url}${altPart}${closing}]`;
}

function buildSpan(values: Record<string, string>): string | null {
  const text = (values.text ?? '').trim();
  const style = (values.style ?? '').trim();

  if (text === '' || style === '') {
    return null;
  }

  // Styl zapisuje Texy do složených závorek (`"text .{color:red}"`),
  // takže se nedá vložit šablonou – ta by závorky spletla s placeholdery.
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

  // Prázdné volitelné hodnoty nesmí nechat na konci řádků mezery.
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
