import type {
  ButtonDefinition,
  ToolbarLayoutItem,
  ToolbarMap,
} from './button-registry.js';
import {
  DEFAULT_LANGUAGE,
  getAvailableButtons,
  getToolbarMap,
  getTranslations,
} from './button-registry.js';
import { executeAction } from './actions.js';
import { isTextareaEditable } from './selection.js';
import type { DialogManager } from './dialog.js';
import type { TexylaConfigPayload } from './types.js';
import type { LanguageSource } from './language.js';

/**
 * Builds the toolbar from the available buttons according to the arranged layout.
 *
 * The classes match the theme contract (see Texyla/themes):
 * .texyla-toolbar, .texyla-toolbar__btn, .texyla-toolbar__icon,
 * .texyla-toolbar__glyph, .texyla-toolbar__separator,
 * .texyla-toolbar__label, .texyla-toolbar__submenu,
 * .texyla-toolbar__menu-panel, .texyla-toolbar__menu-item,
 * .texyla-toolbar__system.
 */

export interface ToolbarElements {
  /** Root element of the toolbar. */
  element: HTMLElement;
  /** Empty container on the right for status elements (errors, about). */
  system: HTMLElement;
  /**
   * Closes open menus and detaches the textarea state watching
   * (called on destroy).
   */
  closeMenus: () => void;
}

interface ToolbarContext {
  textarea: HTMLTextAreaElement;
  translations: Record<string, string>;
  iconUrl: (icon: string) => string;
  dialogs: DialogManager;
  onError: (code: string, message: string) => void;
  /** Level of the top heading from config.headingTop (1–6). */
  headingTop: number;
}

interface MenuRegistry {
  add: (closer: () => void) => void;
  remove: (closer: () => void) => void;
  closeAll: (except?: () => void) => void;
}

let toolbarCounter = 0;

type VisibleItem =
  | { type: 'button'; button: ButtonDefinition }
  | { type: 'submenu'; labelKey: string; buttons: ButtonDefinition[] }
  | { type: 'label'; labelKey: string }
  | { type: 'separator' };

export function buildToolbar(
  container: HTMLElement,
  config: TexylaConfigPayload,
  textarea: HTMLTextAreaElement,
  iconUrl: (icon: string) => string,
  dialogs: DialogManager,
  onError: (code: string, message: string) => void,
  language: string = DEFAULT_LANGUAGE,
  languageSource?: LanguageSource,
): ToolbarElements {
  const toolbar = document.createElement('div');
  toolbar.className = 'texyla-toolbar';
  toolbar.setAttribute('role', 'toolbar');

  const translations = getTranslations(language, languageSource);
  const map = getToolbarMap(config.toolbar);
  const available = getAvailableButtons(config.allowedSyntax, true, config.toolbar);

  const headingTop = Math.min(6, Math.max(1, config.config.headingTop));

  const context: ToolbarContext = {
    textarea,
    translations,
    iconUrl,
    dialogs,
    onError,
    headingTop,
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

  let submenuCounter = 0;
  const toolbarId = ++toolbarCounter;
  const visible = buildVisibleItems(map, available, headingTop);

  for (const item of visible) {
    switch (item.type) {
      case 'button':
        toolbar.appendChild(buildButton(item.button, context));
        break;
      case 'submenu':
        toolbar.appendChild(
          buildSubmenu(
            item.labelKey,
            item.buttons,
            context,
            registry,
            `texyla-submenu-${toolbarId}-${++submenuCounter}`,
          ),
        );
        break;
      case 'label':
        toolbar.appendChild(buildLabel(item.labelKey, context));
        break;
      case 'separator':
        toolbar.appendChild(buildSeparator());
        break;
    }
  }

  const system = document.createElement('div');
  system.className = 'texyla-toolbar__system';
  toolbar.appendChild(system);

  container.appendChild(toolbar);

  // Action buttons (including submenu triggers and items) are disabled for a
  // readonly/disabled textarea so it is visible that editing is not possible;
  // the edit itself is additionally guarded in executeAction. The status
  // elements in system (errors, about, language) are added only after
  // returning from here and stay active. The host can toggle readonly/
  // disabled later too, so the state is watched – otherwise the toolbar
  // would stay dead after the textarea is unlocked. Ancestor <fieldset>
  // elements, through which the textarea can be disabled indirectly, are watched too.
  const actionButtons = Array.from(
    toolbar.querySelectorAll<HTMLButtonElement>(
      '[data-button-id], [data-submenu]',
    ),
  );

  const syncEditableState = (): void => {
    const editable = isTextareaEditable(textarea);

    for (const button of actionButtons) {
      button.disabled = !editable;
    }

    if (!editable) {
      registry.closeAll();
    }
  };

  syncEditableState();

  const observer = typeof MutationObserver === 'function'
    ? new MutationObserver(syncEditableState)
    : null;

  if (observer !== null) {
    observer.observe(textarea, {
      attributes: true,
      attributeFilter: ['readonly', 'disabled'],
    });

    for (
      let ancestor = textarea.parentElement;
      ancestor !== null;
      ancestor = ancestor.parentElement
    ) {
      if (ancestor.tagName === 'FIELDSET') {
        observer.observe(ancestor, {
          attributes: true,
          attributeFilter: ['disabled'],
        });
      }
    }
  }

  return {
    element: toolbar,
    system,
    closeMenus: () => {
      registry.closeAll();
      observer?.disconnect();
    },
  };
}

/**
 * Converts the layout into visible items:
 * - filters out unavailable buttons and empty submenus,
 * - removes labels without content,
 * - normalizes separators (none at the start/end, no two in a row).
 */
function buildVisibleItems(
  map: ToolbarMap,
  available: ButtonDefinition[],
  headingTop: number,
): VisibleItem[] {
  const availableIds = new Set(available.map((button) => button.id));
  const byId = new Map(map.buttons.map((button) => [button.id, button]));
  const raw: VisibleItem[] = [];

  for (const item of map.layout) {
    switch (item.type) {
      case 'button': {
        const button = byId.get(item.id);

        if (button !== undefined && availableIds.has(button.id)) {
          if (
            button.headingSlot !== undefined &&
            headingTop + button.headingSlot - 1 > 6
          ) {
            break;
          }

          raw.push({ type: 'button', button });
        }
        break;
      }
      case 'submenu': {
        const buttons = item.items
          .map((id) => byId.get(id))
          .filter((button): button is ButtonDefinition => button !== undefined)
          .filter((button) => availableIds.has(button.id));

        if (buttons.length > 0) {
          raw.push({ type: 'submenu', labelKey: item.labelKey, buttons });
        }
        break;
      }
      case 'label':
        raw.push({ type: 'label', labelKey: item.labelKey });
        break;
      case 'separator':
        raw.push({ type: 'separator' });
        break;
    }
  }

  // A label only makes sense if there is something after it up to the next label.
  const withLabels = raw.filter((item, index) => {
    if (item.type !== 'label') return true;

    for (let i = index + 1; i < raw.length; i++) {
      const next = raw[i];

      if (next === undefined || next.type === 'label') return false;
      if (next.type === 'button' || next.type === 'submenu') return true;
    }

    return false;
  });

  const withoutSeparators: VisibleItem[] = [];

  for (const item of withLabels) {
    if (item.type !== 'separator') {
      withoutSeparators.push(item);
      continue;
    }

    const previous = withoutSeparators[withoutSeparators.length - 1];

    if (
      previous !== undefined &&
      previous.type !== 'separator' &&
      previous.type !== 'label'
    ) {
      withoutSeparators.push(item);
    }
  }

  while (
    withoutSeparators.length > 0 &&
    withoutSeparators[withoutSeparators.length - 1]?.type === 'separator'
  ) {
    withoutSeparators.pop();
  }

  return withoutSeparators;
}

function buildSeparator(): HTMLElement {
  const separator = document.createElement('span');
  separator.className = 'texyla-toolbar__separator';
  separator.setAttribute('aria-hidden', 'true');
  return separator;
}

function buildLabel(labelKey: string, context: ToolbarContext): HTMLElement {
  const label = document.createElement('span');
  label.className = 'texyla-toolbar__label';
  label.textContent = context.translations[labelKey] ?? labelKey;
  return label;
}

/** Creates the submenu arrow and its panel. */
function buildSubmenu(
  labelKey: string,
  items: ButtonDefinition[],
  context: ToolbarContext,
  registry: MenuRegistry,
  panelId: string,
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'texyla-toolbar__submenu';

  const title = context.translations[labelKey] ?? labelKey;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'texyla-toolbar__btn texyla-toolbar__btn--submenu';
  trigger.dataset.submenu = labelKey;
  trigger.title = title;
  trigger.setAttribute('aria-label', title);
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', panelId);

  const arrow = document.createElement('span');
  arrow.className = 'texyla-toolbar__submenu-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '▾';
  trigger.appendChild(arrow);

  const panel = document.createElement('div');
  panel.className = 'texyla-toolbar__menu-panel';
  panel.id = panelId;
  panel.setAttribute('role', 'menu');
  panel.hidden = true;

  let documentClick: ((event: MouseEvent) => void) | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  const clearCloseTimer = (): void => {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  };

  const close = (): void => {
    clearCloseTimer();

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

  const open = (focusFirst: boolean): void => {
    // A disabled trigger (readonly/disabled textarea) must not open the panel
    // even by hovering the mouse over the wrapper.
    if (trigger.disabled) {
      return;
    }

    clearCloseTimer();
    registry.closeAll(close);

    if (!panel.hidden) {
      if (focusFirst) {
        panel.querySelector<HTMLElement>('.texyla-toolbar__menu-item')?.focus();
      }
      return;
    }

    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    registry.add(close);

    documentClick = (event: MouseEvent): void => {
      if (!wrapper.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener('click', documentClick);

    if (focusFirst) {
      panel.querySelector<HTMLElement>('.texyla-toolbar__menu-item')?.focus();
    }
  };

  const scheduleClose = (): void => {
    clearCloseTimer();
    closeTimer = setTimeout(close, 250);
  };

  for (const item of items) {
    panel.appendChild(buildMenuItem(item, context, close));
  }

  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    // The click must not bubble to the document, otherwise it would close it at once.
    event.stopPropagation();

    if (panel.hidden) {
      open(false);
    } else {
      close();
    }
  });

  trigger.addEventListener('keydown', (event) => {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'Enter' ||
      event.key === ' '
    ) {
      event.preventDefault();
      open(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  wrapper.addEventListener('mouseenter', () => {
    if (panel.hidden) {
      open(false);
    } else {
      clearCloseTimer();
    }
  });

  wrapper.addEventListener('mouseleave', () => {
    scheduleClose();
  });

  wrapper.addEventListener('focusout', (event) => {
    const next = event.relatedTarget as Node | null;

    if (next === null || !wrapper.contains(next)) {
      scheduleClose();
    }
  });

  panel.addEventListener('keydown', (event) => {
    const itemsInPanel = [
      ...panel.querySelectorAll<HTMLElement>('.texyla-toolbar__menu-item'),
    ];
    const current = document.activeElement as HTMLElement | null;
    const index = itemsInPanel.indexOf(current as HTMLElement);

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        close();
        trigger.focus();
        break;
      case 'ArrowDown':
        event.preventDefault();
        itemsInPanel[(index + 1) % itemsInPanel.length]?.focus();
        break;
      case 'ArrowUp':
        event.preventDefault();
        itemsInPanel[
          index < 0
            ? itemsInPanel.length - 1
            : (index - 1 + itemsInPanel.length) % itemsInPanel.length
        ]?.focus();
        break;
      case 'Home':
        event.preventDefault();
        itemsInPanel[0]?.focus();
        break;
      case 'End':
        event.preventDefault();
        itemsInPanel[itemsInPanel.length - 1]?.focus();
        break;
      case 'Tab':
        close();
        break;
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
  item.tabIndex = -1;

  const label = context.translations[button.labelKey] ?? button.id;
  const title = context.translations[button.titleKey] ?? label;
  item.title = title;
  item.setAttribute('aria-label', title);

  const hasIcon = typeof button.icon === 'string' && button.icon !== '';
  const glyph = firstGlyph(button);

  if (hasIcon) {
    const img = document.createElement('img');
    img.src = context.iconUrl(button.icon as string);
    img.alt = '';
    img.className = 'texyla-toolbar__icon texyla-toolbar__menu-icon';
    img.addEventListener('error', () => {
      item.dataset.noIcon = '1';
    });
    item.appendChild(img);
  }

  if (glyph !== null) {
    const span = document.createElement('span');
    span.className = 'texyla-toolbar__glyph texyla-toolbar__menu-glyph';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = glyph;
    item.appendChild(span);
  }

  if (!hasIcon) {
    item.dataset.noIcon = '1';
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

function replaceLevel(template: string, level: number): string {
  return template.replace(/\{level\}/g, String(level));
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

  const headingLevel =
    button.headingSlot === undefined
      ? null
      : context.headingTop + button.headingSlot - 1;

  const label =
    headingLevel === null
      ? context.translations[button.labelKey] ?? button.id
      : replaceLevel(
          context.translations['button.headingLevel'] ?? 'Heading H{level}',
          headingLevel,
        );

  const title =
    headingLevel === null
      ? context.translations[button.titleKey] ?? label
      : replaceLevel(
          context.translations['button.headingLevel.title'] ??
            'Heading H{level} (underlined)',
          headingLevel,
        );

  btn.title = title;
  btn.setAttribute('aria-label', title);

  const icon =
    headingLevel === null
      ? button.icon
      : `icons-svg/Text heading ${headingLevel}.svg`;

  const hasIcon = typeof icon === 'string' && icon !== '';
  const glyph =
    headingLevel === null ? firstGlyph(button) : `H${headingLevel}`;

  if (hasIcon) {
    const img = document.createElement('img');
    img.src = context.iconUrl(icon as string);
    img.alt = '';
    img.className = 'texyla-toolbar__icon';

    // When the theme has no icon, switch the button to the default glyph.
    img.addEventListener('error', () => {
      btn.dataset.noIcon = '1';
    });

    btn.appendChild(img);
  } else if (glyph !== null) {
    // A theme that draws icons must show a glyph for a button without an icon.
    btn.dataset.noIcon = '1';
  }

  if (glyph !== null) {
    const span = document.createElement('span');
    span.className = 'texyla-toolbar__glyph';

    if ([...glyph].length > 1) {
      span.classList.add('texyla-toolbar__glyph--wide');
    }

    // The glyph is decoration; the accessible name is carried by the button's aria-label.
    span.setAttribute('aria-hidden', 'true');
    span.textContent = glyph;
    btn.appendChild(span);
  }

  if (!hasIcon && glyph === null) {
    btn.classList.add('texyla-toolbar__btn--text');
    btn.textContent = label;
  }

  // Wiring up the action.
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
