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
 * @param container Rodičovský element, kam se toolbar vloží.
 * @param config Konfigurace instance (pro allowedSyntax).
 * @param textarea Textarea, na kterou se akce aplikují.
 * @param onError Callback pro chyby (např. z akcí).
 * @returns Vytvořený toolbar element.
 */
export function buildToolbar(
  container: HTMLElement,
  config: TexylaConfigPayload,
  textarea: HTMLTextAreaElement,
  onError: (code: string, message: string) => void,
): HTMLElement {
  const toolbar = document.createElement('div');
  toolbar.className = 'texyla-toolbar';

  const translations = getTranslations(config.config.locale);
  const groups = getGroups();
  const buttons = getAvailableButtons(config.allowedSyntax);

  // Seskupit tlačítka podle skupin.
  const buttonsByGroup = new Map<string, ButtonDefinition[]>();
  for (const button of buttons) {
    const group = button.group;
    if (!buttonsByGroup.has(group)) {
      buttonsByGroup.set(group, []);
    }
    buttonsByGroup.get(group)!.push(button);
  }

  // Vykreslit skupiny v pořadí.
  for (const group of groups) {
    const groupButtons = buttonsByGroup.get(group.id);
    if (!groupButtons || groupButtons.length === 0) continue;

    const groupEl = document.createElement('div');
    groupEl.className = 'texyla-toolbar-group';
    groupEl.dataset.group = group.id;
    groupEl.setAttribute(
      'aria-label',
      translations[group.labelKey] ?? group.id,
    );

    for (const button of groupButtons) {
      groupEl.appendChild(
        buildButton(button, textarea, translations, onError),
      );
    }

    toolbar.appendChild(groupEl);
  }

  container.appendChild(toolbar);
  return toolbar;
}

function buildButton(
  button: ButtonDefinition,
  textarea: HTMLTextAreaElement,
  translations: Record<string, string>,
  onError: (code: string, message: string) => void,
): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'texyla-button';
  btn.dataset.buttonId = button.id;
  btn.title = translations[button.titleKey] ?? button.id;

  // Ikona nebo text.
  if (button.icon) {
    const img = document.createElement('img');
    img.src = button.icon;
    img.alt = '';
    img.className = 'texyla-button-icon';
    btn.appendChild(img);
  } else {
    const label = document.createElement('span');
    label.className = 'texyla-button-label';
    label.textContent = translations[button.labelKey] ?? button.id;
    btn.appendChild(label);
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