/**
 * Preview rendering.
 *
 * This module can only display: toggle the panel, show loading,
 * render HTML, the empty state and an error. Server communication is handled by
 * endpoint-client and decision-making by the instance – thanks to that, the preview
 * can be tested without the network and the network without the DOM.
 */

export interface PreviewStrings {
  /** Button text when the editor is shown. */
  show: string;
  /** Button text when the preview is shown. */
  hide: string;
  /** Text during loading. */
  loading: string;
  /** Empty preview text. */
  empty: string;
  /** Error message heading. */
  errorTitle: string;
  /** Missing data-endpoint. */
  missingEndpoint: string;
  /** Description of an unknown error. */
  unknownError: string;
  /** Label of the expandable source HTML. */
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
   * Shows the loading state. The button stays active so the user
   * can return to the editor at any time, even if the endpoint does not respond.
   */
  setLoading(): void {
    this.clear();
    this.panel.appendChild(this.paragraph(this.strings.loading, 'texyla-empty'));

    this.busy = true;
    this.updateButton();
  }

  /**
   * Renders the preview HTML.
   *
   * The HTML was returned by the PHP endpoint according to the configuration the client sent;
   * the client can modify it, so the endpoint is not a security filter
   * and rendering via innerHTML is not a security boundary. This is a preview
   * of one's own text (self-XSS); the host application is responsible for
   * safe display to other users.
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

  /** Expandable view of the preview source HTML. */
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

  /** Shows a preview error. The textarea content remains untouched. */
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

  /** Cancels the loading state without changing the panel content (return to the editor). */
  cancelLoading(): void {
    this.busy = false;
    this.updateButton();
  }

  /** Removes the panel content. */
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
    // The button is never locked: during loading it must be possible to leave the preview.
    this.button.disabled = false;
    this.button.textContent = this.visible
      ? this.strings.hide
      : this.strings.show;
    this.button.setAttribute('aria-busy', this.busy ? 'true' : 'false');
  }
}
