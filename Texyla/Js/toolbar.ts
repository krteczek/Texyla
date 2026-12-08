import type { ButtonDefinition, MenuDefinition } from './button-registry.js';
import {
  DEFAULT_LANGUAGE,
  getAvailableButtons,
  getGroups,
  getMenus,
  getTranslations,
} from './button-registry.js';
import { executeAction } from './actions.js';
import type { DialogManager } from './dialog.js';
import type { TexylaConfigPayload } from './types.js';

/**
 * Sestaví toolbar z dostupných tlačítek.
 *
 * Třídy odpovídají kontraktu témat (viz Texyla/themes):
 * .texyla-toolbar, .texyla-toolbar__btn, .texyla-toolbar__icon,
 * .texyla-toolbar__glyph, .texyla-toolbar__separator,
 * .texyla-toolbar__menu, .texyla-toolbar__system.
 */

export interface ToolbarElements {
  /** Kořenový element toolbaru. */
  element: HTMLElement;
  /** Prázdný kontejner vpravo pro stavové prvky (chyby, o aplikaci). */
  system: HTMLElement;
  /** Zavře otevřená menu (volá se při destroy). */
  closeMenus: () => void;
}

interface ToolbarContext {
  textarea: HTMLTextAreaElement;
  translations: Record<string, string>;
  iconUrl: (icon: string) => string;
  dialogs: DialogManager;
  onError: (code: string, message: string) => void;
}

interface MenuRegistry {
  add: (closer: () => void) => void;
  remove: (closer: () => void) => void;
  closeAll: (except?: () => void) => void;
}

export function buildToolbar(
  container: HTMLElement,
  config: TexylaConfigPayload,
  textarea: HTMLTextAreaElement,
  iconUrl: (icon: string) => string,
  dialogs: DialogManager,
  onError: (code: string, message: string) => void,
  language: string = DEFAULT_LANGUAGE,
): ToolbarElements {
  const toolbar = document.createElement('div');
  toolbar.className = 'texyla-toolbar';
  toolbar.setAttribute('role', 'toolbar');

  const translations = getTranslations(language);
  const groups = getGroups();
  const buttons = getAvailableButtons(config.allowedSyntax);

  const menus = new Map<string, MenuDefinition>();

  for (const menu of getMenus()) {
    menus.set(menu.id, menu);
  }

  // Seskupit tlačítka podle skupin.
  const buttonsByGroup = new Map<string, ButtonDefinition[]>();

  for (const button of buttons) {
    const list = buttonsByGroup.get(button.group) ?? [];
    list.push(button);
    buttonsByGroup.set(button.group, list);
  }

  const context: ToolbarContext = {
    textarea,
    translations,
    iconUrl,
    dialogs,
    onError,
  };

  const openMenus = new Set<() => void>();

  const registry: MenuRegistry = {
    add: (closer) => {
      openMenus.add(closer);
    },
    remove: (closer) => {
      openMenus.delete(closer);
    },
    closeAll: (except) => {
      for (const closer of [...openMenus]) {
        if (closer !== except) {
          closer();
        }
      }
    },
  };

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

    const renderedMenus = new Set<string>();

    for (const button of groupButtons) {
      if (button.menu !== null) {
        const definition = menus.get(button.menu);

        if (definition !== undefined) {
          if (renderedMenus.has(button.menu)) {
            continue;
          }

          renderedMenus.add(button.menu);
          toolbar.appendChild(
            buildMenu(
              definition,
              groupButtons.filter((item) => item.menu === button.menu),
              context,
              registry,
            ),
          );
          continue;
        }
      }

      toolbar.appendChild(buildButton(button, context));
    }
  }

  const system = document.createElement('div');
  system.className = 'texyla-toolbar__system';
  toolbar.appendChild(system);

  container.appendChild(toolbar);

  return {
    element: toolbar,
    system,
    closeMenus: () => {
      registry.closeAll();
    },
  };
}

function buildSeparator(): HTMLElement {
  const separator = document.createElement('span');
  separator.className = 'texyla-toolbar__separator';
  separator.setAttribute('aria-hidden', 'true');
  return separator;
}

/** Vytvoří tlačítko menu a jeho rozbalovací panel. */
function buildMenu(
  menu: MenuDefinition,
  items: ButtonDefinition[],
  context: ToolbarContext,
  registry: MenuRegistry,
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'texyla-toolbar__menu';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'texyla-toolbar__btn texyla-toolbar__btn--menu';
  trigger.dataset.menuId = menu.id;

  const title = context.translations[menu.labelKey] ?? menu.id;
  trigger.title = title;
  trigger.setAttribute('aria-label', title);
  trigger.setAttribute('aria-haspopup', 'true');
  trigger.setAttribute('aria-expanded', 'false');

  const first = items[0];

  if (first !== undefined) {
    const glyph = firstGlyph(first);

    if (glyph !== null) {
      const span = document.createElement('span');
      span.className = 'texyla-toolbar__glyph';

      if ([...glyph].length > 1) {
        span.classList.add('texyla-toolbar__glyph--wide');
      }

      span.setAttribute('aria-hidden', 'true');
      span.textContent = glyph;
      trigger.appendChild(span);
    } else if (typeof first.icon === 'string' && first.icon !== '') {
      const img = document.createElement('img');
      img.src = context.iconUrl(first.icon);
      img.alt = '';
      img.className = 'texyla-toolbar__icon';
      trigger.appendChild(img);
    }
  }

  const caret = document.createElement('span');
  caret.className = 'texyla-toolbar__caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = '▾';
  trigger.appendChild(caret);

  const panel = document.createElement('div');
  panel.className = 'texyla-toolbar__menu-panel';
  panel.setAttribute('role', 'menu');
  panel.hidden = true;

  let documentClick: ((event: MouseEvent) => void) | null = null;

  const close = (): void => {
    if (panel.hidden) {
      return;
    }

    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    registry.remove(close);

    if (documentClick !== null) {
      document.removeEventListener('click', documentClick);
      documentClick = null;
    }
  };

  const open = (): void => {
    registry.closeAll(close);

    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    registry.add(close);

    documentClick = (event: MouseEvent): void => {
      if (!wrapper.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener('click', documentClick);

    const firstItem = panel.querySelector<HTMLElement>(
      '.texyla-toolbar__menu-item',
    );
    firstItem?.focus();
  };

  for (const item of items) {
    panel.appendChild(buildMenuItem(item, context, close));
  }

  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    // Klik nesmí probublat k dokumentu, jinak by ho hned zavřel.
    event.stopPropagation();

    if (panel.hidden) {
      open();
    } else {
      close();
    }
  });

  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      trigger.focus();
    }
  });

  wrapper.appendChild(trigger);
  wrapper.appendChild(panel);

  return wrapper;
}

function buildMenuItem(
  button: ButtonDefinition,
  context: ToolbarContext,
  close: () => void,
): HTMLElement {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'texyla-toolbar__menu-item';
  item.dataset.buttonId = button.id;
  item.setAttribute('role', 'menuitem');

  const label = context.translations[button.labelKey] ?? button.id;
  const title = context.translations[button.titleKey] ?? label;
  item.title = title;

  const glyph = firstGlyph(button);

  if (glyph !== null) {
    const span = document.createElement('span');
    span.className = 'texyla-toolbar__menu-glyph';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = glyph;
    item.appendChild(span);
  }

  const text = document.createElement('span');
  text.className = 'texyla-toolbar__menu-label';
  text.textContent = label;
  item.appendChild(text);

  item.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    close();

    try {
      executeAction({ ...context, button });
    } catch (err) {
      context.onError(
        'ACTION_ERROR',
        err instanceof Error ? err.message : String(err),
      );
    }
  });

  return item;
}

function firstGlyph(button: ButtonDefinition): string | null {
  return typeof button.glyph === 'string' && button.glyph !== ''
    ? button.glyph
    : null;
}

function buildButton(
  button: ButtonDefinition,
  context: ToolbarContext,
): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'texyla-toolbar__btn';
  btn.dataset.buttonId = button.id;

  const label = context.translations[button.labelKey] ?? button.id;
  const title = context.translations[button.titleKey] ?? label;

  btn.title = title;
  btn.setAttribute('aria-label', title);

  const hasIcon = typeof button.icon === 'string' && button.icon !== '';
  const glyph = firstGlyph(button);

  if (typeof button.icon === 'string' && button.icon !== '') {
    const img = document.createElement('img');
    img.src = context.iconUrl(button.icon);
    img.alt = '';
    img.className = 'texyla-toolbar__icon';

    // Když téma ikonu nemá, přepne tlačítko na výchozí znak.
    img.addEventListener('error', () => {
      btn.dataset.noIcon = '1';
    });

    btn.appendChild(img);
  } else if (glyph !== null) {
    // Téma, které kreslí ikony, musí u tlačítka bez ikony zobrazit znak.
    btn.dataset.noIcon = '1';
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
      executeAction({ ...context, button });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      context.onError('ACTION_ERROR', message);
    }
  });

  return btn;
}
