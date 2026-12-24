import { Library } from './library.js';
import { VERSION } from './version.js';
import type { TexylaEditor, TexylaError, TexylaOptions } from './types.js';

/**
 * This is where the single global window.Texyla object is created.
 * If it already exists, the library MUST NOT overwrite it.
 */

interface TexylaGlobal {
  readonly version: string;
  init(textarea: HTMLTextAreaElement, options?: TexylaOptions): TexylaEditor;
  initAll(root?: ParentNode, options?: TexylaOptions): TexylaEditor[];
  getInstance(textarea: HTMLTextAreaElement): TexylaEditor | null;
  getInstances(): ReadonlyArray<TexylaEditor>;
  destroy(textarea: HTMLTextAreaElement): void;
  destroyAll(): void;
  /** Returns the library's global errors (e.g. from initAll). */
  getGlobalErrors(): ReadonlyArray<TexylaError>;
  /** Clears the library's global errors. */
  clearGlobalErrors(): void;
}

declare global {
  interface Window {
    Texyla?: TexylaGlobal;
  }
}

function install(): void {
  if (typeof window === 'undefined') {
    throw new Error('Texyla: vyžaduje prohlížečové prostředí (window).');
  }

  if (window.Texyla !== undefined) {
    throw new Error(
      'Texyla: window.Texyla již existuje. Knihovna jej nesmí přepsat.'
    );
  }

  const library = new Library();

  const api: TexylaGlobal = {
    version: VERSION,
    init: (textarea, options) => library.init(textarea, options ?? {}),
    initAll: (root, options) => library.initAll(root ?? document, options ?? {}),
    getInstance: (textarea) => library.getInstance(textarea),
    getInstances: () => library.getInstances(),
    destroy: (textarea) => library.destroy(textarea),
    destroyAll: () => library.destroyAll(),
    getGlobalErrors: () => library.getGlobalErrors(),
    clearGlobalErrors: () => library.clearGlobalErrors(),
  };

  window.Texyla = api;

  // In index.ts, at the end of install()
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.Texyla?.initAll();
    });
  } else {
    window.Texyla?.initAll();
  }
}

install();

export type {
  TexylaEditor,
  TexylaError,
  TexylaTexyConfig,
  TexylaOptions,
} from './types.js';