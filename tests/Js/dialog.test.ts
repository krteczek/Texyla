import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

/**
 * Tests for dialogs: opening, validation, cancelling and inserted syntax.
 */

let dom: JSDOM;
let window: Window;
let document: Document;

const VALID_CONFIG = {
  allowedSyntax: [
    'phrase/link',
    'phrase/acronym',
    'table',
    'image',
    'heading/surrounded',
    'heading/underlined',
    'blocks',
    'block/code',
    'phrase/span',
    'phrase/quicklink',
  ],
  warnings: [],
  config: {
    locale: 'cs',
    typography: true,
    hyphenation: false,
    hyphenationWordLimit: 0,
    headingTop: 1,
    headingIds: true,
    headingIdPrefix: '',
    mergeLines: true,
    headingBalancing: 'dynamic',
    headingMoreMeansHigher: true,
    locales: { cs: { quotes: ['„', '“', '‚', '‘'] } },
  },
  htmlPolicy: {
    allowedTags: false,
    allowedClasses: false,
    allowedStyles: false,
  },
  urlPolicy: { linkSchemes: [], imageSchemes: [] },
  htmlOutput: {
    indent: true,
    preserveSpaces: ['pre', 'code'],
    baseIndent: 0,
    lineWrap: 80,
    textAlignClasses: { left: null, right: null, center: null, justify: null },
    verticalAlignClasses: { top: null, middle: null, bottom: null },
    floatClasses: { left: null, right: null },
    obfuscateEmail: true,
    imageParagraphTag: 'div',
    shortenUrls: true,
    emoticonClass: null,
    figureTag: 'figure',
    figureClass: null,
    horizontalRuleClasses: { '-': null, '*': null },
    passHtmlComments: true,
    imageBaseUrl: null,
    linkNoFollow: false,
    linkBaseUrl: null,
    phraseTags: { strong: 'strong', emphasis: 'em', code: 'code' },
  },
};

beforeEach(() => {
  dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
    url: 'http://localhost/',
  });
  window = dom.window as unknown as Window;
  document = window.document;
  (globalThis as any).window = window;
  (globalThis as any).document = document;
  (globalThis as any).HTMLTextAreaElement = (window as any).HTMLTextAreaElement;
  (globalThis as any).Event = (window as any).Event;
  (globalThis as any).KeyboardEvent = (window as any).KeyboardEvent;
  vi.resetModules();
});

function makeTextarea(endpoint: string | null = 'http://localhost/endpoint'): HTMLTextAreaElement {
  const ta = document.createElement('textarea');
  ta.setAttribute('data-lang', 'cs');
  ta.setAttribute('data-texyla-config', JSON.stringify(VALID_CONFIG));

  if (endpoint !== null) {
    ta.setAttribute('data-endpoint', endpoint);
  }

  document.body.appendChild(ta);
  return ta;
}

async function loadLibrary(): Promise<any> {
  await import('../../Texyla/Js/index.js');
  return (window as any).Texyla;
}

function click(buttonId: string): void {
  const button = document.querySelector(
    `[data-button-id="${buttonId}"]`,
  ) as HTMLElement;

  expect(button).not.toBeNull();
  button.click();
}

function dialog(): HTMLElement | null {
  return document.querySelector('.texyla-dialog');
}

function inputs(): HTMLInputElement[] {
  return Array.from(
    document.querySelectorAll('.texyla-dialog__input'),
  ) as HTMLInputElement[];
}

function submit(): void {
  const form = document.querySelector('.texyla-dialog__form') as HTMLFormElement;
  form.dispatchEvent(new (window as any).Event('submit', { cancelable: true, bubbles: true }));
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('dialogy', () => {
  it('kliknutí na tlačítko otevře dialog s poli', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');

    expect(dialog()).not.toBeNull();
    expect(inputs().length).toBe(2);

    editor.destroy();
  });

  it('vyplnění a odeslání vloží odkaz', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');
    const [text, url] = inputs();
    text!.value = 'Texy';
    url!.value = 'https://texy.info';
    submit();
    await flush();

    expect(ta.value).toBe('"Texy":https://texy.info');
    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('dialog stylovaného textu vloží span se stylem', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    (document.querySelector('[data-submenu="submenu.format"]') as HTMLElement).click();
    (
      document.querySelector(
        '.texyla-toolbar__menu-item[data-button-id="span"]',
      ) as HTMLElement
    ).click();

    expect(dialog()?.querySelector('.texyla-dialog__title')?.textContent).toBe(
      'Text s vlastním stylem',
    );

    const [text, style] = inputs();
    text!.value = 'text';
    style!.value = 'color:red';
    submit();
    await flush();

    expect(ta.value).toBe('"text .{color:red}"');
    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('zrušení nic nevloží', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');
    (document.querySelector('.texyla-dialog__button--cancel') as HTMLElement).click();
    await flush();

    expect(ta.value).toBe('');
    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('prázdné povinné pole vložení zablokuje', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');
    submit();
    await flush();

    expect(dialog()).not.toBeNull();
    expect(ta.value).toBe('');
    expect(
      document.querySelector('.texyla-dialog__error')?.hasAttribute('hidden'),
    ).toBe(false);

    editor.destroy();
  });

  it('jednoduchý odkaz víceslovný text odmítne s vysvětlením', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('quicklink');
    const [text, url] = inputs();
    text!.value = 'web krtečka';
    url!.value = 'https://www.krteczek.cz';
    submit();
    await flush();

    expect(dialog()).not.toBeNull();
    expect(ta.value).toBe('');
    expect(text!.getAttribute('aria-invalid')).toBe('true');
    const error = document.querySelector('.texyla-dialog__error');
    expect(error?.hasAttribute('hidden')).toBe(false);
    expect(error?.textContent).toContain('jen jedno slovo');

    // Po opravě na jedno slovo dialog projde.
    text!.value = 'krtečka';
    submit();
    await flush();

    expect(ta.value).toBe('krtečka:[https://www.krteczek.cz]');
    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('jednoduchý odkaz ořízne mezery na krajích jednoho slova', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('quicklink');
    const [text, url] = inputs();
    text!.value = '  krtečka  ';
    url!.value = 'https://www.krteczek.cz';
    submit();
    await flush();

    expect(ta.value).toBe('krtečka:[https://www.krteczek.cz]');
    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('jednoduchý odkaz předvyplní víceslovný výběr a chybu ukáže při odeslání', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    ta.value = 'web krtečka';
    const editor = Texyla.init(ta);
    ta.selectionStart = 0;
    ta.selectionEnd = ta.value.length;

    click('quicklink');
    const [text, url] = inputs();
    expect(text!.value).toBe('web krtečka');

    url!.value = 'https://www.krteczek.cz';
    submit();
    await flush();

    expect(dialog()).not.toBeNull();
    expect(ta.value).toBe('web krtečka');
    expect(
      document.querySelector('.texyla-dialog__error')?.textContent,
    ).toContain('jen jedno slovo');

    editor.destroy();
  });

  it('Escape dialog zavře', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');
    const overlay = document.querySelector('.texyla-dialog-overlay') as HTMLElement;
    overlay.dispatchEvent(
      new (window as any).KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await flush();

    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('tabulka vygeneruje mřížku s hlavičkou', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('table');
    const [rows, cols] = inputs();
    rows!.value = '2';
    cols!.value = '2';

    // The header checkbox sits next to its label, not above it.
    const checkboxField = document.querySelector(
      '.texyla-dialog__field--checkbox',
    );
    expect(checkboxField).not.toBeNull();
    expect(checkboxField!.firstElementChild?.getAttribute('type')).toBe(
      'checkbox',
    );

    submit();
    await flush();

    const lines = ta.value.split('\n');

    expect(lines[1]).toBe('|----|----|');
    expect(lines[0]).toMatch(/^\|.*\|$/);

    // The caret lands on a blank line below the table, not behind the
    // last "|" of the last cell.
    expect(ta.value.endsWith('|\n\n')).toBe(true);
    expect(ta.selectionStart).toBe(ta.value.length);
    expect(ta.selectionEnd).toBe(ta.value.length);

    editor.destroy();
  });

  it('obrázek vložený po tabulce jde pod ni, ne do poslední buňky', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('table');
    const [rows, cols] = inputs();
    rows!.value = '2';
    cols!.value = '2';
    submit();
    await flush();

    click('image');
    inputs()[0]!.value = 'https://texy.info/a.png';
    submit();
    await flush();

    expect(ta.value).toMatch(/\|\n\n\[\* https:\/\/texy\.info\/a\.png \*\]$/);

    editor.destroy();
  });

  it('blokový dialog nechá kurzor na prázdném řádku za blokem', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    ta.value = 'před\n\npo';
    const editor = Texyla.init(ta);

    const start = ta.value.indexOf('\n\npo');
    ta.selectionStart = start;
    ta.selectionEnd = start;

    click('block-code');
    const [, content] = inputs();
    content!.value = 'kód';
    submit();
    await flush();

    expect(ta.value).toBe('před\n\n/--code\nkód\n\\--\n\npo');
    // Caret on the blank line between the block and "po".
    expect(ta.selectionStart).toBe(ta.value.indexOf('\n\npo') + 2);
    expect(ta.selectionEnd).toBe(ta.selectionStart);

    editor.destroy();
  });

  it('H1 vloží podtržený nadpis', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('h1');
    inputs()[0]!.value = 'Titulek';
    submit();
    await flush();

    expect(ta.value).toBe('Titulek\n###\n\n');
    expect(ta.selectionStart).toBe(ta.value.length);

    editor.destroy();
  });

  it('zkratka použije uvozovky i u jednoslovného textu', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('acronym');
    const [text, title] = inputs();
    text!.value = 'et al.';
    title!.value = 'and others';
    submit();
    await flush();

    expect(ta.value).toBe('"et al."((and others))');

    editor.destroy();
  });

  it('obrázek se zarovnáním uzavře hranatou závorku', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('image');
    const [url, alt, align] = inputs();
    url!.value = 'https://texy.info/a.png';
    alt!.value = 'Logo';
    align!.value = ' <';
    submit();
    await flush();

    expect(ta.value).toBe('[* https://texy.info/a.png .(Logo) <]');

    editor.destroy();
  });

  it('blokový dialog nahradí výběr místo duplikace textu', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    ta.value = 'před\n\nkód ke vložení\n\npo';
    const editor = Texyla.init(ta);

    const start = ta.value.indexOf('kód ke vložení');
    ta.selectionStart = start;
    ta.selectionEnd = start + 'kód ke vložení'.length;

    let inputCount = 0;
    ta.addEventListener('input', () => inputCount++);

    click('block-code');
    const [, content] = inputs();
    expect(content!.value).toBe('kód ke vložení');
    content!.value = 'upravený kód';
    submit();
    await flush();

    expect(ta.value).toBe('před\n\n/--code\nupravený kód\n\\--\n\npo');
    expect(inputCount).toBe(1);
    expect(dialog()).toBeNull();

    editor.destroy();
  });

  it('destroy zavře otevřený dialog', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');
    expect(dialog()).not.toBeNull();

    editor.destroy();

    expect(dialog()).toBeNull();
  });

  it('destroy po odpojení wrapperu uklidí posluchač kláves', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    const editor = Texyla.init(ta);

    click('link');
    expect(dialog()).not.toBeNull();

    // The host removes the whole wrapper together with the open dialog
    // and only then calls destroy().
    document.querySelector('.texyla-wrap')!.remove();
    editor.destroy();

    // The listener on the document must be detached: neither Tab nor Escape
    // may be swallowed anymore.
    for (const key of ['Tab', 'Escape']) {
      const event = new (window as any).KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(false);
    }
  });

  it('close po odpojení kontejneru vyřeší promise obou druhů dialogu', async () => {
    const { DialogManager } = await import('../../Texyla/Js/dialog.js');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const manager = new DialogManager(container);

    const formResult = manager.open({
      title: 'Test',
      fields: [{ name: 'text', type: 'text' }],
      labels: { submit: 'OK', cancel: 'Zrušit', required: 'Vyplňte' },
      translate: () => null,
    } as any);
    expect(manager.isOpen()).toBe(true);

    container.remove();
    manager.close();

    await expect(formResult).resolves.toBeNull();
    expect(manager.isOpen()).toBe(false);

    const contentResult = manager.openContent({
      title: 'Test',
      content: document.createElement('p'),
      closeLabel: 'Zavřít',
    });
    manager.close();

    await expect(contentResult).resolves.toBeUndefined();
    expect(manager.isOpen()).toBe(false);

    for (const key of ['Tab', 'Escape']) {
      const event = new (window as any).KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(false);
    }
  });
});

describe('dialog – focus trap', () => {
  function tab(shiftKey = false): KeyboardEvent {
    const event = new (window as any).KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(event);
    return event;
  }

  it('Tab cyklí uvnitř dialogu oběma směry', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    Texyla.init(ta);
    ta.focus();

    click('link');

    const dialog = document.querySelector('.texyla-dialog') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href]',
      ),
    );
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;

    last.focus();
    const forward = tab();
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    const backward = tab(true);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('Tab vrátí fokus do dialogu, když je venku, a Escape zavře i odtud', async () => {
    const Texyla = await loadLibrary();
    const ta = makeTextarea();
    Texyla.init(ta);

    click('link');
    expect(document.querySelector('.texyla-dialog')).not.toBeNull();

    ta.focus();
    tab();
    const dialog = document.querySelector('.texyla-dialog') as HTMLElement;
    expect(dialog.contains(document.activeElement)).toBe(true);

    ta.focus();
    document.dispatchEvent(new (window as any).KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    }));

    expect(document.querySelector('.texyla-dialog')).toBeNull();
  });
});

describe('validace číselných polí dialogu', () => {
  it('hodnota nad max dialog neodešle a označí pole', async () => {
    const { DialogManager } = await import('../../Texyla/Js/dialog.js');
    const manager = new DialogManager(document.body);
    const result = manager.open({
      title: 'Test',
      fields: [
        { name: 'count', type: 'number', label: 'Počet', min: 1, max: 5 },
      ] as any,
      labels: { submit: 'OK', cancel: 'Zrušit', required: 'Vyplňte' },
      translate: () => undefined,
    } as any);

    const input = document.querySelector(
      '.texyla-dialog__input',
    ) as HTMLInputElement;
    input.value = '6';
    submit();
    await flush();

    expect(dialog()).not.toBeNull();
    expect(input.getAttribute('aria-invalid')).toBe('true');

    input.value = '5';
    submit();
    await expect(result).resolves.toEqual({ count: '5' });
  });
});
