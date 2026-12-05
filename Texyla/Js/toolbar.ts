import type { ButtonDefinition } from './button-registry.js';
import {
  getAvailableButtons,
  getGroups,
  getTranslations,
} from './button-registry.js';
import { executeAction } from './actions.js';
import type { TexylaConfigPayload } from './types.js';

/**
 * Sestaví toolbar z dostupných tlačítek.
 *
 * Třídy odpovídají kontraktu témat (viz Texyla/themes):
 * .texyla-toolbar, .texyla-toolbar__btn, .texyla-toolbar__icon,
 * .texyla-toolbar__btn--text, .texyla-toolbar__separator.
 *
 * @param container Rodičovský element, kam se toolbar vloží.
 * @param config Konfigurace instance (pro allowedSyntax a locale).
 * @param textarea Textarea, na kterou se akce aplikují.
 * @param iconUrl Převod názvu ikony na URL v daném tématu.
 * @param onError Callback pro chyby (např. z akcí).
 * @returns Vytvořený toolbar element.
 */
export function buildToolbar(
  container: HTMLElement,
  config: TexylaConfigPayload,
  textarea: HTMLTextAreaElement,
  iconUrl: (icon: string) => string,
  onError: (code: string, message: string) => void,
): HTMLElement {
  const toolbar = document.createElement('div');
  toolbar.className = 'texyla-toolbar';
  toolbar.setAttribute('role', 'toolbar');

  const translations = getTranslations(config.config.locale);
  const groups = getGroups();
  const buttons = getAvailableButtons(config.allowedSyntax);

  // Seskupit tlačítka podle skupin.
  const buttonsByGroup = new Map<string, ButtonDefinition[]>();

  for (const button of buttons) {
    const list = buttonsByGroup.get(button.group) ?? [];
    list.push(button);
    buttonsByGroup.set(button.group, list);
  }

  // Vykreslit skupiny v pořadí, mezi nimi oddělovače.
  let firstGroup = true;

  for (const group of groups) {
    const groupButtons = buttonsByGroup.get(group.id);

    if (groupButtons === undefined || groupButtons.length === 0) {
      continue;
    }

    if (!firstGroup) {
      toolbar.appendChild(buildSeparator());
    }

    firstGroup = false;

    for (const button of groupButtons) {
      toolbar.appendChild(
        buildButton(button, textarea, translations, iconUrl, onError),
      );
    }
  }

  container.appendChild(toolbar);
  return toolbar;
}

function buildSeparator(): HTMLElement {
  const separator = document.createElement('span');
  separator.className = 'texyla-toolbar__separator';
  separator.setAttribute('aria-hidden', 'true');
  return separator;
}

function buildButton(
  button: ButtonDefinition,
  textarea: HTMLTextAreaElement,
  translations: Record<string, string>,
  iconUrl: (icon: string) => string,
  onError: (code: string, message: string) => void,
): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'texyla-toolbar__btn';
  btn.dataset.buttonId = button.id;

  const label = translations[button.labelKey] ?? button.id;
  const title = translations[button.titleKey] ?? label;

  btn.title = title;
  btn.setAttribute('aria-label', title);

  const hasIcon = typeof button.icon === 'string' && button.icon !== '';
  const glyph =
    typeof button.glyph === 'string' && button.glyph !== ''
      ? button.glyph
      : null;

  if (typeof button.icon === 'string' && button.icon !== '') {
    const img = document.createElement('img');
    img.src = iconUrl(button.icon);
    img.alt = '';
    img.className = 'texyla-toolbar__icon';

    // Když téma ikonu nemá, přepne tlačítko na výchozí znak.
    img.addEventListener('error', () => {
      btn.dataset.noIcon = '1';
    });

    btn.appendChild(img);
  }

  if (glyph !== null) {
    const span = document.createElement('span');
    span.className = 'texyla-toolbar__glyph';

    if ([...glyph].length > 1) {
      span.classList.add('texyla-toolbar__glyph--wide');
    }

    // Znak je dekorace; přístupný název nese aria-label tlačítka.
    span.setAttribute('aria-hidden', 'true');
    span.textContent = glyph;
    btn.appendChild(span);
  }

  if (!hasIcon && glyph === null) {
    btn.classList.add('texyla-toolbar__btn--text');
    btn.textContent = label;
  }

  // Napojení na akci.
  btn.addEventListener('click', (event) => {
    event.preventDefault();

    try {
      executeAction({ textarea, button });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      onError('ACTION_ERROR', message);
    }
  });

  return btn;
}
