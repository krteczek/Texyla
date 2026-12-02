import type { TexylaConfigPayload, TexylaEditor, TexylaError, TexylaOptions } from './types.js';
import { Lifecycle } from './lifecycle.js';

/**
 * Jedna instance editoru. Navenek implementuje TexylaEditor,
 * uvnitř drží stav, konfiguraci, vlastní DOM a životní cyklus.
 */
export class Instance implements TexylaEditor {
  readonly textarea: HTMLTextAreaElement;
  readonly config: TexylaConfigPayload;
  readonly options: TexylaOptions;
  readonly lifecycle: Lifecycle;
  /**
   * Callback, který instance zavolá po svém ukončení.
   * Slouží knihovně k úklidu evidence — díky němu funguje
   * editor.destroy() i Texyla.destroy(textarea) stejně.
   */
  private readonly onDestroyed: ((instance: Instance) => void) | undefined;
  private readonly errors: TexylaError[] = [];



  constructor(
    textarea: HTMLTextAreaElement,
    config: TexylaConfigPayload,
    options: TexylaOptions,
    onDestroyed?: (instance: Instance) => void
  ) {
    this.textarea = textarea;
    this.config = config;
    this.options = options;
    this.lifecycle = new Lifecycle();
    this.onDestroyed = onDestroyed;
  }

  /** Synchronní inicializace — volá se z knihovny, ne přímo. */
    init(): void {
    this.lifecycle.transitionTo('initializing');

    try {
      // Převedeme warnings z PHP na chyby instance.
      for (const warning of this.config.warnings) {
        this.addError(warning.code, warning.message, 'warning');
      }

      // Sem půjdou kroky 6–10 z lifecycle.md:
      //   - vytvoření DOM struktury editoru
      //   - sestavení toolbaru podle allowedSyntax
      //   - příprava dialogů a náhledu
      //   - aplikace tématu
      //   - registrace interních posluchačů
      //
      // Zatím prázdné — plní se podle mapy syntaxí a kontraktů.

      this.lifecycle.transitionTo('ready');
    } catch (err) {
      this.cleanupAfterFailedInit();
      this.lifecycle.transitionTo('failed');
      throw err;
    }
  }

  /** Ukončení instance. Idempotentní. */
  destroy(): void {
    if (this.lifecycle.is('destroyed') || this.lifecycle.is('destroying')) {
      return;
    }

    this.lifecycle.transitionTo('destroying');

    let cleanupError: unknown = undefined;

    try {
      // Sem půjdou kroky 3–7 z lifecycle.md:
      //   - zrušit probíhající asynchronní operace (AbortController)
      //   - odebrat posluchače
      //   - odstranit vlastní DOM
      //   - obnovit původní textarea
      //   - uvolnit prostředky
      //
      // Zatím prázdné.
    } catch (err) {
      cleanupError = err;
    }

    // Instance přejde do destroyed vždy — i když úklid selhal.
    this.lifecycle.transitionTo('destroyed');

    // Knihovna si uklidí evidenci. Volá se i při chybě úklidu,
    // protože instance už je mrtvá a v evidenci nemá zůstat.
    this.onDestroyed?.(this);

    if (cleanupError !== undefined) {
      throw cleanupError;
    }
  }

  /** Úklid po neúspěšné inicializaci. */
  private cleanupAfterFailedInit(): void {
    // Sem půjde úklid prostředků vytvořených během init().
    // Zatím prázdné.
  }

  // ── Veřejné API instance ──────────────────────────────────────

  getValue(): string {
    return this.textarea.value;
  }

  setValue(text: string): void {
    this.textarea.value = text;
  }

  focus(): void {
    this.textarea.focus();
  }

  refreshPreview(): void {
    // TODO: implementovat v budoucí etapě.
    // Bude potřebovat:
    //   - data-endpoint z textarea
    //   - fetch s AbortController
    //   - zpracování JSON odpovědi
  }

  getElement(): HTMLTextAreaElement {
    return this.textarea;
  }

    // ── Chyby a varování ──────────────────────────────────────────

  /**
   * Přidá chybu nebo varování do seznamu instance.
   *
   * Chyby žijí pouze v paměti — při obnovení stránky se ztratí.
   * Žádné cookies, žádné localStorage.
   */
  addError(
    code: string,
    message: string,
    severity: 'error' | 'warning' = 'error',
  ): void {
    this.errors.push({
      code,
      message,
      severity,
      timestamp: Date.now(),
    });
    // TODO: notifikovat UI (error button) — věc budoucí etapy.
  }

  /** Vrátí seznam chyb a varování (kopie). */
  getErrors(): ReadonlyArray<TexylaError> {
    return Object.freeze([...this.errors]);
  }

  /** Vymaže seznam chyb a varování. */
  clearErrors(): void {
    this.errors.length = 0;
  }
}