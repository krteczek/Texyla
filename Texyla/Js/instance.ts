import type {
  TexylaConfigPayload,
  TexylaEditor,
  TexylaError,
  TexylaErrorSource,
  TexylaOptions,
} from './types.js';
import { Lifecycle } from './lifecycle.js';
import { requestPreview, EndpointClientError } from './endpoint-client.js';
import { buildToolbar } from './toolbar.js';

/**
 * Jedna instance editoru. Navenek implementuje TexylaEditor,
 * uvnitř drží stav, konfiguraci, vlastní DOM a životní cyklus.
 */
export class Instance implements TexylaEditor {
  readonly textarea: HTMLTextAreaElement;
  readonly config: TexylaConfigPayload;
  readonly options: TexylaOptions;
  readonly lifecycle: Lifecycle;

  private readonly onDestroyed: ((instance: Instance) => void) | undefined;
  private readonly errors: TexylaError[] = [];

  private readonly endpoint: string | null;
  private abortController: AbortController | null = null;
  private requestCounter = 0;

  /** Vytvořený wrapper (obsahuje toolbar + textarea). */
  private wrapper: HTMLElement | null = null;
  /** Vytvořený toolbar. */
  private toolbar: HTMLElement | null = null;

  constructor(
    textarea: HTMLTextAreaElement,
    config: TexylaConfigPayload,
    options: TexylaOptions,
    onDestroyed?: (instance: Instance) => void,
  ) {
    this.textarea = textarea;
    this.config = config;
    this.options = options;
    this.lifecycle = new Lifecycle();
    this.onDestroyed = onDestroyed;
    this.endpoint = textarea.getAttribute('data-endpoint');
  }

  init(): void {
    this.lifecycle.transitionTo('initializing');

    try {
      // Převod warnings z PHP na chyby instance.
      for (const warning of this.config.warnings) {
        this.addError(
          warning.code,
          warning.message,
          'warning',
          'config',
          warning.syntax,
        );
      }

      if (this.endpoint === null || this.endpoint === '') {
        this.addError(
          'MISSING_ENDPOINT',
          'Chybí atribut data-endpoint. Náhled nebude fungovat.',
          'warning',
          'instance',
        );
      }

      this.buildDom();

      this.lifecycle.transitionTo('ready');
    } catch (err) {
      this.cleanupAfterFailedInit();
      this.lifecycle.transitionTo('failed');
      throw err;
    }
  }

  destroy(): void {
    if (this.lifecycle.is('destroyed') || this.lifecycle.is('destroying')) {
      return;
    }

    this.lifecycle.transitionTo('destroying');

    let cleanupError: unknown = undefined;

    try {
      this.abortController?.abort();
      this.abortController = null;

      this.destroyDom();
    } catch (err) {
      cleanupError = err;
    }

    this.lifecycle.transitionTo('destroyed');
    this.onDestroyed?.(this);

    if (cleanupError !== undefined) {
      throw cleanupError;
    }
  }

  private cleanupAfterFailedInit(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.destroyDom();
  }

  // ── DOM ──────────────────────────────────────────────────────

  private buildDom(): void {
    // Wrapper kolem textarea.
    const wrapper = document.createElement('div');
    wrapper.className = 'texyla-wrapper';

    // Vložit wrapper před textarea.
    const parent = this.textarea.parentNode;
    if (parent === null) {
      throw new Error(
        'Texyla: textarea nemá rodičovský element, nelze vytvořit editor.',
      );
    }
    parent.insertBefore(wrapper, this.textarea);

    // Přesunout textarea do wrapperu.
    wrapper.appendChild(this.textarea);

    // Toolbar.
    const toolbar = buildToolbar(
      wrapper,
      this.config,
      this.textarea,
      (code, message) => {
        this.addError(code, message, 'error', 'instance');
      },
    );

    // Přesunout toolbar před textarea (toolbar nahoře).
    wrapper.insertBefore(toolbar, this.textarea);

    this.wrapper = wrapper;
    this.toolbar = toolbar;
  }

  private destroyDom(): void {
    // Odstranit toolbar.
    if (this.toolbar !== null) {
      this.toolbar.remove();
      this.toolbar = null;
    }

    // Vrátit textarea zpět na původní místo (před wrapper).
    if (this.wrapper !== null && this.wrapper.parentNode !== null) {
      this.wrapper.parentNode.insertBefore(this.textarea, this.wrapper);
      this.wrapper.remove();
      this.wrapper = null;
    }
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
    if (this.endpoint === null || this.endpoint === '') {
      this.addError(
        'MISSING_ENDPOINT',
        'Chybí atribut data-endpoint. Náhled nelze aktualizovat.',
        'error',
        'instance',
      );
      return;
    }

    this.abortController?.abort();
    this.abortController = new AbortController();
    const requestId = ++this.requestCounter;
    const signal = this.abortController.signal;

    requestPreview(
      this.endpoint,
      {
        text: this.textarea.value,
        texyConfig: {
          allowedSyntax: this.config.allowedSyntax,
          config: this.config.config,
          htmlPolicy: this.config.htmlPolicy,
        },
      },
      signal,
    )
      .then((data) => {
        if (requestId !== this.requestCounter) return;

        // Chyby z endpointu (i při success: false).
        for (const err of data.messages.error) {
          this.addError(
            err.code,
            err.message,
            'error',
            'endpoint',
            err.syntax,
          );
        }

        // Varování z endpointu (i při success: true).
        for (const w of data.messages.warning) {
          this.addError(
            w.code,
            w.message,
            'warning',
            'texy',
            w.syntax,
          );
        }

        if (!data.success) {
          return;
        }

        // TODO: vykreslit data.html do náhledu (věc budoucí etapy).
      })
      .catch((err) => {
        if (requestId !== this.requestCounter) return;

        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }

        if (err instanceof EndpointClientError) {
          const source: TexylaErrorSource =
            err.code === 'ENDPOINT_HTTP_ERROR' ||
            err.code === 'ENDPOINT_INVALID_JSON' ||
            err.code === 'ENDPOINT_INVALID_CONTRACT' ||
            err.code === 'ENDPOINT_NETWORK_ERROR'
              ? 'endpoint'
              : 'instance';
          this.addError(err.code, err.message, 'error', source);
          return;
        }

        this.addError(
          'UNKNOWN_ERROR',
          'Neznámá chyba při aktualizaci náhledu.',
          'error',
          'instance',
        );
      });
  }

  getElement(): HTMLTextAreaElement {
    return this.textarea;
  }

  // ── Chyby a varování ──────────────────────────────────────────

  addError(
    code: string,
    message: string,
    severity: 'error' | 'warning' = 'error',
    source: TexylaErrorSource = 'instance',
    syntax?: string,
  ): void {
    const error: TexylaError = {
      code,
      message,
      severity,
      source,
      timestamp: Date.now(),
    };
    if (syntax !== undefined) {
      error.syntax = syntax;
    }
    this.errors.push(error);
  }

  getErrors(): ReadonlyArray<TexylaError> {
    return Object.freeze([...this.errors]);
  }

  clearErrors(): void {
    this.errors.length = 0;
  }
}