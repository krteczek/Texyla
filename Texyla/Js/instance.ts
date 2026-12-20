import type {
  TexylaConfigPayload,
  TexylaEditor,
  TexylaError,
  TexylaErrorSource,
  TexylaMessageParams,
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
import {
  getAvailableLanguages,
  getTranslations,
  localizeMessage,
  resolveLanguage,
} from './button-registry.js';
import {
  assetUrl,
  ensureThemeStylesheet,
  iconUrl,
  normalizeAssetsBase,
  normalizeThemeName,
  wrapperClassName,
} from './theme.js';


/**
 * Dokumentace k serverovému stropu. Odkaz se zobrazí jen u varování
 * `SERVER_*`, protože ta vznikají právě protnutím klientské konfigurace
 * se serverovým stropem.
 */
const SERVER_CAP_DOCS: Record<'cs' | 'en', string> = {
  cs: 'https://github.com/krteczek/Texyla/blob/HEAD/Texyla/doc/cs/security.md#serverov%C3%BD-strop',
  en: 'https://github.com/krteczek/Texyla/blob/HEAD/Texyla/doc/en/security.md#server-ceiling-optional',
};

/**
 * Parametry pro překlad zprávy. Starší pole `syntax` se bere jako parametr
 * `syntax`, takže `{syntax}` v překladu funguje i pro varování bez `params`.
 */
function messageParams(message: {
  params?: TexylaMessageParams;
  syntax?: string;
}): TexylaMessageParams {
  return message.syntax === undefined
    ? { ...message.params }
    : { syntax: message.syntax, ...message.params };
}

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
  /** Jazyk rozhraní editoru (nezávislý na typografickém config.locale). */
  private language: string;
  /** Zobrazit v toolbaru tlačítko přepnutí jazyka? */
  private readonly languageSwitch: boolean;
  /** Velikost databázového pole v bajtech pro počítadlo, nebo null. */
  private readonly maxBytes: number | null;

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
  /** Původní stav hidden textarey před inicializací (kvůli obnovení). */
  private readonly originalHidden: boolean;
  /** Je náhled zobrazený? Textarea je kvůli němu skrytá. */
  private previewVisible = false;
  /** Počítadlo bajtů pod textareou (jen když je nastavený maxBytes). */
  private byteCounter: HTMLElement | null = null;
  private readonly onTextareaInput = (): void => {
    this.updateByteCounter();
  };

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
    this.language = resolveLanguage(textarea.getAttribute('data-lang'));
    this.languageSwitch = textarea.hasAttribute('data-lang-switch');
    this.maxBytes = parseMaxBytes(
      textarea.getAttribute('data-texyla-max-bytes'),
    );
    this.originalHidden = textarea.hidden;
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
          'The data-endpoint attribute is missing. The preview will not work.',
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
      this.language,
    );

    wrapper.insertBefore(built.element, this.textarea);
    this.toolbar = built.element;
    this.closeMenus = built.closeMenus;

    this.buildSystemButtons(built.system, dialogs);

    // Počítadlo bajtů pod textareou (jen s nastaveným limitem).
    if (this.maxBytes !== null) {
      const counter = document.createElement('div');
      counter.className = 'texyla-byte-counter';
      wrapper.appendChild(counter);
      this.byteCounter = counter;
      this.textarea.addEventListener('input', this.onTextareaInput);
      this.updateByteCounter();
    }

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

    // Náhled textareu skryl, tak ji vrať do původního stavu.
    if (this.previewVisible) {
      this.textarea.hidden = this.originalHidden;
      this.previewVisible = false;
    }

    this.preview = null;
    this.textarea.removeEventListener('input', this.onTextareaInput);
    this.byteCounter = null;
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
    this.updateByteCounter();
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

  getLanguage(): string {
    return this.language;
  }

  /**
   * Přepne jazyk rozhraní. Neznámý jazyk se ignoruje. Toolbar, dialogy
   * a náhled se sestaví znovu, obsah textarey zůstává beze změny.
   */
  setLanguage(language: string): void {
    const requested = language.trim().toLowerCase();

    if (!getAvailableLanguages().includes(requested)) {
      return;
    }

    if (requested === this.language) {
      return;
    }

    this.language = requested;

    if (!this.lifecycle.is('ready')) {
      return;
    }

    this.abortController?.abort();
    this.abortController = null;
    this.requestCounter++;

    try {
      this.destroyDom();
      this.buildDom();
    } catch (err) {
      this.cleanupAfterFailedInit();
      this.lifecycle.transitionTo('failed');
      throw err;
    }
  }

  /** Další jazyk v pořadí (pro tlačítko přepnutí). */
  private nextLanguage(): string {
    const languages = getAvailableLanguages();
    const index = languages.indexOf(this.language);

    return languages[(index + 1) % languages.length] ?? this.language;
  }

  // ── Náhled ────────────────────────────────────────────────────

  private togglePreview(): void {
    const preview = this.preview;

    if (preview === null) {
      return;
    }

    if (preview.isVisible()) {
      // Návrat do editoru ruší i rozběhnutý požadavek na náhled.
      this.abortController?.abort();
      preview.cancelLoading();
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

    this.previewVisible = visible;
    preview.setVisible(visible);
    this.textarea.hidden = visible ? true : this.originalHidden;

    if (this.byteCounter !== null) {
      this.byteCounter.hidden = visible;
    }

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
        'The data-endpoint attribute is missing. The preview cannot be updated.',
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
          urlPolicy: this.config.urlPolicy,
          htmlOutput: this.config.htmlOutput,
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
            err.params,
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
            w.params,
          );
        }

        if (!data.success) {
          const first = data.messages.error[0];

          preview.setError(
            strings.errorTitle,
            first === undefined
              ? strings.unknownError
              : localizeMessage(
                  this.language,
                  first.code,
                  first.message,
                  messageParams(first),
                ),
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
            err.code === 'ENDPOINT_NETWORK_ERROR' ||
            err.code === 'ENDPOINT_TIMEOUT'
              ? 'endpoint'
              : 'instance';

          this.addError(err.code, err.message, 'error', source);
          preview.setError(
            strings.errorTitle,
            localizeMessage(this.language, err.code, err.message),
          );
          return;
        }

        this.addError(
          'UNKNOWN_ERROR',
          'Unknown error while updating the preview.',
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

  /**
   * Přepočítá počítadlo bajtů podle skutečné UTF-8 délky textu
   * (české písmeno 2 B, CJK 3 B, emoji 4 B) a ukáže zbývající místo.
   * Jen zobrazuje a varuje – psaní ani náhled neblokuje.
   */
  private updateByteCounter(): void {
    const counter = this.byteCounter;
    const maxBytes = this.maxBytes;

    if (counter === null || maxBytes === null) {
      return;
    }

    const used = new TextEncoder().encode(this.textarea.value).length;
    const remaining = maxBytes - used;
    const translations = getTranslations(this.language);
    const format = new Intl.NumberFormat(this.language);

    counter.dataset.used = String(used);
    counter.dataset.remaining = String(remaining);
    counter.classList.toggle('texyla-byte-counter--over', remaining < 0);
    counter.textContent =
      remaining >= 0
        ? (translations['counter.remaining'] ?? '{remaining} B left of {max} B')
            .replace('{remaining}', format.format(remaining))
            .replace('{max}', format.format(maxBytes))
        : (translations['counter.over'] ?? '{over} B over the {max} B limit')
            .replace('{over}', format.format(-remaining))
            .replace('{max}', format.format(maxBytes));
  }

  private previewStrings(): PreviewStrings {
    const translations = getTranslations(this.language);

    return {
      show: translations['preview.show'] ?? 'Preview',
      hide: translations['preview.hide'] ?? 'Edit',
      loading: translations['preview.loading'] ?? 'Loading…',
      empty: translations['preview.empty'] ?? 'No content',
      errorTitle: translations['preview.error'] ?? 'Preview error',
      missingEndpoint:
        translations['preview.missingEndpoint'] ??
        'The data-endpoint attribute is missing.',
      unknownError:
        translations['preview.unknownError'] ?? 'Unknown error.',
      source: translations['preview.source'] ?? 'Source HTML',
    };
  }

  // ── Stavové prvky toolbaru ────────────────────────────────────

  private buildSystemButtons(
    system: HTMLElement,
    dialogs: DialogManager,
  ): void {
    const translations = getTranslations(this.language);

    const errors = document.createElement('button');
    errors.type = 'button';
    errors.className = 'texyla-toolbar__btn texyla-toolbar__btn--errors';
    errors.title = translations['errors.title'] ?? 'Errors and warnings';
    errors.setAttribute('aria-label', errors.title);
    errors.dataset.action = 'errors';
    errors.hidden = true;

    if (this.theme === 'classic') {
      const warningIcon = document.createElement('img');
      warningIcon.src = iconUrl(
        this.assetsBase,
        this.theme,
        'icons-svg/Error.svg',
        this.assetsVersion,
      );
      warningIcon.alt = '';
      warningIcon.className = 'texyla-toolbar__icon';
      warningIcon.addEventListener('error', () => {
        errors.dataset.noIcon = '1';
      });
      errors.appendChild(warningIcon);
    }

    const glyph = document.createElement('span');
    glyph.className = 'texyla-toolbar__glyph';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = '⚠';
    errors.appendChild(glyph);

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

    if (this.languageSwitch) {
      const language = document.createElement('button');
      language.type = 'button';
      language.className = 'texyla-toolbar__btn texyla-toolbar__btn--language';
      language.title = translations['language.switch'] ?? 'Change language';
      language.setAttribute('aria-label', language.title);
      language.dataset.action = 'language';

      if (this.theme === 'classic') {
        const flag = document.createElement('img');
        flag.src = iconUrl(
          this.assetsBase,
          this.theme,
          `flags/${this.language}.svg`,
          this.assetsVersion,
        );
        flag.alt = '';
        flag.className = 'texyla-toolbar__icon texyla-toolbar__flag';
        flag.addEventListener('error', () => {
          language.dataset.noIcon = '1';
        });
        language.appendChild(flag);
      }

      const code = document.createElement('span');
      code.className = 'texyla-toolbar__glyph';
      code.textContent = this.language.toUpperCase();
      language.appendChild(code);

      language.addEventListener('click', (event) => {
        event.preventDefault();
        this.setLanguage(this.nextLanguage());
      });

      system.appendChild(language);
    }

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
    const translations = getTranslations(this.language);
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
    const translations = getTranslations(this.language);
    const hasServerWarning = this.errors.some((error) =>
      error.code.startsWith('SERVER_'),
    );
    const docsLanguage = this.language === 'en' ? 'en' : 'cs';

    void dialogs.openContent({
      title: translations['errors.title'] ?? 'Errors and warnings',
      content: buildErrorsContent(
        this.localizedErrors(),
        {
          empty: translations['errors.empty'] ?? 'No errors.',
          error: translations['errors.error'] ?? 'Error',
          warning: translations['errors.warning'] ?? 'Warning',
        },
        hasServerWarning
          ? {
              label:
                translations['errors.serverCapDocs'] ??
                'How the server ceiling works',
              href: SERVER_CAP_DOCS[docsLanguage],
            }
          : undefined,
      ),
      closeLabel: translations['about.close'] ?? 'Close',
    });
  }

  private showAbout(dialogs: DialogManager): void {
    const translations = getTranslations(this.language);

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
        website: 'https://texyla.krteczek.cz',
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
    params?: TexylaMessageParams,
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
    if (params !== undefined) {
      error.params = params;
    }

    // Stejná zpráva se neopakuje: opakovaný náhled se stejným výsledkem
    // nesmí seznam chyb nafukovat duplicitami.
    const duplicate = this.errors.some(
      (existing) =>
        existing.code === error.code &&
        existing.message === error.message &&
        existing.severity === error.severity &&
        existing.source === error.source &&
        existing.syntax === error.syntax &&
        JSON.stringify(existing.params ?? null) ===
          JSON.stringify(error.params ?? null),
    );

    if (duplicate) {
      return;
    }

    this.errors.push(error);
    this.refreshErrorsButton();
  }

  /** Chyby s textem přeloženým do jazyka editoru (jen pro zobrazení). */
  private localizedErrors(): TexylaError[] {
    return this.errors.map((error) => ({
      ...error,
      message: localizeMessage(
        this.language,
        error.code,
        error.message,
        messageParams(error),
      ),
    }));
  }

  getErrors(): ReadonlyArray<TexylaError> {
    return Object.freeze([...this.errors]);
  }

  clearErrors(): void {
    this.errors.length = 0;
    this.refreshErrorsButton();
  }
}

/**
 * Načte limit počítadla z atributu data-texyla-max-bytes.
 * Neplatná hodnota počítadlo prostě nezapne.
 */
function parseMaxBytes(raw: string | null): number | null {
  if (raw === null || !/^[0-9]+$/.test(raw.trim())) {
    return null;
  }

  const value = Number(raw.trim());

  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
