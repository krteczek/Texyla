import type { DialogFieldDefinition } from './button-registry.js';

/**
 * Společný mechanismus dialogů.
 *
 * Dialog sám o sobě nic neví o Texy – dostane popis polí a vrátí vyplněné
 * hodnoty. Skládání syntaxe je věc volajícího (viz dialog-forms.ts).
 */

export interface DialogLabels {
  submit: string;
  cancel: string;
  required: string;
}

export interface DialogRequest {
  title: string;
  fields: DialogFieldDefinition[];
  labels: DialogLabels;
  /** Překlad podle klíče; null = klíč neexistuje. */
  translate: (key: string) => string | null;
  initial?: Record<string, string>;
}

export type DialogResult = Record<string, string> | null;

/** Dialog, který jen zobrazí připravený obsah (o aplikaci, seznam chyb). */
export interface ContentDialogRequest {
  title: string;
  content: HTMLElement;
  closeLabel: string;
}

interface OpenDialog {
  element: HTMLElement;
  finish: (result: DialogResult) => void;
}

let dialogCounter = 0;

export class DialogManager {
  private current: OpenDialog | null = null;

  constructor(private readonly container: HTMLElement) {}

  isOpen(): boolean {
    return this.current !== null;
  }

  /**
   * Otevře dialog a vrátí vyplněné hodnoty, nebo null při zrušení.
   * Otevřený dialog se vždy nejdřív zavře.
   */
  open(request: DialogRequest): Promise<DialogResult> {
    this.close();

    return new Promise<DialogResult>((resolve) => {
      const built = this.build(request, resolve);
      this.current = { element: built.overlay, finish: built.finish };
      this.container.appendChild(built.overlay);
      built.focus();
    });
  }

  /** Zavře otevřený dialog bez výsledku. */
  close(): void {
    this.current?.finish(null);
  }

  /**
   * Otevře dialog s připraveným obsahem a jediným tlačítkem pro zavření.
   */
  openContent(request: ContentDialogRequest): Promise<void> {
    this.close();

    return new Promise<void>((resolve) => {
      const titleId = `texyla-dialog-title-${++dialogCounter}`;
      const previousFocus = document.activeElement;
      const restoreFocus = previousFocus !== null && 'focus' in previousFocus
        ? (previousFocus as HTMLElement)
        : null;

      const overlay = document.createElement('div');
      overlay.className = 'texyla-dialog-overlay';

      const dialog = document.createElement('div');
      dialog.className = 'texyla-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-labelledby', titleId);

      const title = document.createElement('h2');
      title.className = 'texyla-dialog__title';
      title.id = titleId;
      title.textContent = request.title;

      const body = document.createElement('div');
      body.className = 'texyla-dialog__content';
      body.appendChild(request.content);

      const footer = document.createElement('div');
      footer.className = 'texyla-dialog__footer';

      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'texyla-dialog__button texyla-dialog__button--submit';
      closeButton.textContent = request.closeLabel;
      footer.appendChild(closeButton);

      dialog.appendChild(title);
      dialog.appendChild(body);
      dialog.appendChild(footer);
      overlay.appendChild(dialog);

      let detachKeys = (): void => {};
      let finished = false;

      const finish = (): void => {
        // Úklid musí proběhnout vždy, i když hostitel mezitím odpojil
        // wrapper s dialogem z dokumentu (destroy po odpojení) – jinak
        // by posluchač kláves na dokumentu navždy pohlcoval Tab a Escape
        // a promise by se nikdy nevyřešila. Idempotenci proto hlídá
        // příznak, ne isConnected.
        if (finished) {
          return;
        }
        finished = true;

        detachKeys();
        overlay.remove();

        if (this.current?.element === overlay) {
          this.current = null;
        }

        if (restoreFocus !== null && restoreFocus.isConnected) {
          restoreFocus.focus();
        }

        resolve();
      };

      closeButton.addEventListener('click', () => finish());

      overlay.addEventListener('click', (event) => {
        if (event.target === overlay) {
          finish();
        }
      });

      detachKeys = this.attachDialogKeys(dialog, finish);

      this.current = { element: overlay, finish: () => finish() };
      this.container.appendChild(overlay);
      closeButton.focus();
    });
  }

  private build(
    request: DialogRequest,
    resolve: (result: DialogResult) => void,
  ): {
    overlay: HTMLElement;
    finish: (result: DialogResult) => void;
    focus: () => void;
  } {
    const dialogCounterId = `texyla-dialog-title-${++dialogCounter}`;
    const previousFocus = document.activeElement;
    const restoreFocus = previousFocus !== null && 'focus' in previousFocus
      ? (previousFocus as HTMLElement)
      : null;
    const controls = new Map<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>();

    const overlay = document.createElement('div');
    overlay.className = 'texyla-dialog-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'texyla-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', dialogCounterId);

    const title = document.createElement('h2');
    title.className = 'texyla-dialog__title';
    title.id = dialogCounterId;
    title.textContent = request.title;
    dialog.appendChild(title);

    const form = document.createElement('form');
    form.className = 'texyla-dialog__form';
    form.setAttribute('novalidate', 'novalidate');

    for (const field of request.fields) {
      form.appendChild(this.buildField(field, request, controls));
    }

    const error = document.createElement('p');
    error.className = 'texyla-dialog__error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    form.appendChild(error);

    const footer = document.createElement('div');
    footer.className = 'texyla-dialog__footer';

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'texyla-dialog__button texyla-dialog__button--cancel';
    cancel.textContent = request.labels.cancel;
    cancel.addEventListener('click', () => finish(null));

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'texyla-dialog__button texyla-dialog__button--submit';
    submit.textContent = request.labels.submit;

    footer.appendChild(cancel);
    footer.appendChild(submit);
    form.appendChild(footer);
    dialog.appendChild(form);
    overlay.appendChild(dialog);

    let detachKeys = (): void => {};
    let finished = false;

    const finish = (result: DialogResult): void => {
      // Viz openContent: úklid vždy, i po odpojení wrapperu hostitelem;
      // idempotenci hlídá příznak, ne isConnected.
      if (finished) {
        return;
      }
      finished = true;

      detachKeys();
      overlay.remove();

      if (this.current?.element === overlay) {
        this.current = null;
      }

      if (restoreFocus !== null && restoreFocus.isConnected) {
        restoreFocus.focus();
      }

      resolve(result);
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      const values = this.collect(request.fields, controls);
      const missing = this.validate(request.fields, controls);

      if (missing) {
        error.textContent = request.labels.required;
        error.hidden = false;
        missing.focus();
        return;
      }

      finish(values);
    });

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        finish(null);
      }
    });

    detachKeys = this.attachDialogKeys(dialog, () => finish(null));

    return {
      overlay,
      finish,
      focus: () => {
        const first = controls.values().next();

        if (!first.done) {
          first.value.focus();
        }
      },
    };
  }

  /**
   * Klávesy modálního dialogu: Escape zavírá a Tab cyklí jen uvnitř
   * dialogu (focus trap), jak slibuje aria-modal. Posluchač je na
   * dokumentu, aby fungoval i když fokus mezitím uteče ven.
   * Vrací funkci pro odpojení posluchače při zavření.
   */
  private attachDialogKeys(dialog: HTMLElement, escape: () => void): () => void {
    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        escape();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), ' +
            'select:not([disabled]), textarea:not([disabled]), ' +
            '[tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.tabIndex >= 0 && !element.hidden);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeydown, true);

    return () => document.removeEventListener('keydown', onKeydown, true);
  }

  private buildField(
    field: DialogFieldDefinition,
    request: DialogRequest,
    controls: Map<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'texyla-dialog__field';

    const controlId = `texyla-dialog-field-${dialogCounter}-${field.name}`;
    const labelText =
      request.translate(`dialog.${field.name}`) ??
      request.translate(`dialog.field.${field.name}`) ??
      field.name;

    const label = document.createElement('label');
    label.className = 'texyla-dialog__label';
    label.htmlFor = controlId;
    label.textContent = labelText;

    let control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

    switch (field.type) {
      case 'textarea': {
        const textarea = document.createElement('textarea');
        textarea.rows = 4;
        control = textarea;
        break;
      }

      case 'select': {
        const select = document.createElement('select');

        for (const option of field.options ?? []) {
          const element = document.createElement('option');
          element.value = option.value;
          element.textContent = request.translate(option.labelKey) ?? option.value;
          select.appendChild(element);
        }

        control = select;
        break;
      }

      case 'checkbox': {
        const input = document.createElement('input');
        input.type = 'checkbox';
        control = input;
        break;
      }

      case 'number': {
        const input = document.createElement('input');
        input.type = 'number';

        if (field.min !== undefined) {
          input.min = String(field.min);
        }

        if (field.max !== undefined) {
          input.max = String(field.max);
        }

        control = input;
        break;
      }

      case 'url': {
        const input = document.createElement('input');
        input.type = 'url';
        control = input;
        break;
      }

      default: {
        const input = document.createElement('input');
        input.type = 'text';
        control = input;
        break;
      }
    }

    control.id = controlId;
    control.className = 'texyla-dialog__input';

    if (field.required === true && field.type !== 'checkbox') {
      control.setAttribute('aria-required', 'true');
    }

    const initial = request.initial?.[field.name];
    const fallback = field.type === 'select'
      ? (field.options?.[0]?.value ?? '')
      : field.type === 'number'
        ? '3'
        : field.type === 'checkbox'
          ? '1'
          : '';

    const value = initial ?? fallback;

    if (field.type === 'checkbox') {
      (control as HTMLInputElement).checked = value === '1';
      wrapper.appendChild(control);
      wrapper.appendChild(label);
    } else {
      control.value = value;
      wrapper.appendChild(label);
      wrapper.appendChild(control);
    }

    controls.set(field.name, control);

    return wrapper;
  }

  private collect(
    fields: DialogFieldDefinition[],
    controls: Map<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ): Record<string, string> {
    const values: Record<string, string> = {};

    for (const field of fields) {
      const control = controls.get(field.name);

      if (control === undefined) {
        continue;
      }

      if (field.type === 'checkbox') {
        values[field.name] = (control as HTMLInputElement).checked ? '1' : '';
      } else {
        values[field.name] = control.value;
      }
    }

    return values;
  }

  /** Vrátí první neplatný ovládací prvek, nebo null. */
  private validate(
    fields: DialogFieldDefinition[],
    controls: Map<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ): HTMLElement | null {
    for (const field of fields) {
      const control = controls.get(field.name);

      if (control === undefined) {
        continue;
      }

      control.removeAttribute('aria-invalid');

      if (field.required === true && field.type !== 'checkbox' && control.value.trim() === '') {
        control.setAttribute('aria-invalid', 'true');
        return control;
      }

      if (field.type === 'number' && control.value.trim() !== '') {
        const value = Number(control.value);

        if (
          Number.isNaN(value)
          || (field.min !== undefined && value < field.min)
          || (field.max !== undefined && value > field.max)
        ) {
          control.setAttribute('aria-invalid', 'true');
          return control;
        }
      }
    }

    return null;
  }
}
