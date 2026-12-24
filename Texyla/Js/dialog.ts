import type { DialogFieldDefinition } from './button-registry.js';

/**
 * The shared dialog mechanism.
 *
 * A dialog itself knows nothing about Texy – it receives a field description and returns the
 * filled-in values. Building the syntax is the caller's job (see dialog-forms.ts).
 */

export interface DialogLabels {
  submit: string;
  cancel: string;
  required: string;
  singleWord: string;
}

export interface DialogRequest {
  title: string;
  fields: DialogFieldDefinition[];
  labels: DialogLabels;
  /** Translation by key; null = the key does not exist. */
  translate: (key: string) => string | null;
  initial?: Record<string, string>;
}

export type DialogResult = Record<string, string> | null;

/** A dialog that only shows prepared content (about the app, a list of errors). */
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
   * Opens a dialog and returns the filled-in values, or null on cancellation.
   * An already open dialog is always closed first.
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

  /** Closes the open dialog without a result. */
  close(): void {
    this.current?.finish(null);
  }

  /**
   * Opens a dialog with prepared content and a single close button.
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
        // Cleanup must always run, even if the host has meanwhile detached
        // the wrapper with the dialog from the document (destroy after detaching) –
        // otherwise the key listener on the document would swallow Tab and Escape
        // forever and the promise would never resolve. Idempotence is therefore
        // guarded by a flag, not by isConnected.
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
      // See openContent: cleanup always, even after the host detaches the wrapper;
      // idempotence is guarded by a flag, not by isConnected.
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
      const invalid = this.validate(request.fields, controls, request.labels);

      if (invalid) {
        error.textContent = invalid.message;
        error.hidden = false;
        invalid.control.focus();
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
   * Modal dialog keys: Escape closes and Tab cycles only inside the
   * dialog (focus trap), as aria-modal promises. The listener is on the
   * document so that it works even if focus escapes outside meanwhile.
   * Returns a function to detach the listener on close.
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
    wrapper.className =
      field.type === 'checkbox'
        ? 'texyla-dialog__field texyla-dialog__field--checkbox'
        : 'texyla-dialog__field';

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
      } else if (field.singleWord === true) {
        // Edge whitespace is not part of the word; without trimming it would
        // end up inside the syntax and break it (e.g. "word :[url]").
        values[field.name] = control.value.trim();
      } else {
        values[field.name] = control.value;
      }
    }

    return values;
  }

  /** Returns the first invalid control with its error message, or null. */
  private validate(
    fields: DialogFieldDefinition[],
    controls: Map<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
    labels: DialogLabels,
  ): { control: HTMLElement; message: string } | null {
    for (const field of fields) {
      const control = controls.get(field.name);

      if (control === undefined) {
        continue;
      }

      control.removeAttribute('aria-invalid');

      if (field.required === true && field.type !== 'checkbox' && control.value.trim() === '') {
        control.setAttribute('aria-invalid', 'true');
        return { control, message: labels.required };
      }

      // A single-word field (quicklink text) must not contain inner
      // whitespace: Texy would link only the last word and silently leave
      // the rest as plain text. Edge whitespace is fine, collect() trims it.
      if (field.singleWord === true && /\s/.test(control.value.trim())) {
        control.setAttribute('aria-invalid', 'true');
        return { control, message: labels.singleWord };
      }

      if (field.type === 'number' && control.value.trim() !== '') {
        const value = Number(control.value);

        if (
          Number.isNaN(value)
          || (field.min !== undefined && value < field.min)
          || (field.max !== undefined && value > field.max)
        ) {
          control.setAttribute('aria-invalid', 'true');
          return { control, message: labels.required };
        }
      }
    }

    return null;
  }
}
