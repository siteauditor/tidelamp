// One keyboard router for every screen: the open overlay first (deck viewer, dialogs), then the current
// screen's own keys, then the global ones: D deck, C chart, L log, F fast mode, Esc pause.

/** Listen for keys and route them through the app. */
export function installKeyboardControls(app) {
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    app.unlockAudio();
    const key = event.key;
    if (routeKey(app, key)) {
      event.preventDefault();
      return;
    }
    if (SWALLOWED.has(key)) event.preventDefault();
  });
}

/** Route one key; returns true when something used it. */
export function routeKey(app, key) {
  if (app.overlay?.onKey(key)) return true;
  if (app.overlay) return false;
  if (app.view?.onKey?.(key)) return true;
  if (app.view?.interaction?.onKey(key)) return true;
  const globals = {
    d: 'deck', D: 'deck', c: 'chart', C: 'chart', l: 'log', L: 'log', f: 'fast', F: 'fast', Escape: 'pause',
  };
  if (globals[key] && app.run) {
    app.command(globals[key]);
    return true;
  }
  return false;
}

/** Keys the browser would also act on (scroll, focus moves, button presses): the game keeps them once it has used them. */
const SWALLOWED = new Set(['Tab', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter']);
