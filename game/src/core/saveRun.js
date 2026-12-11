// Saving: the run autosaves only at checkpoints (entering a room, reaching the chart, starting an act) as plain
// JSON with its RNG streams, so loading mid-room restarts that room from its entry state with the same seed.
// A save that fails to parse, has another version or the wrong shape is discarded quietly. Settings and
// dismissed first-combat tips persist too. localStorage only, always inside try/catch.

/** Whether a run action's events reach a checkpoint the game saves at. */
export function isCheckpoint(events) {
  return events.some((event) => CHECKPOINT_EVENTS.has(event.type));
}

/** Whether parsed save data is a run this version can continue. */
export function isValidSave(run) {
  return Boolean(run) && typeof run === 'object' && run.version === SAVE_VERSION && SAVED_PHASES.has(run.phase)
    && Array.isArray(run.deck) && run.deck.length > 0 && Array.isArray(run.keepsakes) && Number.isFinite(run.hp) && run.hp > 0
    && run.rng && typeof run.rng.map === 'number' && run.chart && typeof run.chart.nodes === 'object'
    && (run.phase !== 'combat' || (run.combat && Array.isArray(run.combat.enemies)));
}

/** Turn saved text into a run, or null when it is corrupt, old or the wrong shape. */
export function parseSave(text) {
  const run = attempt(() => JSON.parse(text));
  return isValidSave(run) ? run : null;
}

/** Save the run (or clear the save when it has ended). */
export function saveRun(run) {
  const store = storage();
  if (!store) return;
  attempt(() => {
    if (!run || run.phase === 'victory' || run.phase === 'defeat') store.removeItem(RUN_KEY);
    else store.setItem(RUN_KEY, JSON.stringify(run));
  });
}

/** The saved run, or null; a bad or old save is removed without a word. */
export function loadRun() {
  const store = storage();
  if (!store) return null;
  attempt(() => OLD_RUN_KEYS.forEach((key) => store.removeItem(key)));
  const text = attempt(() => store.getItem(RUN_KEY));
  if (!text) return null;
  const run = parseSave(text);
  if (!run) attempt(() => store.removeItem(RUN_KEY));
  return run;
}

/** Settings with defaults for anything unset. */
export function loadSettings() {
  return attempt(() => ({ ...DEFAULT_SETTINGS, ...JSON.parse(storage()?.getItem(SETTINGS_KEY) ?? '{}') }), { ...DEFAULT_SETTINGS });
}

/** Persist settings. */
export function saveSettings(settings) {
  attempt(() => storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings)));
}

/** Tips already dismissed. */
export function loadSeenTips() {
  return attempt(() => JSON.parse(storage()?.getItem(TIPS_KEY) ?? '[]'), []);
}

/** Remember a dismissed tip. */
export function markTipSeen(id) {
  const seen = new Set(loadSeenTips());
  seen.add(id);
  attempt(() => storage()?.setItem(TIPS_KEY, JSON.stringify([...seen])));
}

/** Forget everything (settings reset button). */
export function resetSave() {
  const store = storage();
  if (!store) return;
  attempt(() => [RUN_KEY, SETTINGS_KEY, TIPS_KEY].forEach((key) => store.removeItem(key)));
}

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function attempt(work, fallback = null) {
  try {
    return work();
  } catch {
    return fallback;
  }
}

const RUN_KEY = 'tidelamp.run.v2';
const OLD_RUN_KEYS = ['tidelamp.run.v1'];
const SETTINGS_KEY = 'tidelamp.settings.v1';
const TIPS_KEY = 'tidelamp.tips.v1';
export const SAVE_VERSION = 2;
const SAVED_PHASES = new Set(['chart', 'combat', 'reward', 'rest', 'shop', 'event', 'actEnd']);
/** Run events after which the run is saved. */
const CHECKPOINT_EVENTS = new Set(['enterRoom', 'chart', 'actStart', 'actEnd', 'runWon', 'runLost', 'abandon']);

export const DEFAULT_SETTINGS = Object.freeze({
  master: 0.8, effects: 0.8, music: 0.5, speed: 1, shake: true, reducedMotion: false, fast: false,
});
