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
import { getToolbarMap } from './button-registry.js';
import { DialogManager } from './dialog.js';
import { buildAboutContent } from './about.js';
import { buildErrorsContent } from './notices.js';
import { VERSION } from './version.js';
import { PreviewView } from './preview.js';
import type { PreviewStrings } from './preview.js';
import {
  BAKED_LANGUAGES,
  DEFAULT_LANGUAGE,
  getLanguageName,
  getTranslations,
  isLanguageReady,
  loadLanguageIndex,
  loadLanguagePack,
  localizeMessage,
  normalizeLanguageCode,
  parseLanguageList,
  resolveLanguage,
} from './language.js';
import type { LanguageSource } from './language.js';
import {
  assetUrl,
  ensureThemeStylesheet,
  iconUrl,
  normalizeAssetsBase,
  normalizeThemeName,
  wrapperClassName,
} from './theme.js';


/**
 * Documentation for the server ceiling. The link is shown only for `SERVER_*`
 * warnings, because those arise precisely from intersecting the client
 * configuration with the server ceiling.
 */
const DOCS_BASE: Record<'cs' | 'en', string> = {
  cs: 'https://texyla.krteczek.cz/dokumentace/',
  en: 'https://texyla.krteczek.cz/en/docs/',
};

const SERVER_CAP_DOCS: Record<'cs' | 'en', string> = {
  cs: `${DOCS_BASE.cs}security.html#serverovy-strop`,
  en: `${DOCS_BASE.en}security.html#server-ceiling`,
};

/**
 * Parameters for translating a message. The older `syntax` field is taken as the
 * `syntax` parameter, so `{syntax}` in a translation also works for warnings without `params`.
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
 * A single editor instance. Externally it implements TexylaEditor;
 * internally it holds the state, configuration, its own DOM and lifecycle.
 */
export class Instance implements TexylaEditor {
  readonly textarea: HTMLTextAreaElement;
  readonly config: TexylaConfigPayload;
  readonly options: TexylaOptions;
  readonly lifecycle: Lifecycle;

  private readonly onDestroyed: ((instance: Instance) => void) | undefined;
  private readonly onInitFailed:
    | ((instance: Instance, error: unknown) => void)
    | undefined;
  /**
   * Registry cleanup after a failed DOM rebuild of a running instance
   * (language switch). Separate from onInitFailed: the caller of the
   * synchronous switch gets the exception, the asynchronous one logs
   * it, and neither is an initialization failure.
   */
  private readonly onRebuildFailed:
    | ((instance: Instance, error: unknown) => void)
    | undefined;
  private readonly errors: TexylaError[] = [];

  private readonly endpoint: string | null;
  private readonly theme: string;
  private readonly assetsBase: string;
  private readonly assetsVersion: string | null;
  /**
   * Editor interface language the editor actually speaks right now
   * (independent of the typographic config.locale). While an external
   * language pack is still loading during initialization this stays the
   * default, so `getLanguage()` never claims a language without texts.
   */
  private language: string;
  /** Language requested for initialization (`data-lang`), before any load. */
  private initialLanguage: string;
  /** Languages the switch button cycles through, in order. */
  private languageList: string[];
  /** Was the list given by `data-lang-list`? Then no index is fetched. */
  private readonly hasLanguageListAttribute: boolean;
  /** Show the language-switch button in the toolbar? */
  private readonly languageSwitch: boolean;
  /**
   * Counter of language requests. Every new request (and destroy) bumps
   * it, so a pack that arrives late for a superseded request is dropped.
   */
  private languageRequestCounter = 0;
  /** Database field size in bytes for the counter, or null. */
  private readonly maxBytes: number | null;

  private abortController: AbortController | null = null;
  private requestCounter = 0;

  /** The created wrapper (contains the toolbar, textarea and preview). */
  private wrapper: HTMLElement | null = null;
  /** The created toolbar. */
  private toolbar: HTMLElement | null = null;
  /** The created preview. */
  private preview: PreviewView | null = null;
  /** This instance's dialog manager. */
  private dialogs: DialogManager | null = null;
  /** Closing of the open toolbar menus (on destroy). */
  private closeMenus: (() => void) | null = null;
  /** The errors button and its badge. */
  private errorsButton: HTMLButtonElement | null = null;
  private errorsBadge: HTMLElement | null = null;
  /** Did Texyla add the data-texyla marker to the textarea? (for cleanup) */
  private addedTexylaMarker = false;
  /** The textarea's original hidden state before initialization (for restoration). */
  private readonly originalHidden: boolean;
  /** Is the preview shown? The textarea is hidden because of it. */
  private previewVisible = false;
  /**
   * Did Texyla remove `required` from the textarea for the preview?
   * A hidden required field blocks form submission with nowhere to show
   * the validation message, so it is suspended while the preview is
   * shown and restored when editing resumes (or on destroy).
   */
  private requiredSuspended = false;
  /** Byte counter under the textarea (only when maxBytes is set). */
  private byteCounter: HTMLElement | null = null;
  private readonly onTextareaInput = (): void => {
    this.updateByteCounter();
  };

  constructor(
    textarea: HTMLTextAreaElement,
    config: TexylaConfigPayload,
    options: TexylaOptions,
    onDestroyed?: (instance: Instance) => void,
    onInitFailed?: (instance: Instance, error: unknown) => void,
    onRebuildFailed?: (instance: Instance, error: unknown) => void,
  ) {
    this.textarea = textarea;
    this.config = config;
    this.options = options;
    this.lifecycle = new Lifecycle();
    this.onDestroyed = onDestroyed;
    this.onInitFailed = onInitFailed;
    this.onRebuildFailed = onRebuildFailed;
    this.endpoint = textarea.getAttribute('data-endpoint');
    this.theme = normalizeThemeName(textarea.getAttribute('data-theme'));
    this.assetsBase = normalizeAssetsBase(
      textarea.getAttribute('data-assets-base'),
    );
    this.assetsVersion = textarea.getAttribute('data-assets-version');
    this.initialLanguage = resolveLanguage(textarea.getAttribute('data-lang'));
    // Until an external pack is loaded the editor speaks the default.
    this.language = isLanguageReady(this.initialLanguage, this.languageSource())
      ? this.initialLanguage
      : DEFAULT_LANGUAGE;
    const languageList = parseLanguageList(
      textarea.getAttribute('data-lang-list'),
    );
    this.hasLanguageListAttribute = languageList !== null;
    this.languageList = languageList ?? [...BAKED_LANGUAGES];
    this.includeInLanguageList(this.initialLanguage);
    this.languageSwitch = textarea.hasAttribute('data-lang-switch');
    this.maxBytes = parseMaxBytes(
      textarea.getAttribute('data-texyla-max-bytes'),
    );
    this.originalHidden = textarea.hidden;
  }

  /** This instance's language-pack source (its own assets base + version). */
  private languageSource(): LanguageSource {
    return { assetsBase: this.assetsBase, assetsVersion: this.assetsVersion };
  }

  init(): void {
    this.lifecycle.transitionTo('initializing');

    try {
      // Converting warnings from PHP into instance errors.
      for (const warning of this.config.warnings) {
        this.addError(
          warning.code,
          warning.message,
          'warning',
          'config',
          warning.syntax,
          warning.params,
        );
      }

      // Validate the toolbar map synchronously, before any asynchronous
      // language load: an invalid map must fail init() itself, not the
      // background build after the pack arrives.
      getToolbarMap(this.config.toolbar);

      if (!this.hasEndpoint()) {
        this.addError(
          'MISSING_ENDPOINT',
          'The data-endpoint attribute is missing. The preview will not work.',
          'warning',
          'instance',
        );
      }
    } catch (err) {
      this.cleanupAfterFailedInit();
      this.lifecycle.transitionTo('failed');
      throw err;
    }

    this.loadLanguageIndexInBackground();

    if (isLanguageReady(this.initialLanguage, this.languageSource())) {
      this.language = this.initialLanguage;
      this.finishInit();
      return;
    }

    // An external language: wait for its pack before building the DOM,
    // so the toolbar never appears half-translated. The instance stays
    // `initializing`; on failure or timeout it builds in the default
    // language instead. `setLanguage()` or `destroy()` meanwhile bumps
    // the request counter and this late answer is dropped.
    const requestId = ++this.languageRequestCounter;
    const requested = this.initialLanguage;

    void loadLanguagePack(requested, this.assetsBase, this.assetsVersion).then(
      (pack) => {
        if (
          requestId !== this.languageRequestCounter ||
          !this.lifecycle.is('initializing')
        ) {
          return;
        }

        this.language = pack === null ? DEFAULT_LANGUAGE : requested;
        this.finishInitInBackground();
      },
    );
  }

  /** Builds the DOM and marks the instance ready (synchronous init). */
  private finishInit(): void {
    try {
      this.buildDom();
      this.lifecycle.transitionTo('ready');
    } catch (err) {
      this.cleanupAfterFailedInit();
      this.lifecycle.transitionTo('failed');
      throw err;
    }
  }

  /**
   * The same after an asynchronous language load. There is no caller left
   * to throw to, so a build failure is logged and the instance fails.
   */
  private finishInitInBackground(): void {
    try {
      this.finishInit();
    } catch (err) {
      // No caller is left to throw to: log it and let the library remove
      // the failed instance from the registry and record a global error,
      // instead of leaving a dead instance behind.
      console.error('Texyla: initialization failed:', err);
      this.onInitFailed?.(this, err);
    }
  }

  /**
   * Without `data-lang-list`, the switch button's list comes from
   * `lang/index.json`. It is fetched in the background and only updates
   * the list for the next switch — the DOM is not rebuilt for it.
   * The host's attribute always wins and no index is fetched then.
   */
  private loadLanguageIndexInBackground(): void {
    if (!this.languageSwitch || this.hasLanguageListAttribute) {
      return;
    }

    void loadLanguageIndex(this.assetsBase, this.assetsVersion).then(
      (languages) => {
        if (
          languages === null ||
          this.lifecycle.is('destroying') ||
          this.lifecycle.is('destroyed')
        ) {
          return;
        }

        this.languageList = languages;
        // Keep the current language reachable even when the index does
        // not name it (e.g. a manually added pack file).
        this.includeInLanguageList(this.language);
        this.includeInLanguageList(this.initialLanguage);
      },
    );
  }

  /** Appends a language to the switch list when it is not there yet. */
  private includeInLanguageList(code: string): void {
    if (!this.languageList.includes(code)) {
      this.languageList.push(code);
    }
  }

  destroy(): void {
    if (this.lifecycle.is('destroyed') || this.lifecycle.is('destroying')) {
      return;
    }

    // Cancel a pending language load: its late answer must not build
    // the DOM of a destroyed instance.
    this.languageRequestCounter++;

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
    // Wrapper around the whole editor.
    const wrapper = document.createElement('div');
    wrapper.className = wrapperClassName(this.theme);

    const parent = this.textarea.parentNode;

    if (parent === null) {
      throw new Error(
        'Texyla: textarea nemá rodičovský element, nelze vytvořit editor.',
      );
    }

    parent.insertBefore(wrapper, this.textarea);

    // Remember the wrapper right away – if anything below fails,
    // destroyDom() already has something to clean up.
    this.wrapper = wrapper;

    // Move the textarea into the wrapper.
    wrapper.appendChild(this.textarea);
    this.ensureTexylaMarker();

    // Toolbar above the textarea.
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
      this.languageSource(),
    );

    wrapper.insertBefore(built.element, this.textarea);
    this.toolbar = built.element;
    this.closeMenus = built.closeMenus;

    this.buildSystemButtons(built.system, dialogs);

    // Byte counter under the textarea (only with a limit set).
    if (this.maxBytes !== null) {
      const counter = document.createElement('div');
      counter.className = 'texyla-byte-counter';
      wrapper.appendChild(counter);
      this.byteCounter = counter;
      this.textarea.addEventListener('input', this.onTextareaInput);
      this.updateByteCounter();
    }

    // Preview button and preview panel under the textarea.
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
    // We added the data-texyla marker ourselves, so remove it again.
    if (this.addedTexylaMarker) {
      this.textarea.removeAttribute('data-texyla');
      this.addedTexylaMarker = false;
    }

    // The preview hid the textarea, so restore it to its original state.
    if (this.previewVisible) {
      this.textarea.hidden = this.originalHidden;
      this.previewVisible = false;
    }
    this.restoreRequired();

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
          // Put the textarea back exactly where it was.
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
   * Theme CSS targets `textarea[data-texyla]`. PHP sends the attribute,
   * but the instance must have it even with manual initialization.
   */
  private ensureTexylaMarker(): void {
    if (this.textarea.hasAttribute('data-texyla')) {
      return;
    }

    this.textarea.setAttribute('data-texyla', '1');
    this.addedTexylaMarker = true;
  }

  // ── Public instance API ───────────────────────────────────────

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
   * Creates a new preview. It does not change whether the preview is shown –
   * that is what the preview button does. A programmatic content change thus
   * does not manifest as a mode switch.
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
   * Switches the interface language. An invalid code is ignored. A baked
   * or already loaded language rebuilds the toolbar, dialogs and preview
   * at once; an external one is fetched first and the rebuild happens
   * when its pack arrives — a superseded request's late answer is
   * dropped, and a failed load keeps the current language. The textarea
   * content remains unchanged. `getLanguage()` reports the language the
   * editor actually speaks, so it changes only with the rebuild.
   */
  setLanguage(language: string): void {
    const requested = normalizeLanguageCode(language);

    if (requested === null) {
      return;
    }

    if (
      this.lifecycle.is('destroying') ||
      this.lifecycle.is('destroyed') ||
      this.lifecycle.is('failed')
    ) {
      return;
    }

    // Every accepted request supersedes a pending one, even a request
    // for the language already in use.
    const requestId = ++this.languageRequestCounter;

    if (this.lifecycle.is('created')) {
      // Not initialized yet: remember the wish for init().
      this.initialLanguage = requested;
      this.language = isLanguageReady(requested, this.languageSource())
        ? requested
        : DEFAULT_LANGUAGE;
      this.includeInLanguageList(requested);
      return;
    }

    if (isLanguageReady(requested, this.languageSource())) {
      if (this.lifecycle.is('ready') && requested === this.language) {
        return; // Already speaking it; the pending request is cancelled.
      }

      this.language = requested;
      this.includeInLanguageList(requested);

      if (this.lifecycle.is('initializing')) {
        // Still waiting for the initial pack: build now, in this language.
        try {
          this.finishInit();
        } catch (err) {
          // The caller gets the exception, and the registry must not
          // keep the failed instance either.
          this.onInitFailed?.(this, err);
          throw err;
        }
      } else if (this.lifecycle.is('ready')) {
        this.rebuildDom();
      }

      return;
    }

    const initializing = this.lifecycle.is('initializing');

    void loadLanguagePack(requested, this.assetsBase, this.assetsVersion).then(
      (pack) => {
        if (requestId !== this.languageRequestCounter) {
          return; // A newer request (or destroy) superseded this one.
        }

        if (initializing) {
          if (!this.lifecycle.is('initializing')) {
            return;
          }

          // Initialization was waiting: build in the loaded language,
          // or in the default when the pack could not be loaded.
          this.language = pack === null ? DEFAULT_LANGUAGE : requested;
          this.includeInLanguageList(this.language);
          this.finishInitInBackground();
          return;
        }

        if (pack === null || !this.lifecycle.is('ready')) {
          return; // Keep speaking the current language.
        }

        this.language = requested;
        this.includeInLanguageList(requested);

        try {
          this.rebuildDom();
        } catch (err) {
          console.error('Texyla: switching the language failed:', err);
        }
      },
    );
  }

  /** Rebuilds the DOM in the current language, dropping the preview. */
  private rebuildDom(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.requestCounter++;

    try {
      this.destroyDom();
      this.buildDom();
    } catch (err) {
      // A failed rebuild of a running instance is not a failed
      // initialization: the DOM is already gone, so the instance
      // cannot keep serving. Clean up without masking the original
      // error, mark the instance failed and let the library drop it
      // from the registry, so a repeated init() retries instead of
      // returning this dead instance.
      try {
        this.cleanupAfterFailedInit();
      } catch {
        // The rebuild error below is the one the caller must see.
      }
      this.lifecycle.transitionTo('failed');
      this.onRebuildFailed?.(this, err);
      throw err;
    }
  }

  /** The next language in this instance's list (for the switch button). */
  private nextLanguage(): string {
    const languages = this.languageList;
    const index = languages.indexOf(this.language);

    return languages[(index + 1) % languages.length] ?? this.language;
  }

  // ── Preview ───────────────────────────────────────────────────

  private togglePreview(): void {
    const preview = this.preview;

    if (preview === null) {
      return;
    }

    if (preview.isVisible()) {
      // Returning to the editor also cancels an in-flight preview request.
      this.abortController?.abort();
      preview.cancelLoading();
      this.setPreviewVisible(false);
      return;
    }

    if (this.hasEndpoint()) {
      this.setPreviewVisible(true);
    } else {
      // Without an endpoint there is no point hiding the editor – just show an error.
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

    if (visible) {
      this.suspendRequired();
    } else {
      this.restoreRequired();
    }

    if (this.byteCounter !== null) {
      this.byteCounter.hidden = visible;
    }

    if (this.toolbar !== null) {
      this.toolbar.hidden = visible;
    }
  }

  private suspendRequired(): void {
    if (!this.requiredSuspended && this.textarea.required) {
      this.textarea.required = false;
      this.requiredSuspended = true;
    }
  }

  private restoreRequired(): void {
    if (this.requiredSuspended) {
      // If the host re-added `required` during the preview it is already
      // set and stays; otherwise put back what Texyla removed. A host
      // clearing `required` during the preview cannot be told apart from
      // Texyla's own removal, so the original state wins.
      this.textarea.required = true;
      this.requiredSuspended = false;
    }
  }

  private loadPreview(): void {
    const preview = this.preview;

    if (preview === null) {
      return; // The instance is not initialized yet.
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

        // Errors from the endpoint (also on success: false).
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

        // Warnings from the endpoint (also on success: true).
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
                  this.languageSource(),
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
            localizeMessage(this.language, err.code, err.message, {}, this.languageSource()),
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

  /** Does the request still match the current instance and state? */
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
   * Recalculates the byte counter from the text's actual UTF-8 length
   * (a Czech letter 2 B, CJK 3 B, emoji 4 B) and shows the remaining space.
   * It only displays and warns – it blocks neither typing nor the preview.
   */
  private updateByteCounter(): void {
    const counter = this.byteCounter;
    const maxBytes = this.maxBytes;

    if (counter === null || maxBytes === null) {
      return;
    }

    const used = new TextEncoder().encode(this.textarea.value).length;
    const remaining = maxBytes - used;
    const translations = getTranslations(this.language, this.languageSource());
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
    const translations = getTranslations(this.language, this.languageSource());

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

  // ── Toolbar status elements ───────────────────────────────────

  private buildSystemButtons(
    system: HTMLElement,
    dialogs: DialogManager,
  ): void {
    const translations = getTranslations(this.language, this.languageSource());

    const errors = document.createElement('button');
    errors.type = 'button';
    errors.className = 'texyla-toolbar__btn texyla-toolbar__btn--errors';
    errors.title = translations['errors.title'] ?? 'Errors and warnings';
    errors.setAttribute('aria-label', errors.title);
    errors.dataset.action = 'errors';
    errors.hidden = true;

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
      // A pack may name its language in itself (e.g. Deutsch); that name
      // is the most recognizable title for the switch button.
      language.title =
        getLanguageName(this.language, this.languageSource()) ??
        translations['language.switch'] ??
        'Change language';
      language.setAttribute('aria-label', language.title);
      language.dataset.action = 'language';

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
    const translations = getTranslations(this.language, this.languageSource());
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
    const translations = getTranslations(this.language, this.languageSource());
    const hasServerWarning = this.errors.some((error) =>
      error.code.startsWith('SERVER_'),
    );
    const docsLanguage = this.language === 'cs' ? 'cs' : 'en';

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
    const translations = getTranslations(this.language, this.languageSource());

    const docsLanguage = this.language === 'cs' ? 'cs' : 'en';
    const docPages: Array<[string, string]> = [
      ['doc.editor', 'editor.html'],
      ['doc.api', 'api.html'],
      ['doc.configuration', 'configuration.html'],
      ['doc.jsonContract', 'json-contract.html'],
      ['doc.security', 'security.html'],
    ];

    const docs = docPages.map(([key, page]) => ({
      label: translations[key] ?? page,
      href: DOCS_BASE[docsLanguage] + page,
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

  // ── Errors and warnings ───────────────────────────────────────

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

    // The same message is not repeated: a repeated preview with the same result
    // must not inflate the error list with duplicates.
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

  /** Errors with text translated into the editor language (for display only). */
  private localizedErrors(): TexylaError[] {
    return this.errors.map((error) => ({
      ...error,
      message: localizeMessage(
        this.language,
        error.code,
        error.message,
        messageParams(error),
        this.languageSource(),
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
 * Loads the counter limit from the data-texyla-max-bytes attribute.
 * An invalid value simply does not enable the counter.
 */
function parseMaxBytes(raw: string | null): number | null {
  if (raw === null || !/^[0-9]+$/.test(raw.trim())) {
    return null;
  }

  const value = Number(raw.trim());

  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
