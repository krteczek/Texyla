import toolbarMap from '../config/toolbar.json';

// Interface languages (baked cs/en + external language packs) live in
// language.ts; re-exported here so existing imports keep working.
export {
  DEFAULT_LANGUAGE,
  getAvailableLanguages,
  getTranslations,
  localizeMessage,
  resolveLanguage,
} from './language.js';
export type { Translations } from './language.js';

/** What the button inserts into the text (for wrap/insert, or a dialog template). */
export interface InsertDefinition {
  before?: string;
  after?: string;
  placeholder?: string;
  template?: string;
}

/** An option in a dialog select field. */
export interface DialogFieldOption {
  value: string;
  labelKey: string;
}

/** A single dialog field. */
export interface DialogFieldDefinition {
  name: string;
  type: 'text' | 'url' | 'textarea' | 'number' | 'select' | 'checkbox';
  required?: boolean;
  /** The value must be a single word (no inner whitespace), e.g. quicklink text. */
  singleWord?: boolean;
  min?: number;
  max?: number;
  options?: DialogFieldOption[];
}

/** Dialog definition for a single button. */
export interface DialogDefinition {
  id: string;
  fields: DialogFieldDefinition[];
}

/** Button definition. */
export interface ButtonDefinition {
  id: string;
  labelKey: string;
  titleKey: string;
  icon: string | null;
  /** Default button glyph, independent of the theme. Missing/null = text label. */
  glyph?: string | null;
  type: 'wrap' | 'insert' | 'dialog';
  syntax?: string[];
  syntaxAny?: string[];
  enabled: boolean;
  /** Insert as a standalone block (headings, table, /-- blocks). */
  block?: boolean;
  /**
   * Heading button slot 1–4. The actual level is computed
   * from config.headingTop: slot 1 = headingTop, slot 4 = headingTop + 3.
   */
  headingSlot?: number;
  insert?: InsertDefinition;
  dialog?: DialogDefinition;
}

/** Layout item: a reference to a button. */
export interface ToolbarButtonItem {
  type: 'button';
  id: string;
}

/** Layout item: a separator. */
export interface ToolbarSeparatorItem {
  type: 'separator';
}

/** Layout item: a section label. */
export interface ToolbarLabelItem {
  type: 'label';
  labelKey: string;
}

/** Layout item: a submenu. */
export interface ToolbarSubmenuItem {
  type: 'submenu';
  labelKey: string;
  items: string[];
}

export type ToolbarLayoutItem =
  | ToolbarButtonItem
  | ToolbarSeparatorItem
  | ToolbarLabelItem
  | ToolbarSubmenuItem;

/** The whole toolbar map: button definitions + their arrangement. */
export interface ToolbarMap {
  buttons: ButtonDefinition[];
  layout: ToolbarLayoutItem[];
}

let cachedMap: ToolbarMap | null = null;

/**
 * Returns the toolbar map. Without an argument, uses the map built into the package.
 * A map from `data-texyla-toolbar` (the published `toolbar.json`) can be
 * passed as an argument; it is validated first.
 */
export function getToolbarMap(override?: unknown): ToolbarMap {
  if (override !== undefined && override !== null) {
    return validateToolbarMap(override);
  }

  if (cachedMap === null) {
    cachedMap = validateToolbarMap(toolbarMap);
  }

  return cachedMap;
}

export function getButtons(override?: unknown): ButtonDefinition[] {
  return getToolbarMap(override).buttons;
}

export function getLayout(override?: unknown): ToolbarLayoutItem[] {
  return getToolbarMap(override).layout;
}

/** Is the button available for the given set of syntaxes? */
export function isButtonAvailable(
  button: ButtonDefinition,
  allowedSyntax: string[],
  enabledOnly: boolean = true,
): boolean {
  if (enabledOnly && !button.enabled) return false;

  if (button.syntax !== undefined) {
    return button.syntax.every((s) => allowedSyntax.includes(s));
  }

  if (button.syntaxAny !== undefined) {
    return button.syntaxAny.some((s) => allowedSyntax.includes(s));
  }

  // A button without syntax (e.g. a horizontal rule) — always available.
  return true;
}

/**
 * Returns the buttons that are enabled and whose syntax is allowed.
 */
export function getAvailableButtons(
  allowedSyntax: string[],
  enabledOnly: boolean = true,
  override?: unknown,
): ButtonDefinition[] {
  return getButtons(override).filter((btn) =>
    isButtonAvailable(btn, allowedSyntax, enabledOnly),
  );
}

// ── Validation ────────────────────────────────────────────────

function validateToolbarMap(value: unknown): ToolbarMap {
  if (!isObject(value)) {
    throw new Error('Texyla: toolbar.json musí být objekt.');
  }

  const buttons = validateButtons(value.buttons);
  const byId = new Map(buttons.map((button) => [button.id, button]));
  const layout = validateLayout(value.layout, byId);

  return { buttons, layout };
}

function validateButtons(value: unknown): ButtonDefinition[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: toolbar.json: buttons musí být pole.');
  }

  const result: ButtonDefinition[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < value.length; i++) {
    const item = value[i];

    if (!isObject(item)) {
      throw new Error(`Texyla: toolbar.json: buttons[${i}] musí být objekt.`);
    }
    if (typeof item.id !== 'string' || item.id === '') {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].id musí být neprázdný řetězec.`);
    }
    if (seen.has(item.id)) {
      throw new Error(`Texyla: toolbar.json: tlačítko "${item.id}" je v mapě dvakrát.`);
    }
    seen.add(item.id);

    if (typeof item.labelKey !== 'string') {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].labelKey musí být řetězec.`);
    }
    if (typeof item.titleKey !== 'string') {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].titleKey musí být řetězec.`);
    }
    if (item.icon !== null && (typeof item.icon !== 'string' || item.icon === '')) {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].icon musí být neprázdný řetězec nebo null.`);
    }
    if (typeof item.enabled !== 'boolean') {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].enabled musí být boolean.`);
    }
    if (item.block !== undefined && typeof item.block !== 'boolean') {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].block musí být boolean.`);
    }
    if (
      item.headingSlot !== undefined &&
      (typeof item.headingSlot !== 'number' ||
        !Number.isInteger(item.headingSlot) ||
        item.headingSlot < 1 ||
        item.headingSlot > 4)
    ) {
      throw new Error(
        `Texyla: toolbar.json: buttons[${i}].headingSlot musí být celé číslo 1–4.`,
      );
    }
    if (item.type !== 'wrap' && item.type !== 'insert' && item.type !== 'dialog') {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].type má neplatnou hodnotu.`);
    }
    if (
      item.glyph !== undefined &&
      item.glyph !== null &&
      typeof item.glyph !== 'string'
    ) {
      throw new Error(`Texyla: toolbar.json: buttons[${i}].glyph musí být řetězec nebo null.`);
    }

    validateSyntaxRule(item.syntax, `buttons[${i}].syntax`);
    validateSyntaxRule(item.syntaxAny, `buttons[${i}].syntaxAny`);

    if (item.type === 'dialog') {
      validateDialog(item.dialog, i);
      validateDialogTemplate(item, i);
    }
    if (item.insert !== undefined) {
      validateInsert(item.insert, i);
    }
    validateButtonShape(item, i);

    result.push(item as unknown as ButtonDefinition);
  }

  return result;
}

/**
 * The parts a button needs to work at click time, checked at init so a
 * broken map fails there instead of on the first click. The table, image
 * and span dialogs are built in code and need no template.
 */
function validateButtonShape(
  item: Record<string, unknown>,
  index: number,
): void {
  const insert = isObject(item.insert) ? item.insert : undefined;

  if (item.type === 'wrap') {
    if (
      insert === undefined ||
      typeof insert.before !== 'string' ||
      typeof insert.after !== 'string'
    ) {
      throw new Error(
        `Texyla: toolbar.json: buttons[${index}] (${String(item.id)}) musí mít insert.before a insert.after.`,
      );
    }
  }

  if (item.type === 'insert') {
    if (insert === undefined || typeof insert.before !== 'string') {
      throw new Error(
        `Texyla: toolbar.json: buttons[${index}] (${String(item.id)}) musí mít insert.before.`,
      );
    }
  }

  if (item.type === 'dialog') {
    const builtInCode = ['table', 'image', 'span'].includes(
      item.id as string,
    );

    if (
      !builtInCode &&
      (insert === undefined ||
        typeof insert.template !== 'string' ||
        insert.template.trim() === '')
    ) {
      throw new Error(
        `Texyla: toolbar.json: buttons[${index}] (${String(item.id)}) musí mít neprázdnou insert.template.`,
      );
    }
  }
}

/**
 * Every {placeholder} in a dialog template must name a dialog field;
 * an unknown one would silently render as empty text on submit.
 */
function validateDialogTemplate(
  item: Record<string, unknown>,
  index: number,
): void {
  if (['table', 'image', 'span'].includes(item.id as string)) {
    return;
  }

  const insert = isObject(item.insert) ? item.insert : undefined;
  const template = insert?.template;

  if (typeof template !== 'string') {
    return; // validateButtonShape reports the missing template.
  }

  const dialog = isObject(item.dialog) ? item.dialog : undefined;
  const fields = Array.isArray(dialog?.fields) ? dialog.fields : [];
  const names = new Set(
    fields
      .filter(isObject)
      .map((field) => field.name)
      .filter((name): name is string => typeof name === 'string'),
  );

  for (const match of template.matchAll(/\{([a-zA-Z0-9_-]+)\}/g)) {
    if (!names.has(match[1]!)) {
      throw new Error(
        `Texyla: toolbar.json: buttons[${index}] (${String(item.id)}) má v insert.template neznámý placeholder {${match[1]}}.`,
      );
    }
  }
}

function validateSyntaxRule(value: unknown, path: string): void {
  if (value === undefined) return;

  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`Texyla: toolbar.json: ${path} musí být neprázdné pole řetězců.`);
  }

  for (const item of value) {
    if (typeof item !== 'string' || item === '') {
      throw new Error(`Texyla: toolbar.json: ${path} smí obsahovat jen neprázdné řetězce.`);
    }
  }
}

function validateLayout(
  value: unknown,
  byId: Map<string, ButtonDefinition>,
): ToolbarLayoutItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('Texyla: toolbar.json: layout musí být neprázdné pole.');
  }

  const result: ToolbarLayoutItem[] = [];

  for (let i = 0; i < value.length; i++) {
    const item = value[i];

    if (!isObject(item)) {
      throw new Error(`Texyla: toolbar.json: layout[${i}] musí být objekt.`);
    }

    switch (item.type) {
      case 'button':
        requireButtonReference(item.id, `layout[${i}].id`, byId);
        result.push({ type: 'button', id: item.id as string });
        break;
      case 'separator':
        result.push({ type: 'separator' });
        break;
      case 'label':
        requireNonEmptyString(item.labelKey, `layout[${i}].labelKey`);
        result.push({ type: 'label', labelKey: item.labelKey as string });
        break;
      case 'submenu': {
        requireNonEmptyString(item.labelKey, `layout[${i}].labelKey`);

        if (!Array.isArray(item.items) || item.items.length === 0) {
          throw new Error(`Texyla: toolbar.json: layout[${i}].items musí být neprázdné pole.`);
        }

        const ids: string[] = [];
        const seen = new Set<string>();

        for (let j = 0; j < item.items.length; j++) {
          const id = item.items[j];
          requireButtonReference(id, `layout[${i}].items[${j}]`, byId);

          if (seen.has(id)) {
            throw new Error(`Texyla: toolbar.json: layout[${i}] obsahuje tlačítko "${id}" dvakrát.`);
          }

          seen.add(id);
          ids.push(id);
        }

        result.push({
          type: 'submenu',
          labelKey: item.labelKey as string,
          items: ids,
        });
        break;
      }
      default:
        throw new Error(`Texyla: toolbar.json: layout[${i}].type má neplatnou hodnotu.`);
    }
  }

  return result;
}

function requireButtonReference(
  value: unknown,
  path: string,
  byId: Map<string, ButtonDefinition>,
): void {
  if (typeof value !== 'string' || value === '') {
    throw new Error(`Texyla: toolbar.json: ${path} musí být neprázdný řetězec.`);
  }

  if (!byId.has(value)) {
    throw new Error(`Texyla: toolbar.json: ${path} odkazuje na neznámé tlačítko "${value}".`);
  }
}

function requireNonEmptyString(value: unknown, path: string): void {
  if (typeof value !== 'string' || value === '') {
    throw new Error(`Texyla: toolbar.json: ${path} musí být neprázdný řetězec.`);
  }
}

function validateDialog(value: unknown, index: number): void {
  if (!isObject(value)) {
    throw new Error(`Texyla: toolbar.json: buttons[${index}].dialog musí být objekt.`);
  }

  if (typeof value.id !== 'string' || value.id === '') {
    throw new Error(`Texyla: toolbar.json: buttons[${index}].dialog.id musí být neprázdný řetězec.`);
  }

  if (!Array.isArray(value.fields) || value.fields.length === 0) {
    throw new Error(`Texyla: toolbar.json: buttons[${index}].dialog.fields musí být neprázdné pole.`);
  }

  const types = ['text', 'url', 'textarea', 'number', 'select', 'checkbox'];

  const seenNames = new Set<string>();

  for (const field of value.fields) {
    if (!isObject(field) || typeof field.name !== 'string' || field.name === '') {
      throw new Error(`Texyla: toolbar.json: buttons[${index}].dialog.fields obsahuje pole bez jména.`);
    }

    if (seenNames.has(field.name)) {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" je v dialogu dvakrát.`);
    }
    seenNames.add(field.name);

    if (typeof field.type !== 'string' || !types.includes(field.type)) {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" má neplatný typ.`);
    }

    if (field.required !== undefined && typeof field.required !== 'boolean') {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" má neplatnou hodnotu required.`);
    }

    if (field.singleWord !== undefined && typeof field.singleWord !== 'boolean') {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" má neplatnou hodnotu singleWord.`);
    }

    for (const bound of ['min', 'max'] as const) {
      if (
        field[bound] !== undefined &&
        (typeof field[bound] !== 'number' || !Number.isFinite(field[bound]))
      ) {
        throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" má neplatnou hodnotu ${bound}.`);
      }
    }

    if (
      typeof field.min === 'number' &&
      typeof field.max === 'number' &&
      field.min > field.max
    ) {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" má min větší než max.`);
    }

    if (field.type === 'select' || field.options !== undefined) {
      validateDialogOptions(field.options, field.name);
    }
  }
}

function validateDialogOptions(value: unknown, fieldName: string): void {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(
      `Texyla: toolbar.json: pole dialogu "${fieldName}" musí mít neprázdné options.`,
    );
  }

  for (const option of value) {
    if (
      !isObject(option) ||
      typeof option.value !== 'string' ||
      typeof option.labelKey !== 'string' ||
      option.labelKey === ''
    ) {
      throw new Error(
        `Texyla: toolbar.json: pole dialogu "${fieldName}" má neplatnou volbu v options (value a labelKey musí být řetězce).`,
      );
    }
  }
}

function validateInsert(value: unknown, index: number): void {
  if (!isObject(value)) {
    throw new Error(`Texyla: toolbar.json: buttons[${index}].insert musí být objekt.`);
  }

  for (const key of ['before', 'after', 'placeholder', 'template']) {
    const part = value[key];

    if (part !== undefined && typeof part !== 'string') {
      throw new Error(`Texyla: toolbar.json: buttons[${index}].insert.${key} musí být řetězec.`);
    }
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
