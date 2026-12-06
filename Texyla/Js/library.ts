import type { TexylaConfigPayload, TexylaEditor, TexylaError, TexylaOptions } from './types.js';
import { Instance } from './instance.js';
import { readConfigFromTextarea } from './config.js';

/**
 * Spravuje inicializaci a evidenci instancí.
 * Instance drží ve WeakMap (nedrží textarea při životě) + v poli pro getInstances().
 */
export class Library {
  private readonly instancesByTextarea = new WeakMap<HTMLTextAreaElement, Instance>();
  private readonly instances: Instance[] = [];
  private readonly globalErrors: TexylaError[] = [];

  init(textarea: HTMLTextAreaElement, options: TexylaOptions = {}): TexylaEditor {
    if (!(textarea instanceof HTMLTextAreaElement)) {
      throw new TypeError('Texyla.init: první parametr musí být HTMLTextAreaElement.');
    }

    // Opakované volání vrací existující instanci.
    const existing = this.instancesByTextarea.get(textarea);
    if (existing) {
      return existing;
    }

    const config: TexylaConfigPayload = readConfigFromTextarea(textarea);

    // Callback pro úklid evidence — volá se z instance.destroy().
    const instance = new Instance(textarea, config, options, (inst) => {
      this.removeFromRegistry(textarea, inst);
    });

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
        // Chyba jedné textarea nesmí zastavit ostatní.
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

    // instance.destroy() sám zavolá callback, který uklidí evidenci.
    instance.destroy();
  }

  destroyAll(): void {
    // Iterujeme přes kopii — callback během iterace mění this.instances.
    for (const instance of [...this.instances]) {
      try {
        instance.destroy();
      } catch (err) {
        console.error('Texyla.destroyAll: ukončení instance selhalo:', instance, err);
      }
    }
    // Pojistka: kdyby callback z nějakého důvodu nezafungoval.
    this.instances.length = 0;
  }

  /** Interní úklid evidence. Volá se z instance.destroy() přes callback. */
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

  /** Vrátí globální chyby knihovny (např. z initAll). */
  getGlobalErrors(): ReadonlyArray<TexylaError> {
    return Object.freeze([...this.globalErrors]);
  }

  /** Vymaže globální chyby knihovny. */
  clearGlobalErrors(): void {
    this.globalErrors.length = 0;
  }
}