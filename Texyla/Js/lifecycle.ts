import type { LifecycleState } from './types.js';

/**
 * Povolené přechody mezi stavy.
 * TS díky tomu nedovolí neplatný přechod — jako enum v PHP 8.
 */
const ALLOWED_TRANSITIONS: Record<LifecycleState, readonly LifecycleState[]> = {
  created:      ['initializing', 'failed'],
  initializing: ['ready', 'failed'],
  ready:        ['destroying'],
  destroying:   ['destroyed'],
  destroyed:    [],
  failed:       ['initializing', 'destroying'] // destroy i po chybě inicializace
};

/**
 * Drží aktuální stav instance a hlídá platné přechody.
 * Interní — nikdy se nedostane do veřejného API.
 */
export class Lifecycle {
  private _state: LifecycleState = 'created';

  get state(): LifecycleState {
    return this._state;
  }

  is(state: LifecycleState): boolean {
    return this._state === state;
  }

  /** Provede přechod, nebo vyhodí chybu. */
  transitionTo(next: LifecycleState): void {
    const allowed = ALLOWED_TRANSITIONS[this._state];
    if (!allowed.includes(next)) {
      throw new Error(`Neplatný přechod stavu: ${this._state} → ${next}`);
    }
    this._state = next;
  }
}
