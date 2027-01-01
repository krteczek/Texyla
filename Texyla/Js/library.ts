import type { TexylaConfigPayload, TexylaEditor, TexylaError, TexylaOptions } from './types.js';
import { Instance } from './instance.js';
import { readConfigFromTextarea } from './config.js';

/**
 * Manages instance initialization and registry.
 * Instances are held in a WeakMap (does not keep the textarea alive) + in an array for getInstances().
 */
export class Library {
  private readonly instancesByTextarea = new WeakMap<HTMLTextAreaElement, Instance>();
  private readonly instances: Instance[] = [];
  private readonly globalErrors: TexylaError[] = [];

  init(textarea: HTMLTextAreaElement, options: TexylaOptions = {}): TexylaEditor {
    if (!(textarea instanceof HTMLTextAreaElement)) {
      throw new TypeError('Texyla.init: první parametr musí být HTMLTextAreaElement.');
    }

    // A repeated call returns the existing instance.
    const existing = this.instancesByTextarea.get(textarea);
    if (existing) {
      return existing;
    }

    const config: TexylaConfigPayload = readConfigFromTextarea(textarea);

    // Callback for registry cleanup — called from instance.destroy().
    const instance = new Instance(
      textarea,
      config,
      options,
      (inst) => {
        this.removeFromRegistry(textarea, inst);
      },
      (inst, err) => {
        // Asynchronous init failure (external language pack): the same
        // cleanup and global error as a synchronous initAll() failure.
        this.removeFromRegistry(textarea, inst);
        const message = err instanceof Error ? err.message : String(err);
        this.globalErrors.push({
          code: 'INIT_FAILED',
          message,
          severity: 'error',
          source: 'instance',
          timestamp: Date.now(),
          element: textarea,
        });
      },
      (inst) => {
        // Failed DOM rebuild (language switch): drop the dead
        // instance from the registry so init() can retry. No global
        // INIT_FAILED error — initialization had succeeded; the
        // synchronous caller gets the exception, the asynchronous
        // path logs it.
        this.removeFromRegistry(textarea, inst);
      },
    );

    this.instancesByTextarea.set(textarea, instance);
    this.instances.push(instance);

    try {
      instance.init();
    } catch (err) {
      this.instancesByTextarea.delete(textarea);
      const idx = this.instances.indexOf(instance);
      if (idx !== -1) this.instances.splice(idx, 1);
      throw err;
    }

    return instance;
  }

  initAll(root: ParentNode = document, options: TexylaOptions = {}): Instance[] {
    const textareas = root.querySelectorAll<HTMLTextAreaElement>('textarea[data-texyla-config]');
    const created: Instance[] = [];

    for (const textarea of Array.from(textareas)) {
      try {
        const instance = this.init(textarea, options) as Instance;
        created.push(instance);
      } catch (err) {
        // An error in one textarea must not stop the others.
        const message = err instanceof Error ? err.message : String(err);
        this.globalErrors.push({
          code: 'INIT_FAILED',
          message,
          severity: 'error',
          source: 'instance',
          timestamp: Date.now(),
          element: textarea,
        });
        console.error('Texyla.initAll: inicializace textarea selhala:', textarea, err);
      }
    }

    return created;
  }

  getInstance(textarea: HTMLTextAreaElement): TexylaEditor | null {
    return this.instancesByTextarea.get(textarea) ?? null;
  }

  getInstances(): ReadonlyArray<TexylaEditor> {
    return Object.freeze([...this.instances]);
  }

  destroy(textarea: HTMLTextAreaElement): void {
    const instance = this.instancesByTextarea.get(textarea);
    if (!instance) return;

    // instance.destroy() itself calls the callback that cleans up the registry.
    instance.destroy();
  }

  destroyAll(): void {
    // Iterate over a copy — the callback mutates this.instances during iteration.
    for (const instance of [...this.instances]) {
      try {
        instance.destroy();
      } catch (err) {
        console.error('Texyla.destroyAll: ukončení instance selhalo:', instance, err);
      }
    }
    // Safety net: in case the callback somehow did not work.
    this.instances.length = 0;
  }

  /** Internal registry cleanup. Called from instance.destroy() via the callback. */
  private removeFromRegistry(textarea: HTMLTextAreaElement, instance: Instance): void {
    const current = this.instancesByTextarea.get(textarea);
    if (current === instance) {
      this.instancesByTextarea.delete(textarea);
    }

    const idx = this.instances.indexOf(instance);
    if (idx !== -1) {
      this.instances.splice(idx, 1);
    }
  }

  /** Returns the library's global errors (e.g. from initAll). */
  getGlobalErrors(): ReadonlyArray<TexylaError> {
    return Object.freeze([...this.globalErrors]);
  }

  /** Clears the library's global errors. */
  clearGlobalErrors(): void {
    this.globalErrors.length = 0;
  }
}