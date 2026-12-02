
/**
 * Veřejné typy a datové kontrakty.
 */

/** Stavy životního cyklu instance. Interní. */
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

/** Varování předané z PHP. */
export interface TexylaWarning {
  code: 'unknown-syntax';
  message: string;
  syntax: string;
}

/** Chyba nebo varování vzniklá při běhu Texyly. */
export interface TexylaError {
  /** Kód chyby (např. 'MISSING_ENDPOINT', 'ENDPOINT_HTTP_ERROR'). */
  code: string;
  /** Lidsky čitelná zpráva. */
  message: string;
  /** Závažnost — 'error' (červená) nebo 'warning' (žlutá). */
  severity: 'error' | 'warning';
  /** Čas vzniku (ms od epochy). */
  timestamp: number;
}

/** Blok `config` z PHP `Config::extract()`. */
export interface TexylaTexyConfig {
  locale: string;
  typography: boolean;
  hyphenation: boolean;
  hyphenationWordLimit: number;
  headingTop: number;
  headingIds: boolean;
  headingIdPrefix: string;
  mergeLines: boolean;
}

/** Blok `htmlPolicy` z PHP `Config::extract()`. */
export interface TexylaHtmlPolicy {
  allowedTags: boolean | Record<string, boolean | string | string[]>;
  allowedClasses: boolean | string[];
  allowedStyles: boolean | string[];
}

/** Celý payload z PHP `Config::extract()` (data-texyla-config). */
export interface TexylaConfigPayload {
  allowedSyntax: string[];
  warnings: TexylaWarning[];
  config: TexylaTexyConfig;
  htmlPolicy: TexylaHtmlPolicy;
}

/** Možnosti inicializace (options) — obsah se dopracuje. */
export interface TexylaOptions {
  // Zatím prázdné.
}

/** Veřejné rozhraní instance editoru (viz api.md). */
export interface TexylaEditor {
  getValue(): string;
  setValue(text: string): void;
  focus(): void;
  refreshPreview(): void;
  getElement(): HTMLTextAreaElement;
  destroy(): void;
  /** Vrátí seznam chyb a varování vzniklých při běhu instance. */
  getErrors(): ReadonlyArray<TexylaError>;
}
