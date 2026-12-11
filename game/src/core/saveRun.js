// Saving: the run autosaves after every action (plain JSON, the RNG streams included, so a reload continues
// exactly), the settings persist, and first-combat tips remember being dismissed. localStorage only.

const RUN_KEY = 'tidelamp.run.v1';
const SETTINGS_KEY = 'tidelamp.settings.v1';
const TIPS_KEY = 'tidelamp.tips.v1';

export const DEFAULT_SETTINGS = Object.freeze({
  master: 0.8, effects: 0.8, music: 0.5, speed: 1, shake: true, reducedMotion: false, fast: false,
});

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Save the run (or clear the save when it has ended). */
export function saveRun(run) {
  const store = storage();
  if (!store) return;
  if (!run || run.phase === 'victory' || run.phase === 'defeat') store.removeItem(RUN_KEY);
  else store.setItem(RUN_KEY, JSON.stringify(run));
}

/** The saved run, or null. */
export function loadRun() {
  const text = storage()?.getItem(RUN_KEY);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Settings with defaults for anything unset. */
export function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(storage()?.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Persist settings. */
export function saveSettings(settings) {
  storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/** Tips already dismissed. */
export function loadSeenTips() {
  try {
    return JSON.parse(storage()?.getItem(TIPS_KEY) ?? '[]');
  } catch {
    return [];
  }
}

/** Remember a dismissed tip. */
export function markTipSeen(id) {
  const seen = new Set(loadSeenTips());
  seen.add(id);
  storage()?.setItem(TIPS_KEY, JSON.stringify([...seen]));
}

/** Forget everything (settings reset button). */
export function resetSave() {
  const store = storage();
  if (!store) return;
  for (const key of [RUN_KEY, SETTINGS_KEY, TIPS_KEY]) store.removeItem(key);
}
