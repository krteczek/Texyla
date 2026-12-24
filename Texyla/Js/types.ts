/**
 * Public types and data contracts.
 */

/** Instance lifecycle states. Internal. */
export type LifecycleState =
  | 'created'
  | 'initializing'
  | 'ready'
  | 'destroying'
  | 'destroyed'
  | 'failed';

/** Syntax availability rule: all must be allowed. */
export interface SyntaxAllRule {
  syntax: string[];
}

/** Syntax availability rule: at least one must be allowed. */
export interface SyntaxAnyRule {
  syntaxAny: string[];
}

export type SyntaxRule = SyntaxAllRule | SyntaxAnyRule;

/**
 * A warning passed from PHP in data-texyla-config. `unknown-syntax`
 * carries `syntax`; `unsupported-url-policy` carries `option` (and
 * `params` for translation).
 */
export interface TexylaWarning {
  code: 'unknown-syntax' | 'unsupported-url-policy';
  message: string;
  syntax?: string;
  option?: string;
  params?: TexylaMessageParams;
}

/** Source of an error or warning. */
export type TexylaErrorSource =
  | 'config'
  | 'endpoint'
  | 'texy'
  | 'instance'
  | 'external';

/** An error or warning that arose while Texyla was running. */
export interface TexylaError {
  code: string;
  message: string;
  severity: 'error' | 'warning';
  source: TexylaErrorSource;
  timestamp: number;
  syntax?: string;
  /** Variable parts of a message for translation (see `TexylaEndpointMessage`). */
  params?: TexylaMessageParams;
  /**
   * The textarea the error concerns. Filled in only for global errors
   * from `initAll()`; an instance returns its textarea via `getElement()`.
   */
  element?: HTMLTextAreaElement;
}

/** Definition of one locale in the `config.locales` block. */
export interface TexylaLocaleDefinition {
  /** Quotes: opening and closing double, then single. */
  quotes: [string, string, string, string];
  /** One-letter words that must not end a line. */
  oneLetterWords?: string;
}

/** The `config` block from PHP `Config::extract()`. */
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
}

/** The `htmlPolicy` block from PHP `Config::extract()`. */
export interface TexylaHtmlPolicy {
  allowedTags: boolean | Record<string, boolean | string | string[]>;
  allowedClasses: boolean | string[];
  allowedStyles: boolean | string[];
}

/**
 * The `urlPolicy` block from PHP `Config::extract()`: scheme lists
 * naming only schemes from the url-schemes registry. An empty list =
 * no scheme allowed (relative URLs still pass).
 */
export interface TexylaUrlPolicy {
  linkSchemes: string[];
  imageSchemes: string[];
}

/** The `htmlOutput` block from PHP `Config::extract()` (without `imageBasePath`). */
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

/** The whole payload from PHP `Config::extract()` (data-texyla-config). */
export interface TexylaConfigPayload {
  allowedSyntax: string[];
  warnings: TexylaWarning[];
  config: TexylaTexyConfig;
  htmlPolicy: TexylaHtmlPolicy;
  urlPolicy: TexylaUrlPolicy;
  htmlOutput: TexylaHtmlOutput;
  /**
   * Optional toolbar map from `data-texyla-toolbar`. When missing,
   * the map built into the package is used.
   */
  toolbar?: unknown;
}

/** A message in the endpoint response (error or warning). */
export interface TexylaEndpointMessage {
  code: string;
  message: string;
  syntax?: string;
  /**
   * Variable parts of the message (e.g. a syntax name); the client substitutes
   * them into the translation. The `reason` item distinguishes variants of the same code.
   */
  params?: TexylaMessageParams;
}

/** Variable parts of a message: name → string or number. */
export type TexylaMessageParams = Record<string, string | number>;

/** Messages in the endpoint response. */
export interface TexylaEndpointMessages {
  error: TexylaEndpointMessage[];
  warning: TexylaEndpointMessage[];
}

/** Endpoint response (both success and error). */
export interface TexylaEndpointResponse {
  version: number;
  success: boolean;
  html: string | null;
  messages: TexylaEndpointMessages;
}

/** Initialization options — the content is yet to be fleshed out. */
export interface TexylaOptions {
  // Empty for now.
}

/** Public interface of an editor instance (see api.md). */
export interface TexylaEditor {
  getValue(): string;
  setValue(text: string): void;
  focus(): void;
  refreshPreview(): void;
  getElement(): HTMLTextAreaElement;
  destroy(): void;
  getErrors(): ReadonlyArray<TexylaError>;
  /** Editor interface language (e.g. `cs`, `en`). */
  getLanguage(): string;
  /** Switches the interface language. A language pack is loaded
   * asynchronously; an invalid code or a failed load keeps the current language. */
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