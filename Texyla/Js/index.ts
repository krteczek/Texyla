import { Library } from './library.js';
import { VERSION } from './version.js';
import type { TexylaEditor, TexylaError, TexylaOptions } from './types.js';

/**
 * Tady vzniká jediný globální objekt window.Texyla.
 * Pokud už existuje, knihovna ho NESMÍ přepsat.
 */

interface TexylaGlobal {
  readonly version: string;
  init(textarea: HTMLTextAreaElement, options?: TexylaOptions): TexylaEditor;
  initAll(root?: ParentNode, options?: TexylaOptions): TexylaEditor[];
  getInstance(textarea: HTMLTextAreaElement): TexylaEditor | null;
  getInstances(): ReadonlyArray<TexylaEditor>;
  destroy(textarea: HTMLTextAreaElement): void;
  destroyAll(): void;
  /** Vrátí globální chyby knihovny (např. z initAll). */
  getGlobalErrors(): ReadonlyArray<TexylaError>;
  /** Vymaže globální chyby knihovny. */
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

  // V index.ts, na konci install()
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