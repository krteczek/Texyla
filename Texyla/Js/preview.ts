/**
 * Vykreslení náhledu.
 *
 * Tento modul umí pouze zobrazovat: přepínat panel, zobrazit načítání,
 * vykreslit HTML, prázdný stav a chybu. Komunikaci se serverem řeší
 * endpoint-client a rozhodování instance – díky tomu jde náhled
 * testovat bez sítě a síť bez DOM.
 */

export interface PreviewStrings {
  /** Text tlačítka, když je zobrazený editor. */
  show: string;
  /** Text tlačítka, když je zobrazený náhled. */
  hide: string;
  /** Text během načítání. */
  loading: string;
  /** Text prázdného náhledu. */
  empty: string;
  /** Nadpis chybové hlášky. */
  errorTitle: string;
  /** Chybějící data-endpoint. */
  missingEndpoint: string;
  /** Popis neznámé chyby. */
  unknownError: string;
  /** Popisek rozbalovacího zdrojového HTML. */
  source: string;
}

export class PreviewView {
  readonly button: HTMLButtonElement;
  readonly panel: HTMLElement;

  private readonly strings: PreviewStrings;
  private visible = false;
  private busy = false;

  constructor(strings: PreviewStrings) {
    this.strings = strings;

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'texyla-preview-btn';
    this.button.textContent = strings.show;

    this.panel = document.createElement('div');
    this.panel.className = 'texyla-preview';
    this.panel.hidden = true;
  }

  isVisible(): boolean {
    return this.visible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.panel.hidden = !visible;
    this.updateButton();
  }

  /**
   * Zobrazí stav načítání. Tlačítko zůstává aktivní, aby se uživatel
   * mohl kdykoli vrátit do editoru, i když endpoint neodpovídá.
   */
  setLoading(): void {
    this.clear();
    this.panel.appendChild(this.paragraph(this.strings.loading, 'texyla-empty'));

    this.busy = true;
    this.updateButton();
  }

  /**
   * Vykreslí HTML náhledu.
   *
   * HTML vrátil PHP endpoint podle konfigurace, kterou klient poslal;
   * klient ji může pozměnit, takže endpoint není bezpečnostní filtr
   * a vykreslení přes innerHTML není bezpečnostní hranice. Jde o náhled
   * vlastního textu (self-XSS); za bezpečné zobrazení jiným uživatelům
   * odpovídá hostitelská aplikace.
   */
  render(html: string): void {
    this.clear();

    if (html.trim() === '') {
      this.panel.appendChild(this.paragraph(this.strings.empty, 'texyla-empty'));
    } else {
      const rendered = document.createElement('div');
      rendered.className = 'texyla-preview-rendered';
      rendered.innerHTML = html;
      this.panel.appendChild(rendered);
      this.panel.appendChild(this.sourceDetails(html));
    }

    this.busy = false;
    this.updateButton();
  }

  /** Rozbalovací zobrazení zdrojového HTML náhledu. */
  private sourceDetails(html: string): HTMLElement {
    const details = document.createElement('details');
    details.className = 'texyla-preview-source-details';

    const summary = document.createElement('summary');
    summary.className = 'texyla-preview-source-label';
    summary.textContent = this.strings.source;

    const pre = document.createElement('pre');
    pre.className = 'texyla-preview-source';
    pre.textContent = html;

    details.appendChild(summary);
    details.appendChild(pre);

    return details;
  }

  /** Zobrazí chybu náhledu. Obsah textarea zůstává nedotčen. */
  setError(title: string, message: string): void {
    this.clear();

    const error = document.createElement('div');
    error.className = 'texyla-error';

    const heading = document.createElement('p');
    heading.textContent = title;

    const detail = document.createElement('small');
    detail.textContent = message;

    error.appendChild(heading);
    error.appendChild(detail);
    this.panel.appendChild(error);

    this.busy = false;
    this.updateButton();
  }

  /** Zruší stav načítání bez změny obsahu panelu (návrat do editoru). */
  cancelLoading(): void {
    this.busy = false;
    this.updateButton();
  }

  /** Odstraní obsah panelu. */
  clear(): void {
    this.panel.replaceChildren();
  }

  private paragraph(text: string, className: string): HTMLElement {
    const element = document.createElement('p');
    element.className = className;
    element.textContent = text;
    return element;
  }

  private updateButton(): void {
    // Tlačítko se nikdy nezamyká: během načítání musí jít náhled opustit.
    this.button.disabled = false;
    this.button.textContent = this.visible
      ? this.strings.hide
      : this.strings.show;
    this.button.setAttribute('aria-busy', this.busy ? 'true' : 'false');
  }
}
