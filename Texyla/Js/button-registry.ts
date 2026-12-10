import buttonMap from '../config/button-map.json';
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
  group: string;
  menu: string | null;
  type: 'wrap' | 'insert' | 'dialog';
  syntax?: string[];
  syntaxAny?: string[];
  enabled: boolean;
  insert?: InsertDefinition;
  dialog?: DialogDefinition;
}

/** Definice skupiny. */
export interface GroupDefinition {
  id: string;
  labelKey: string;
}

/** Definice menu. */
export interface MenuDefinition {
  id: string;
  labelKey: string;
}

/** Překlady pro jeden jazyk. */
export type Translations = Record<string, string>;

let cachedButtons: ButtonDefinition[] | null = null;
let cachedGroups: GroupDefinition[] | null = null;
let cachedMenus: MenuDefinition[] | null = null;

export function getButtons(): ButtonDefinition[] {
  if (cachedButtons !== null) return cachedButtons;
  cachedButtons = validateButtons(buttonMap.buttons);
  return cachedButtons;
}

export function getGroups(): GroupDefinition[] {
  if (cachedGroups !== null) return cachedGroups;
  cachedGroups = validateGroups(buttonMap.groups);
  return cachedGroups;
}

export function getMenus(): MenuDefinition[] {
  if (cachedMenus !== null) return cachedMenus;
  cachedMenus = validateMenus(buttonMap.menus);
  return cachedMenus;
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

/**
 * Vrátí tlačítka, která jsou enabled a jejichž syntaxe je povolená.
 */
export function getAvailableButtons(
  allowedSyntax: string[],
  enabledOnly: boolean = true
): ButtonDefinition[] {
  return getButtons().filter((btn) => {
    if (enabledOnly && !btn.enabled) return false;

    if (btn.syntax) {
      return btn.syntax.every((s) => allowedSyntax.includes(s));
    }
    if (btn.syntaxAny) {
      return btn.syntaxAny.some((s) => allowedSyntax.includes(s));
    }
    // Tlačítko bez syntaxe (např. horizontální čára) — vždy dostupné.
    return true;
  });
}

// ── Validace ──────────────────────────────────────────────────

function validateButtons(value: unknown): ButtonDefinition[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: button-map.json: buttons musí být pole.');
  }
  const result: ButtonDefinition[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isObject(item)) {
      throw new Error(`Texyla: button-map.json: buttons[${i}] musí být objekt.`);
    }
    if (typeof item.id !== 'string') {
      throw new Error(`Texyla: button-map.json: buttons[${i}].id musí být řetězec.`);
    }
    if (typeof item.labelKey !== 'string') {
      throw new Error(`Texyla: button-map.json: buttons[${i}].labelKey musí být řetězec.`);
    }
    if (typeof item.titleKey !== 'string') {
      throw new Error(`Texyla: button-map.json: buttons[${i}].titleKey musí být řetězec.`);
    }
    if (typeof item.enabled !== 'boolean') {
      throw new Error(`Texyla: button-map.json: buttons[${i}].enabled musí být boolean.`);
    }
    if (item.type !== 'wrap' && item.type !== 'insert' && item.type !== 'dialog') {
      throw new Error(`Texyla: button-map.json: buttons[${i}].type má neplatnou hodnotu.`);
    }
    if (
      item.glyph !== undefined &&
      item.glyph !== null &&
      typeof item.glyph !== 'string'
    ) {
      throw new Error(`Texyla: button-map.json: buttons[${i}].glyph musí být řetězec nebo null.`);
    }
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

function validateGroups(value: unknown): GroupDefinition[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: button-map.json: groups musí být pole.');
  }
  const result: GroupDefinition[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isObject(item)) {
      throw new Error(`Texyla: button-map.json: groups[${i}] musí být objekt.`);
    }
    if (typeof item.id !== 'string' || typeof item.labelKey !== 'string') {
      throw new Error(`Texyla: button-map.json: groups[${i}] musí mít id a labelKey.`);
    }
    result.push(item as unknown as GroupDefinition);
  }
  return result;
}

function validateMenus(value: unknown): MenuDefinition[] {
  if (!Array.isArray(value)) {
    throw new Error('Texyla: button-map.json: menus musí být pole.');
  }
  const result: MenuDefinition[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isObject(item)) {
      throw new Error(`Texyla: button-map.json: menus[${i}] musí být objekt.`);
    }
    if (typeof item.id !== 'string' || typeof item.labelKey !== 'string') {
      throw new Error(`Texyla: button-map.json: menus[${i}] musí mít id a labelKey.`);
    }
    result.push(item as unknown as MenuDefinition);
  }
  return result;
}

function validateDialog(value: unknown, index: number): void {
  if (!isObject(value)) {
    throw new Error(`Texyla: button-map.json: buttons[${index}].dialog musí být objekt.`);
  }

  if (typeof value.id !== 'string' || value.id === '') {
    throw new Error(`Texyla: button-map.json: buttons[${index}].dialog.id musí být neprázdný řetězec.`);
  }

  if (!Array.isArray(value.fields) || value.fields.length === 0) {
    throw new Error(`Texyla: button-map.json: buttons[${index}].dialog.fields musí být neprázdné pole.`);
  }

  const types = ['text', 'url', 'textarea', 'number', 'select', 'checkbox'];

  for (const field of value.fields) {
    if (!isObject(field) || typeof field.name !== 'string') {
      throw new Error(`Texyla: button-map.json: buttons[${index}].dialog.fields obsahuje pole bez jména.`);
    }

    if (typeof field.type !== 'string' || !types.includes(field.type)) {
      throw new Error(`Texyla: button-map.json: pole dialogu "${field.name}" má neplatný typ.`);
    }

    if (field.type === 'select' && !Array.isArray(field.options)) {
      throw new Error(`Texyla: button-map.json: pole dialogu "${field.name}" musí mít options.`);
    }
  }
}

function validateInsert(value: unknown, index: number): void {
  if (!isObject(value)) {
    throw new Error(`Texyla: button-map.json: buttons[${index}].insert musí být objekt.`);
  }

  for (const key of ['before', 'after', 'placeholder', 'template']) {
    const part = value[key];

    if (part !== undefined && typeof part !== 'string') {
      throw new Error(`Texyla: button-map.json: buttons[${index}].insert.${key} musí být řetězec.`);
    }
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}