import toolbarMap from '../config/toolbar.json';
import translations from '../config/translations.json';

/** Co tlačítko vloží do textu (u typu wrap/insert, nebo šablona dialogu). */
export interface InsertDefinition {
  before?: string;
  after?: string;
  placeholder?: string;
  template?: string;
}

/** Volba ve výběrovém poli dialogu. */
export interface DialogFieldOption {
  value: string;
  labelKey: string;
}

/** Jedno pole dialogu. */
export interface DialogFieldDefinition {
  name: string;
  type: 'text' | 'url' | 'textarea' | 'number' | 'select' | 'checkbox';
  required?: boolean;
  min?: number;
  max?: number;
  options?: DialogFieldOption[];
}

/** Definice dialogu jednoho tlačítka. */
export interface DialogDefinition {
  id: string;
  fields: DialogFieldDefinition[];
}

/** Definice tlačítka. */
export interface ButtonDefinition {
  id: string;
  labelKey: string;
  titleKey: string;
  icon: string | null;
  /** Výchozí znak tlačítka, nezávislý na tématu. Chybí/null = textový label. */
  glyph?: string | null;
  type: 'wrap' | 'insert' | 'dialog';
  syntax?: string[];
  syntaxAny?: string[];
  enabled: boolean;
  /** Vložit jako samostatný blok (nadpisy, tabulka, /-- bloky). */
  block?: boolean;
  /**
   * Pořadí nadpisového tlačítka 1–4. Skutečná úroveň se počítá
   * z config.headingTop: slot 1 = headingTop, slot 4 = headingTop + 3.
   */
  headingSlot?: number;
  insert?: InsertDefinition;
  dialog?: DialogDefinition;
}

/** Položka layoutu: odkaz na tlačítko. */
export interface ToolbarButtonItem {
  type: 'button';
  id: string;
}

/** Položka layoutu: oddělovač. */
export interface ToolbarSeparatorItem {
  type: 'separator';
}

/** Položka layoutu: popisek sekce. */
export interface ToolbarLabelItem {
  type: 'label';
  labelKey: string;
}

/** Položka layoutu: podnabídka. */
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

/** Celá mapa toolbaru: definice tlačítek + jejich uspořádání. */
export interface ToolbarMap {
  buttons: ButtonDefinition[];
  layout: ToolbarLayoutItem[];
}

/** Překlady pro jeden jazyk. */
export type Translations = Record<string, string>;

let cachedMap: ToolbarMap | null = null;

/**
 * Vrátí mapu toolbaru. Bez argumentu použije mapu zabudovanou v balíčku.
 * Argumentem lze předat mapu z `data-texyla-toolbar` (publikovaný
 * `toolbar.json`), která se nejdřív zvaliduje.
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

/**
 * Vrátí překlady pro daný jazyk.
 * Pokud jazyk není dostupný, vrátí prázdný objekt.
 */
/**
 * Výchozí jazyk rozhraní editoru. Je to jiná věc než `config.locale`
 * (to je typografické nastavení Texy, ne jazyk tlačítek a hlášek).
 */
export const DEFAULT_LANGUAGE = 'cs';

/** Jazyky, pro které existují překlady. */
export function getAvailableLanguages(): string[] {
  return Object.keys(translations);
}

/**
 * Vybere jazyk rozhraní. Neznámý nebo chybějící jazyk nahradí výchozím.
 */
export function resolveLanguage(requested: string | null | undefined): string {
  if (typeof requested === 'string') {
    const normalized = requested.trim().toLowerCase();

    if (getAvailableLanguages().includes(normalized)) {
      return normalized;
    }
  }

  return DEFAULT_LANGUAGE;
}

export function getTranslations(language: string): Translations {
  const all = translations as Record<string, Translations>;
  return all[language] ?? {};
}

/**
 * Přeloží zprávu podle jejího kódu.
 *
 * Hledá se `message.<KÓD>.<reason>` (když `params.reason` existuje)
 * a potom `message.<KÓD>`. V překladu se `{název}` nahradí hodnotou z `params`.
 * Chybí-li překlad nebo některý parametr, vrátí se původní text (například
 * anglický ze serveru), takže uživatel nikdy neuvidí nevyplněný zástupný znak.
 */
export function localizeMessage(
  language: string,
  code: string,
  fallback: string,
  params: Readonly<Record<string, string | number>> = {},
): string {
  const dictionary = getTranslations(language);
  const reason = params.reason;
  const template =
    (typeof reason === 'string'
      ? dictionary[`message.${code}.${reason}`]
      : undefined) ?? dictionary[`message.${code}`];

  if (template === undefined) {
    return fallback;
  }

  let unresolved = false;
  const text = template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = params[name];

    if (value === undefined) {
      unresolved = true;
      return '';
    }

    return String(value);
  });

  return unresolved ? fallback : text;
}

/** Je tlačítko dostupné pro danou sadu syntaxí? */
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

  // Tlačítko bez syntaxe (např. horizontální čára) — vždy dostupné.
  return true;
}

/**
 * Vrátí tlačítka, která jsou enabled a jejichž syntaxe je povolená.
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

// ── Validace ──────────────────────────────────────────────────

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
    }
    if (item.insert !== undefined) {
      validateInsert(item.insert, i);
    }

    result.push(item as unknown as ButtonDefinition);
  }

  return result;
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

  for (const field of value.fields) {
    if (!isObject(field) || typeof field.name !== 'string') {
      throw new Error(`Texyla: toolbar.json: buttons[${index}].dialog.fields obsahuje pole bez jména.`);
    }

    if (typeof field.type !== 'string' || !types.includes(field.type)) {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" má neplatný typ.`);
    }

    if (field.type === 'select' && !Array.isArray(field.options)) {
      throw new Error(`Texyla: toolbar.json: pole dialogu "${field.name}" musí mít options.`);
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
