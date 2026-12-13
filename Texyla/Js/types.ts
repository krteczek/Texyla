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

/** Varování předané z PHP v data-texyla-config. */
export interface TexylaWarning {
  code: 'unknown-syntax';
  message: string;
  syntax: string;
}

/** Zdroj chyby nebo varování. */
export type TexylaErrorSource =
  | 'config'
  | 'endpoint'
  | 'texy'
  | 'instance'
  | 'external';

/** Chyba nebo varování vzniklá při běhu Texyly. */
export interface TexylaError {
  code: string;
  message: string;
  severity: 'error' | 'warning';
  source: TexylaErrorSource;
  timestamp: number;
  syntax?: string;
  /** Proměnné části zprávy pro překlad (viz `TexylaEndpointMessage`). */
  params?: TexylaMessageParams;
  /**
   * Textarea, které se chyba týká. Vyplněné jen u globálních chyb
   * z `initAll()`; instance svou textareu vrací přes `getElement()`.
   */
  element?: HTMLTextAreaElement;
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
  /**
   * Volitelná mapa toolbaru z `data-texyla-toolbar`. Když chybí,
   * použije se mapa zabudovaná v balíčku.
   */
  toolbar?: unknown;
}

/** Zpráva v odpovědi endpointu (chyba nebo varování). */
export interface TexylaEndpointMessage {
  code: string;
  message: string;
  syntax?: string;
  /**
   * Proměnné části zprávy (např. název syntaxe), podle nich klient dosazuje
   * do překladu. Položka `reason` rozlišuje varianty téhož kódu.
   */
  params?: TexylaMessageParams;
}

/** Proměnné části zprávy: název → řetězec nebo číslo. */
export type TexylaMessageParams = Record<string, string | number>;

/** Zprávy v odpovědi endpointu. */
export interface TexylaEndpointMessages {
  error: TexylaEndpointMessage[];
  warning: TexylaEndpointMessage[];
}

/** Odpověď endpointu (úspěch i chyba). */
export interface TexylaEndpointResponse {
  version: number;
  success: boolean;
  html: string | null;
  messages: TexylaEndpointMessages;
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
  getErrors(): ReadonlyArray<TexylaError>;
  /** Jazyk rozhraní editoru (např. `cs`, `en`). */
  getLanguage(): string;
  /** Přepne jazyk rozhraní; neznámý jazyk ignoruje. */
  setLanguage(language: string): void;
  addError(
    code: string,
    message: string,
    severity?: 'error' | 'warning',
    source?: TexylaErrorSource,
    syntax?: string,
    params?: TexylaMessageParams,
  ): void;
  clearErrors(): void;
}