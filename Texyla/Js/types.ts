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

/** Definice jednoho locale v bloku `config.locales`. */
export interface TexylaLocaleDefinition {
  /** Uvozovky: otevírací a zavírací dvojité, pak jednoduché. */
  quotes: [string, string, string, string];
  /** Jednopísmenná slova, která nesmí končit řádek. */
  oneLetterWords?: string;
}

/** Blok `config` z PHP `Config::extract()`. */
export interface TexylaTexyConfig {
  typography: boolean;
  locale: string;
  locales: Record<string, TexylaLocaleDefinition>;
  hyphenation: boolean;
  hyphenationWordLimit: number;
  headingTop: number;
  headingIds: boolean;
  headingIdPrefix: string;
  headingBalancing: 'dynamic' | 'fixed';
  headingMoreMeansHigher: boolean;
  mergeLines: boolean;
  emoticons: Record<string, string>;
}

/** Blok `htmlPolicy` z PHP `Config::extract()`. */
export interface TexylaHtmlPolicy {
  allowedTags: boolean | Record<string, boolean | string | string[]>;
  allowedClasses: boolean | string[];
  allowedStyles: boolean | string[];
}

/** Blok `urlPolicy` z PHP `Config::extract()`. Null = bez omezení schémat. */
export interface TexylaUrlPolicy {
  linkPattern: string | null;
  imagePattern: string | null;
}

/** Blok `htmlOutput` z PHP `Config::extract()` (bez `imageBasePath`). */
export interface TexylaHtmlOutput {
  indent: boolean;
  preserveSpaces: string[];
  baseIndent: number;
  lineWrap: number;
  textAlignClasses: Record<string, string | null>;
  verticalAlignClasses: Record<string, string | null>;
  floatClasses: Record<string, string | null>;
  obfuscateEmail: boolean;
  imageParagraphTag: string;
  shortenUrls: boolean;
  emoticonClass: string | null;
  figureTag: string;
  figureClass: string | null;
  horizontalRuleClasses: Record<string, string | null>;
  passHtmlComments: boolean;
  imageBaseUrl: string | null;
  linkNoFollow: boolean;
  linkBaseUrl: string | null;
  phraseTags: Record<string, string>;
}

/** Celý payload z PHP `Config::extract()` (data-texyla-config). */
export interface TexylaConfigPayload {
  allowedSyntax: string[];
  warnings: TexylaWarning[];
  config: TexylaTexyConfig;
  htmlPolicy: TexylaHtmlPolicy;
  urlPolicy: TexylaUrlPolicy;
  htmlOutput: TexylaHtmlOutput;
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