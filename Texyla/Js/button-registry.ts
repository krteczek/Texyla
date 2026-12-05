import buttonMap from '../config/button-map.json';
import translations from '../config/translations.json';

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
  insert?: Record<string, unknown>;
  dialog?: Record<string, unknown>;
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
export function getTranslations(locale: string): Translations {
  const all = translations as Record<string, Translations>;
  return all[locale] ?? {};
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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}