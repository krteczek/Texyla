import type { TexylaError } from './types.js';

/**
 * Content of the dialog listing the instance's errors and warnings.
 */

export interface NoticesStrings {
  empty: string;
  error: string;
  warning: string;
}

/** Optional documentation link below the error list. */
export interface NoticesHelp {
  label: string;
  href: string;
}

export function buildErrorsContent(
  errors: ReadonlyArray<TexylaError>,
  strings: NoticesStrings,
  help?: NoticesHelp,
): HTMLElement {
  const root = document.createElement('div');
  root.className = 'texyla-errors';

  if (errors.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'texyla-errors__empty';
    empty.textContent = strings.empty;
    root.appendChild(empty);

    return root;
  }

  const list = document.createElement('ul');
  list.className = 'texyla-errors__list';

  for (const error of errors) {
    const item = document.createElement('li');
    item.className = `texyla-errors__item texyla-errors__item--${error.severity}`;

    const head = document.createElement('div');
    head.className = 'texyla-errors__head';

    const severity = document.createElement('span');
    severity.className = 'texyla-errors__severity';
    severity.textContent = error.severity === 'error'
      ? strings.error
      : strings.warning;

    const code = document.createElement('code');
    code.className = 'texyla-errors__code';
    code.textContent = error.code;

    head.appendChild(severity);
    head.appendChild(code);

    const message = document.createElement('p');
    message.className = 'texyla-errors__message';
    message.textContent = error.message;

    item.appendChild(head);
    item.appendChild(message);
    list.appendChild(item);
  }

  root.appendChild(list);

  if (help !== undefined) {
    const paragraph = document.createElement('p');
    paragraph.className = 'texyla-errors__help';

    const link = document.createElement('a');
    link.href = help.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = help.label;

    paragraph.appendChild(link);
    root.appendChild(paragraph);
  }

  return root;
}
