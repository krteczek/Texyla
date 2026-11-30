/**
 * Veřejné typy a datové kontrakty.
 * Zatím jen to, co je schválené v dokumentech.
 * Další kontrakty (akce, dialogy, syntaxe) sem přibudou podle mapy.
 */

/** Stavy životního cyklu instance. Interní — není součástí veřejného API. */
export type LifecycleState =
  | 'created'
  | 'initializing'
  | 'ready'
  | 'destroying'
  | 'destroyed'
  | 'failed';

/** Pravidlo dostupnosti syntaxe: všechny musí být povolené. */
export interface SyntaxAllRule {
  syntax: string[];
}

/** Pravidlo dostupnosti syntaxe: alespoň jeden musí být povolený. */
export interface SyntaxAnyRule {
  syntaxAny: string[];
}

export type SyntaxRule = SyntaxAllRule | SyntaxAnyRule;

/** Konfigurace předaná z PHP přes data-texyla-config. */
export interface TexylaConfig {
  /** Seznam povolených syntaxí Texy (autorita). */
  allowedSyntax: string[];
  /** Další pole podle potřeby — doplníme podle mapy. */
  [key: string]: unknown;
}

/** Možnosti inicializace (options) — obsah se dopracuje. */
export interface TexylaOptions {
  // Zatím prázdné — přesný obsah bude doplněn podle kontraktu.
}

/** Veřejné rozhraní instance editoru (viz api.md). */
export interface TexylaEditor {
  getValue(): string;
  setValue(text: string): void;
  focus(): void;
  refreshPreview(): void;
  getElement(): HTMLTextAreaElement;
  destroy(): void;
}