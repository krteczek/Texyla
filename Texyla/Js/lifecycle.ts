import type { LifecycleState } from './types.js';

/**
 * Allowed transitions between states.
 * Thanks to this, TS does not allow an invalid transition — like an enum in PHP 8.
 */
const ALLOWED_TRANSITIONS: Record<LifecycleState, readonly LifecycleState[]> = {
  created:      ['initializing', 'failed', 'destroying'],
  initializing: ['ready', 'failed', 'destroying'], // destroy while waiting for a language pack
  ready:        ['failed', 'destroying'], // failed: DOM rebuild (language switch) broke a running instance
  destroying:   ['destroyed'],
  destroyed:    [],
  failed:       ['initializing', 'destroying'] // destroy even after an initialization error
};

/**
 * Holds the instance's current state and guards valid transitions.
 * Internal — it never reaches the public API.
 */
export class Lifecycle {
  private _state: LifecycleState = 'created';

  get state(): LifecycleState {
    return this._state;
  }

  is(state: LifecycleState): boolean {
    return this._state === state;
  }

  /** Performs the transition, or throws an error. */
  transitionTo(next: LifecycleState): void {
    const allowed = ALLOWED_TRANSITIONS[this._state];
    if (!allowed.includes(next)) {
      throw new Error(`Neplatný přechod stavu: ${this._state} → ${next}`);
    }
    this._state = next;
  }
}
