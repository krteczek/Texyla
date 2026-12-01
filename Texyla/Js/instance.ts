import type { TexylaConfigPayload, TexylaEditor, TexylaOptions } from './types.js';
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
    // Sem půjde komunikace s PHP endpointem přes AbortController.
    // Zatím prázdné.
  }

  getElement(): HTMLTextAreaElement {
    return this.textarea;
  }
}