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
import { DialogManager } from './dialog.js';
import { buildAboutContent } from './about.js';
import { buildErrorsContent } from './notices.js';
import { VERSION } from './version.js';
import { PreviewView } from './preview.js';
import type { PreviewStrings } from './preview.js';
import { getTranslations } from './button-registry.js';
import {
  assetUrl,
  ensureThemeStylesheet,
  iconUrl,
  normalizeAssetsBase,
  normalizeThemeName,
  wrapperClassName,
} from './theme.js';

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
  private readonly theme: string;
  private readonly assetsBase: string;
  private readonly assetsVersion: string | null;

  private abortController: AbortController | null = null;
  private requestCounter = 0;

  /** Vytvořený wrapper (obsahuje toolbar, textarea a náhled). */
  private wrapper: HTMLElement | null = null;
  /** Vytvořený toolbar. */
  private toolbar: HTMLElement | null = null;
  /** Vytvořený náhled. */
  private preview: PreviewView | null = null;
  /** Správce dialogů této instance. */
  private dialogs: DialogManager | null = null;
  /** Zavření otevřených menu toolbaru (při destroy). */
  private closeMenus: (() => void) | null = null;
  /** Tlačítko chyb a jeho odznak. */
  private errorsButton: HTMLButtonElement | null = null;
  private errorsBadge: HTMLElement | null = null;
  /** Přidal Texyla textaree marker data-texyla? (kvůli úklidu) */
  private addedTexylaMarker = false;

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
    this.theme = normalizeThemeName(textarea.getAttribute('data-theme'));
    this.assetsBase = normalizeAssetsBase(
      textarea.getAttribute('data-assets-base'),
    );
    this.assetsVersion = textarea.getAttribute('data-assets-version');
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

      if (!this.hasEndpoint()) {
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
    // Wrapper kolem celého editoru.
    const wrapper = document.createElement('div');
    wrapper.className = wrapperClassName(this.theme);

    const parent = this.textarea.parentNode;

    if (parent === null) {
      throw new Error(
        'Texyla: textarea nemá rodičovský element, nelze vytvořit editor.',
      );
    }

    parent.insertBefore(wrapper, this.textarea);

    // Wrapper si zapamatujeme hned – když cokoli níže selže,
    // destroyDom() už má co uklidit.
    this.wrapper = wrapper;

    // Přesunout textarea do wrapperu.
    wrapper.appendChild(this.textarea);
    this.ensureTexylaMarker();

    // Toolbar nad textareou.
    const dialogs = new DialogManager(wrapper);
    this.dialogs = dialogs;

    const built = buildToolbar(
      wrapper,
      this.config,
      this.textarea,
      (icon: string) =>
        iconUrl(this.assetsBase, this.theme, icon, this.assetsVersion),
      dialogs,
      (code, message) => {
        this.addError(code, message, 'error', 'instance');
      },
    );

    wrapper.insertBefore(built.element, this.textarea);
    this.toolbar = built.element;
    this.closeMenus = built.closeMenus;

    this.buildSystemButtons(built.system, dialogs);

    // Tlačítko náhledu a panel náhledu pod textareou.
    const preview = new PreviewView(this.previewStrings());
    preview.button.addEventListener('click', () => {
      this.togglePreview();
    });

    wrapper.appendChild(preview.button);
    wrapper.appendChild(preview.panel);
    this.preview = preview;

    ensureThemeStylesheet(this.assetsBase, this.theme, this.assetsVersion);
  }

  private destroyDom(): void {
    // Marker data-texyla jsme si přidali, tak ho zase odebereme.
    if (this.addedTexylaMarker) {
      this.textarea.removeAttribute('data-texyla');
      this.addedTexylaMarker = false;
    }

    this.preview = null;
    this.closeMenus?.();
    this.closeMenus = null;
    this.errorsButton = null;
    this.errorsBadge = null;
    this.dialogs?.close();
    this.dialogs = null;

    if (this.toolbar !== null) {
      this.toolbar.remove();
      this.toolbar = null;
    }

    if (this.wrapper !== null) {
      const wrapper = this.wrapper;

      if (wrapper.contains(this.textarea)) {
        if (wrapper.parentNode !== null) {
          // Vrátit textarea přesně na původní místo.
          wrapper.parentNode.insertBefore(this.textarea, wrapper);
        } else {
          wrapper.removeChild(this.textarea);
        }
      }

      wrapper.remove();
      this.wrapper = null;
    }
  }

  /**
   * CSS témat cílí na `textarea[data-texyla]`. PHP atribut posílá,
   * ale instance ho musí mít i při ruční inicializaci.
   */
  private ensureTexylaMarker(): void {
    if (this.textarea.hasAttribute('data-texyla')) {
      return;
    }

    this.textarea.setAttribute('data-texyla', '1');
    this.addedTexylaMarker = true;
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

  /**
   * Vytvoří nový náhled. Nemění, zda je náhled zobrazený – to dělá
   * tlačítko náhledu. Programová změna obsahu se tak neprojeví
   * přepnutím režimu.
   */
  refreshPreview(): void {
    this.loadPreview();
  }

  getElement(): HTMLTextAreaElement {
    return this.textarea;
  }

  // ── Náhled ────────────────────────────────────────────────────

  private togglePreview(): void {
    const preview = this.preview;

    if (preview === null) {
      return;
    }

    if (preview.isVisible()) {
      this.setPreviewVisible(false);
      return;
    }

    if (this.hasEndpoint()) {
      this.setPreviewVisible(true);
    } else {
      // Bez endpointu nemá smysl skrývat editor – jen ukážeme chybu.
      preview.setVisible(true);
    }

    this.loadPreview();
  }

  private setPreviewVisible(visible: boolean): void {
    const preview = this.preview;

    if (preview === null) {
      return;
    }

    preview.setVisible(visible);
    this.textarea.hidden = visible;

    if (this.toolbar !== null) {
      this.toolbar.hidden = visible;
    }
  }

  private loadPreview(): void {
    const preview = this.preview;

    if (preview === null) {
      return; // Instance ještě není inicializovaná.
    }

    const strings = this.previewStrings();
    const endpoint = this.endpoint;

    if (endpoint === null || endpoint === '') {
      preview.setError(strings.errorTitle, strings.missingEndpoint);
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

    preview.setLoading();

    requestPreview(
      endpoint,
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
        if (!this.isCurrentRequest(requestId)) {
          return;
        }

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
          preview.setError(
            strings.errorTitle,
            data.messages.error[0]?.message ?? strings.unknownError,
          );
          return;
        }

        preview.render(data.html ?? '');
      })
      .catch((err) => {
        if (!this.isCurrentRequest(requestId)) {
          return;
        }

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
          preview.setError(strings.errorTitle, err.message);
          return;
        }

        this.addError(
          'UNKNOWN_ERROR',
          'Neznámá chyba při aktualizaci náhledu.',
          'error',
          'instance',
        );
        preview.setError(strings.errorTitle, strings.unknownError);
      });
  }

  /** Odpovídá požadavek stále aktuální instanci a stavu? */
  private isCurrentRequest(requestId: number): boolean {
    return (
      requestId === this.requestCounter &&
      !this.lifecycle.is('destroying') &&
      !this.lifecycle.is('destroyed')
    );
  }

  private hasEndpoint(): boolean {
    return this.endpoint !== null && this.endpoint !== '';
  }

  private previewStrings(): PreviewStrings {
    const translations = getTranslations(this.config.config.locale);

    return {
      show: translations['preview.show'] ?? 'Náhled',
      hide: translations['preview.hide'] ?? 'Editovat',
      loading: translations['preview.loading'] ?? 'Načítám…',
      empty: translations['preview.empty'] ?? 'Žádný obsah',
      errorTitle: translations['preview.error'] ?? 'Chyba náhledu',
      missingEndpoint:
        translations['preview.missingEndpoint'] ??
        'Chybí atribut data-endpoint.',
      unknownError:
        translations['preview.unknownError'] ?? 'Neznámá chyba.',
      source: translations['preview.source'] ?? 'Zdrojové HTML',
    };
  }

  // ── Stavové prvky toolbaru ────────────────────────────────────

  private buildSystemButtons(
    system: HTMLElement,
    dialogs: DialogManager,
  ): void {
    const translations = getTranslations(this.config.config.locale);

    const errors = document.createElement('button');
    errors.type = 'button';
    errors.className = 'texyla-toolbar__btn texyla-toolbar__btn--errors';
    errors.title = translations['errors.title'] ?? 'Errors and warnings';
    errors.setAttribute('aria-label', errors.title);
    errors.dataset.action = 'errors';
    errors.hidden = true;

    const icon = document.createElement('span');
    icon.className = 'texyla-toolbar__glyph';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '⚠';
    errors.appendChild(icon);

    const badge = document.createElement('span');
    badge.className = 'texyla-toolbar__badge';
    badge.hidden = true;
    errors.appendChild(badge);

    errors.addEventListener('click', (event) => {
      event.preventDefault();
      this.showErrors(dialogs);
    });

    const about = document.createElement('button');
    about.type = 'button';
    about.className = 'texyla-toolbar__btn texyla-toolbar__btn--about';
    about.title = translations['about.title'] ?? 'About Texyla';
    about.setAttribute('aria-label', about.title);
    about.dataset.action = 'about';

    const logo = document.createElement('img');
    logo.className = 'texyla-toolbar__logo';
    logo.src = assetUrl(this.assetsBase, 'texyla.png', this.assetsVersion);
    logo.alt = '';
    about.appendChild(logo);

    about.addEventListener('click', (event) => {
      event.preventDefault();
      this.showAbout(dialogs);
    });

    system.appendChild(errors);
    system.appendChild(about);

    this.errorsButton = errors;
    this.errorsBadge = badge;

    this.refreshErrorsButton();
  }

  private refreshErrorsButton(): void {
    const button = this.errorsButton;

    if (button === null) {
      return;
    }

    const count = this.errors.length;
    const translations = getTranslations(this.config.config.locale);
    const title = translations['errors.title'] ?? 'Errors and warnings';

    button.hidden = count === 0;
    button.title = title;
    button.setAttribute(
      'aria-label',
      count === 0 ? title : `${title} (${count})`,
    );

    const badge = this.errorsBadge;

    if (badge !== null) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    }
  }

  private showErrors(dialogs: DialogManager): void {
    const translations = getTranslations(this.config.config.locale);

    void dialogs.openContent({
      title: translations['errors.title'] ?? 'Errors and warnings',
      content: buildErrorsContent(this.getErrors(), {
        empty: translations['errors.empty'] ?? 'No errors.',
        error: translations['errors.error'] ?? 'Error',
        warning: translations['errors.warning'] ?? 'Warning',
      }),
      closeLabel: translations['about.close'] ?? 'Close',
    });
  }

  private showAbout(dialogs: DialogManager): void {
    const translations = getTranslations(this.config.config.locale);

    const docFiles: Array<[string, string]> = [
      ['doc.editor', 'doc/cs/editor.md'],
      ['doc.api', 'doc/cs/api.md'],
      ['doc.configuration', 'doc/cs/configuration.md'],
      ['doc.jsonContract', 'doc/cs/json-contract.md'],
      ['doc.security', 'doc/cs/security.md'],
    ];

    const docs = docFiles.map(([key, path]) => ({
      label: translations[key] ?? path,
      href: assetUrl(this.assetsBase, path, this.assetsVersion),
    }));

    void dialogs.openContent({
      title: translations['about.title'] ?? 'About Texyla',
      content: buildAboutContent({
        strings: {
          version: translations['about.version'] ?? 'Version',
          tagline:
            translations['about.tagline'] ??
            'Universal Texy! editor and preview library.',
          docs: translations['about.docs'] ?? 'Documentation',
          website: translations['about.website'] ?? 'Website',
        },
        version: VERSION,
        logoUrl: assetUrl(this.assetsBase, 'texyla.png', this.assetsVersion),
        docs,
        website: 'https://texyla.krteczek.com',
      }),
      closeLabel: translations['about.close'] ?? 'Close',
    });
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
    this.refreshErrorsButton();
  }

  getErrors(): ReadonlyArray<TexylaError> {
    return Object.freeze([...this.errors]);
  }

  clearErrors(): void {
    this.errors.length = 0;
    this.refreshErrorsButton();
  }
}
